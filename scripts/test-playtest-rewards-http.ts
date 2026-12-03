import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { actPlaytestEncounter } from "../packages/engine/src/playtest-encounters.ts";
import { restoreTacticalEncounter } from "../packages/engine/src/tactical.ts";
import {
  chooseTacticalAction,
  standardProfile,
} from "../packages/engine/src/automation.ts";
export async function testPlaytestRewardsHttp(ctx: {
  cookie: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const owner = await ctx.get(ctx.cookie),
    fixture = watchmanPlaytestFixture(),
    c = fixture.characters[0]!;
  fixture.id = owner.id;
  c.ownerId = owner.id;
  // Isolated progressed test character only; no API can grant these values.
  for (const key of Object.keys(
    c.progression.attributes,
  ) as (keyof typeof c.progression.attributes)[])
    c.progression.attributes[key] = 30;
  for (const skill of c.progression.skills) skill.training = 100;
  await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(fixture)},revision=${fixture.revision} WHERE id=${fixture.id}`;
  let testedRollback = false;
  async function fight(kind: "random" | "coliseum") {
    let p = await ctx.get(ctx.cookie);
    const before = structuredClone(p.characters[0]!);
    const start = await ctx.post(ctx.cookie, {
      action: "start",
      request: {
        operationId: randomUUID(),
        expectedRevision: p.revision,
        kind,
        level: kind === "coliseum" ? 1 : null,
      },
    });
    assert.equal(start.status, 200, await start.clone().text());
    p = await ctx.get(ctx.cookie);
    let e = p.encounters.at(-1)!;
    for (let i = 0; i < 1000 && !e.finalizedAt; i++) {
      const state = restoreTacticalEncounter(e.state),
        choice = chooseTacticalAction(
          state,
          state.setup.player,
          standardProfile,
        );
      assert.ok(choice);
      const request = {
          operationId: randomUUID(),
          encounterId: e.id,
          expectedRevision: e.revision,
          action: choice.action,
        },
        body = { action: "act", request };
      const preview = structuredClone(p);
      actPlaytestEncounter(preview, request, "2026-12-02T12:00:00.000Z");
      if (
        preview.encounters.at(-1)!.outcome === "won_encounter" &&
        !testedRollback
      ) {
        await ctx.sql.unsafe(
          `ALTER TABLE playtest_profiles ADD CONSTRAINT test_reward_rollback CHECK (id <> '${p.id}'::uuid OR revision <= ${p.revision})`,
        );
        try {
          assert.equal((await ctx.post(ctx.cookie, body)).status, 503);
        } finally {
          await ctx.sql`ALTER TABLE playtest_profiles DROP CONSTRAINT test_reward_rollback`;
        }
        assert.deepEqual(await ctx.get(ctx.cookie), p);
        testedRollback = true;
      }
      const responses = await Promise.all([
        ctx.post(ctx.cookie, body),
        ctx.post(ctx.cookie, body),
      ]);
      for (const r of responses)
        assert.equal(r.status, 200, await r.clone().text());
      assert.deepEqual(await responses[0]!.json(), await responses[1]!.json());
      p = await ctx.get(ctx.cookie);
      e = p.encounters.at(-1)!;
    }
    assert.equal(e.outcome, "won_encounter");
    assert.ok(e.reward);
    const after = p.characters[0]!;
    assert.equal(after.goldTokens, before.goldTokens + e.reward.goldTokens);
    for (const size of ["small", "medium", "large"] as const)
      assert.equal(
        after.progression.crystals[size],
        before.progression.crystals[size] + e.reward.crystals[size],
      );
    assert.deepEqual(after.inventory, before.inventory);
    assert.deepEqual(await ctx.get(ctx.cookie), p);
    return e;
  }
  assert.equal((await fight("random")).reward?.status, "awarded");
  assert.ok(testedRollback);
  assert.equal((await fight("coliseum")).reward?.status, "awarded");
  assert.equal((await fight("coliseum")).reward?.status, "none");
  assert.deepEqual(
    (await ctx.get(ctx.cookie)).characters[0]!.completedLevels,
    [1],
  );
  console.log(
    "Recompensas HTTP: victorias reales, lote/saldos, rollback SQL, final concurrente idempotente, primera victoria/repetición y baseline sin duplicados correctos.",
  );
}
