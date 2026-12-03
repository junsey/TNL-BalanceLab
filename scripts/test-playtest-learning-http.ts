import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
export async function testPlaytestLearningHttp(ctx: {
  cookie: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const owner = await ctx.get(ctx.cookie),
    profile = watchmanPlaytestFixture(),
    c = profile.characters[0]!;
  profile.id = owner.id;
  c.ownerId = owner.id;
  c.progression.skills = [];
  c.progression.crystals = { small: 20, medium: 0, large: 100 };
  await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(profile)},revision=${profile.revision} WHERE id=${profile.id}`;
  const d = catalog.skills.find((s) => s.trained && !s.specialized && !s.seer)!;
  const body = {
    action: "learn",
    request: {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      catalogId: d.id,
      crystals: { small: 1, medium: 0, large: 0 },
    },
  };
  assert.equal((await ctx.post(ctx.cookie, body)).status, 400);
  assert.deepEqual(await ctx.get(ctx.cookie), profile);
  body.request.crystals = { small: 0, medium: 0, large: 100 };
  const results = await Promise.all([
    ctx.post(ctx.cookie, body),
    ctx.post(ctx.cookie, body),
  ]);
  for (const r of results) assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(await results[0]!.json(), await results[1]!.json());
  const saved = await ctx.get(ctx.cookie);
  assert.equal(saved.characters[0]!.progression.crystals.large, 0);
  assert.equal(
    saved.characters[0]!.progression.skills.find((s) => s.catalogId === d.id)!
      .training,
    100,
  );
  const general = catalog.skills.find(
    (s) => !s.trained && !s.specialized && !s.seer,
  )!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "improve",
        request: {
          operationId: randomUUID(),
          characterId: c.id,
          expectedRevision: saved.characters[0]!.revision,
          kind: "skill",
          targetId: general.id,
          crystals: { small: 1, medium: 0, large: 0 },
        },
      })
    ).status,
    200,
  );
  console.log(
    "Aprendizaje HTTP: catálogo servidor, imposible sin consumo, concurrencia/idempotencia y general ausente materializada correctos.",
  );
}
