import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import {
  playtestRewardTables,
  rewardBundle,
  playtestRewardVersion,
} from "../src/playtest-rewards.ts";
import { rollDie, seedRng } from "../src/rng.ts";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import { playtestEncounterProvider as provider } from "../../fixtures/src/playtest-encounters.ts";
import {
  startPlaytestEncounter,
  finalizePlaytestEncounter,
} from "../src/playtest-encounters.ts";
import { restoreTacticalEncounter } from "../src/tactical.ts";
import { playtestProfile } from "../src/playtest-profile.ts";
const now = "2026-12-02T12:00:00.000Z";
test("Recompensas:60 filas aprobadas, una cara uniforme selecciona un lote completo", () => {
  const expected = JSON.parse(
    readFileSync(
      new URL("./fixtures/playtest-rewards-v1.json", import.meta.url),
      "utf8",
    ),
  ) as Record<string, number[][]>;
  assert.equal(playtestRewardTables.length, 6);
  for (const table of playtestRewardTables) {
    assert.equal(table.rows.length, 10);
    assert.equal(new Set(table.rows.map((r) => r.id)).size, 10);
    for (const row of table.rows) {
      assert.deepEqual(
        [
          row.goldTokens,
          row.crystals.small,
          row.crystals.medium,
          row.crystals.large,
        ],
        expected[table.id]![row.id - 1],
      );
      let seed = "";
      for (let i = 0; i < 10000; i++)
        if (rollDie(seedRng("reward-test-" + i), 10)[0] === row.id) {
          seed = "reward-test-" + i;
          break;
        }
      assert.ok(seed);
      assert.deepEqual(rewardBundle(table.id, seed), {
        tableId: table.id,
        version: playtestRewardVersion,
        ...row,
      });
      assert.ok(
        row.goldTokens <=
          (table.id === "random"
            ? 20
            : table.id === "coliseum-5"
              ? 100
              : table.id === "coliseum-4"
                ? 75
                : table.id === "coliseum-3"
                  ? 50
                  : table.id === "coliseum-2"
                    ? 35
                    : 20),
      );
      assert.ok(
        Object.values(row.crystals).every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ),
      );
    }
  }
});
test("Recompensas: primera victoria por nivel, aleatorio repetible, sin premios históricos/derrota/huida/abandono", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!;
  function finish(
    kind: "random" | "coliseum",
    outcome: string,
    legacy = false,
    abandoned = false,
  ) {
    startPlaytestEncounter(
      p,
      {
        operationId: randomUUID(),
        expectedRevision: p.revision,
        kind,
        level: kind === "coliseum" ? 1 : null,
      },
      provider,
      { id: randomUUID(), seed: "reward-lifecycle", now },
    );
    const e = p.encounters.at(-1)!;
    if (legacy) delete e.rewardPolicy;
    e.state = JSON.parse(
      JSON.stringify({ ...restoreTacticalEncounter(e.state), outcome }),
    );
    finalizePlaytestEncounter(p, e.id, now, abandoned);
    const after = structuredClone(p);
    finalizePlaytestEncounter(p, e.id, now);
    assert.deepEqual(p, after);
    assert.deepEqual(playtestProfile.parse(JSON.parse(JSON.stringify(p))), p);
    return e;
  }
  const gold = c.goldTokens,
    crystals = structuredClone(c.progression.crystals);
  for (const outcome of [
    "incapacitated",
    "escaped_encounter",
    "dead",
    "lost_control",
    "failed_engine",
    "censored_round_limit",
  ])
    assert.equal(finish("random", outcome).reward?.status, "none");
  assert.equal(
    finish("random", "won_encounter", false, true).reward?.status,
    "none",
  );
  assert.equal(finish("random", "won_encounter", true).reward, undefined);
  assert.equal(c.goldTokens, gold);
  assert.deepEqual(c.progression.crystals, crystals);
  const first = finish("coliseum", "won_encounter");
  assert.equal(first.reward?.status, "awarded");
  assert.equal(c.goldTokens, gold + first.reward!.goldTokens);
  assert.deepEqual(c.completedLevels, [1]);
  const before = structuredClone(c);
  assert.equal(finish("coliseum", "won_encounter").reward?.status, "none");
  assert.equal(c.goldTokens, before.goldTokens);
  assert.deepEqual(c.progression.crystals, before.progression.crystals);
  for (let i = 0; i < 2; i++) {
    const previous = c.goldTokens,
      inventory = structuredClone(c.inventory),
      e = finish("random", "won_encounter");
    assert.equal(e.reward?.status, "awarded");
    assert.equal(c.goldTokens, previous + e.reward!.goldTokens);
    assert.deepEqual(c.inventory, inventory);
  }
  const saved = JSON.parse(JSON.stringify(p));
  const count = p.encounters.filter(
    (e) => e.reward?.status === "awarded",
  ).length;
  assert.equal(count, 3);
  assert.deepEqual(playtestProfile.parse(saved), p);
});
