import { z } from "zod";
import type { TacticalSetup, TacticalState } from "./tactical.ts";
import { stateHash } from "./state.ts";
import { seedRng, rollDie } from "./rng.ts";
import { waveRewardReceipt } from "./coliseum-wave-rewards.ts";
import { playtestRewardReceipt } from "./playtest-rewards.ts";

export const coliseumWavesVersion = "coliseum-waves-v1";
const waveSeeds = z.strictObject({
  composition: z.string(),
  positions: z.string(),
  generation: z.string(),
  combat: z.string(),
  rewards: z.string(),
});
export const wavePlan = z.strictObject({
  index: z.number().int().min(1).max(7),
  variant: z.number().int().min(1).max(3),
  pattern: z.enum(["frontal", "flanks", "encirclement", "mixed"]),
  seeds: waveSeeds,
  setup: z.json(),
});
export type WavePlan = Omit<z.infer<typeof wavePlan>, "setup"> & {
  setup: TacticalSetup;
};
export const coliseumAttempt = z
  .strictObject({
    rewards: z.array(waveRewardReceipt).max(7).optional(),
    rewardsState: z.enum(["pending", "credited", "discarded"]).optional(),
    finalReward: playtestRewardReceipt.optional(),
    version: z.literal(coliseumWavesVersion),
    catalogVersion: z.string(),
    rootSeed: z.string(),
    total: z.number().int().min(3).max(7),
    current: z.number().int().min(1).max(7),
    phase: z.enum([
      "combat",
      "between_waves",
      "completed",
      "failed",
      "abandoned",
    ]),
    rewardEligible: z.boolean(),
    plans: z.array(wavePlan).min(3).max(7),
    finished: z
      .array(
        z.strictObject({
          index: z.number().int().min(1).max(7),
          initialSnapshot: z.json(),
          state: z.json(),
          events: z.array(z.json()),
        }),
      )
      .max(7),
  })
  .superRefine((a, c) => {
    if (
      a.plans.length !== a.total ||
      a.current > a.total ||
      a.plans.some((p, i) => p.index !== i + 1) ||
      a.finished.some((w, i) => w.index !== i + 1)
    )
      c.addIssue({ code: "custom", message: "Plan de oleadas inconsistente" });
  });
export function waveSeedSet(root: string, index: number) {
  return Object.fromEntries(
    ["composition", "positions", "generation", "combat", "rewards"].map((k) => [
      k,
      stateHash([coliseumWavesVersion, root, index, k]),
    ]),
  ) as z.infer<typeof waveSeeds>;
}
/** Ordered perimeter, rotated by axial sixth-turns. No middle-ring/central spawn. */
export function waveSpawns(seed: string, count: number, level: number) {
  if (!Number.isInteger(count) || count < 1 || count > 12)
    throw new RangeError("Cantidad periférica inválida");
  let rng = seedRng(seed);
  const draw = (s: number) => {
    const [r, next] = rollDie(rng, s);
    rng = next;
    return r - 1;
  };
  const patterns = ["frontal", "flanks", "encirclement", "mixed"] as const;
  const pick = draw(6);
  const pattern =
    patterns[
      level <= 2
        ? pick < 4
          ? 0
          : pick === 4
            ? 1
            : 3
        : pick < 2
          ? 1
          : pick < 5
            ? 2
            : 3
    ]!;
  const rotation = draw(6) * 2;
  const ring = [
    [2, 0],
    [2, -1],
    [2, -2],
    [1, -2],
    [0, -2],
    [-1, -1],
    [-2, 0],
    [-2, 1],
    [-2, 2],
    [-1, 2],
    [0, 2],
    [1, 1],
  ];
  const order =
    pattern === "frontal"
      ? Array.from({ length: 12 }, (_, i) => i)
      : pattern === "flanks"
        ? [0, 6, 1, 7, 2, 8, 3, 9, 4, 10, 5, 11]
        : pattern === "encirclement"
          ? [0, 4, 8, 2, 6, 10, 1, 5, 9, 3, 7, 11]
          : [0, 6, 8, 4, 2, 10, 1, 7, 9, 5, 3, 11];
  return {
    pattern,
    positions: order
      .slice(0, count)
      .map((i) => ring[(i + rotation) % 12]!.join(",")),
  };
}
export function carryWaveFighter(state: TacticalState) {
  const fighter = structuredClone(
    state.actors.find((a) => a.fighter.id === state.setup.player)!.fighter,
  );
  fighter.vigor = fighter.vigorMax;
  fighter.recovery = "none";
  if (fighter.conditions)
    fighter.conditions = fighter.conditions.filter(
      (c) => c.duration.unit === "persistent",
    );
  // The two owned weapon slots remain owned; ground markers are collected into
  // storage, with existing hand assignments and durability untouched.
  if (fighter.groundWeapons) fighter.groundWeapons = [];
  return fighter;
}
