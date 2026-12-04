import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { profileCombatFixture } from "../packages/fixtures/src/profile-combat-fixture.ts";
import { startTacticalEncounter } from "../packages/engine/src/tactical.ts";
import { runAutomaticEncounter } from "../packages/engine/src/automation.ts";
import { vigorAIVersion } from "../packages/engine/src/profile-ai.ts";
const folder = "reports/combat-vigor-v1/balance";
const samples = Number(process.env.TNL_VIGOR_SAMPLES ?? 8);
assert.ok(Number.isSafeInteger(samples) && samples >= 1 && samples <= 100);
const cases = [
  { id: "dagger", weapon: "daga", armor: null },
  { id: "two-daggers", weapon: "daga", twoDaggers: true, armor: null },
  { id: "diskos", weapon: "diskos-off", armor: null },
  { id: "medium", weapon: "hacha", armor: null },
  { id: "shortsword-media", weapon: "espada-corta", armor: "media" },
  { id: "dagger-heavy", weapon: "daga", armor: "avanzada" },
  {
    id: "dagger-fauna",
    weapon: "daga",
    armor: null,
    targetCreature: "fire_pit_scorpion",
  },
  {
    id: "diskos-fauna",
    weapon: "diskos-off",
    armor: null,
    targetCreature: "fire_pit_scorpion",
  },
];
function simulate(
  config: (typeof cases)[number],
  series: "baseline" | "vigor",
  index: number,
) {
  const seed = `combat-vigor-comparison:${config.id}:${index}`;
  const initial = startTacticalEncounter(
    profileCombatFixture(seed, { ...config, series }),
  ).state;
  const start = performance.now();
  const offensive = new Set<string>();
  let turns = 0,
    turnsWithoutOffense = 0,
    exhaustions = 0;
  const result = runAutomaticEncounter(initial, new Map(), {
    recordEvents: true,
    actionLimit: 2000,
    onStep: (before, after, action) => {
      const key = `${action.actor}:${before.round}`;
      if (["attack", "sweep", "throwWeapon"].includes(action.kind))
        offensive.add(key);
      const a = before.actors.find((a) => a.fighter.id === action.actor)!,
        b = after.actors.find((a) => a.fighter.id === action.actor)!;
      if (!a.ended && b.ended) {
        turns++;
        if (!offensive.has(key)) turnsWithoutOffense++;
      }
      for (const old of before.actors)
        if (
          old.fighter.vigor > 0 &&
          after.actors.find((a) => a.fighter.id === old.fighter.id)!.fighter
            .vigor === 0
        )
          exhaustions++;
    },
  });
  assert.notEqual(result.status, "censored_action_limit", seed);
  assert.notEqual(result.status, "failed_engine", seed);
  const profiles: Record<string, number> = {},
    recovery: Record<string, number> = {};
  let feints = 0,
    feintChoices = 0,
    aimUsed = 0,
    aimLost = 0;
  for (const event of result.events!)
    for (const d of event.details) {
      if (d.kind === "IMPACT" || d.kind === "ATTACK_FAILED") {
        const p = d.profile;
        const id =
          p &&
          typeof p === "object" &&
          !Array.isArray(p) &&
          typeof p.id === "string"
            ? p.id
            : "legacy";
        profiles[id] = (profiles[id] ?? 0) + 1;
      }
      if (
        ["RECOVERY", "ACTIVE_RECOVERY", "PREPARED_RECOVERY"].includes(d.kind)
      ) {
        const method = typeof d.method === "string" ? d.method : d.kind;
        recovery[method] =
          (recovery[method] ?? 0) +
          (typeof d.amount === "number" ? d.amount : 0);
      }
      if (d.kind === "FEINT") feints++;
      if (d.kind === "FEINT_REACTION") feintChoices++;
      if (d.kind === "AIM_CONSUMED") aimUsed++;
      if (d.kind === "AIM_EXPIRED") aimLost++;
    }
  return {
    matchup: config.id,
    series,
    index,
    seed,
    versions: result.versions,
    aiVersion: series === "vigor" ? vigorAIVersion : "baseline",
    outcome: result.state.outcome,
    status: result.status,
    rounds: result.state.round,
    steps: result.steps,
    hash: result.hash,
    metrics: result.metrics,
    profiles,
    recovery,
    turns,
    turnsWithoutOffense,
    exhaustions,
    feints,
    feintChoices,
    aimUsed,
    aimLost,
    elapsedMs: Math.round((performance.now() - start) * 100) / 100,
  };
}
const rows = cases.flatMap((config) =>
  (["baseline", "vigor"] as const).flatMap((series) =>
    Array.from({ length: samples }, (_, index) =>
      simulate(config, series, index),
    ),
  ),
);
const summary = cases.flatMap((config) =>
  (["baseline", "vigor"] as const).map((series) => {
    const sample = rows.filter(
      (r) => r.matchup === config.id && r.series === series,
    );
    return {
      matchup: config.id,
      series,
      n: sample.length,
      wins: sample.filter((r) => r.outcome === "won_encounter").length,
      censored: sample.filter((r) => r.outcome === "censored_round_limit")
        .length,
      meanRounds: sample.reduce((s, r) => s + r.rounds, 0) / sample.length,
      meanDamage:
        sample.reduce(
          (s, r) => s + r.metrics.damageInflicted + r.metrics.damageReceived,
          0,
        ) / sample.length,
      profiles: sample.reduce<Record<string, number>>((sum, r) => {
        for (const [key, n] of Object.entries(r.profiles))
          sum[key] = (sum[key] ?? 0) + n;
        return sum;
      }, {}),
    };
  }),
);
mkdirSync(folder, { recursive: true });
writeFileSync(
  `${folder}/results.json`,
  JSON.stringify(
    {
      version: "combat-vigor-balance-v1",
      samplesPerMatchupAndSeries: samples,
      total: rows.length,
      roundLimit: 40,
      actionLimit: 2000,
      notes: [
        "Same base seed and approved human stats for paired series; separate engine/rules/metrics/AI versions.",
        "Win is from the player perspective. Round-limit outcomes are censored, not losses.",
        "Turns without offense count explicitly completed turns. Damage estimation is an AI heuristic; engine rolls are authoritative.",
        "Recovery values are actual Vigor restored by type, capped by engine. Elapsed time depends on the machine.",
        "Ranged aim has separate fixture tests; no ranged weapon stats invented for this sample.",
      ],
      summary,
      rows,
    },
    null,
    2,
  ) + "\n",
);
console.log(JSON.stringify({ samples: rows.length, summary }, null, 2));
