import { z } from "zod";
import { experienceCrystals } from "../../schemas/src/current-rules.ts";
import { seedRng, rollDie, rngVersion } from "./rng.ts";
export const playtestRewardVersion = "playtest-rewards-v1";
const rows = {
  random: [
    [4, 0, 0, 0],
    [6, 0, 0, 0],
    [8, 0, 0, 0],
    [5, 1, 0, 0],
    [10, 0, 0, 0],
    [12, 0, 0, 0],
    [8, 1, 0, 0],
    [15, 0, 0, 0],
    [14, 1, 0, 0],
    [20, 1, 0, 0],
  ],
  "coliseum-1": [
    [5, 0, 0, 0],
    [8, 1, 0, 0],
    [10, 0, 0, 0],
    [6, 2, 0, 0],
    [12, 1, 0, 0],
    [15, 0, 0, 0],
    [10, 2, 0, 0],
    [16, 1, 0, 0],
    [18, 1, 0, 0],
    [20, 2, 0, 0],
  ],
  "coliseum-2": [
    [10, 0, 0, 0],
    [15, 0, 0, 0],
    [12, 0, 1, 0],
    [18, 0, 0, 0],
    [20, 0, 0, 0],
    [16, 0, 1, 0],
    [25, 0, 0, 0],
    [22, 0, 1, 0],
    [30, 0, 1, 0],
    [35, 0, 1, 0],
  ],
  "coliseum-3": [
    [15, 0, 0, 0],
    [20, 0, 1, 0],
    [25, 0, 0, 0],
    [18, 0, 2, 0],
    [30, 0, 1, 0],
    [35, 0, 0, 0],
    [28, 0, 2, 0],
    [40, 0, 1, 0],
    [45, 0, 2, 0],
    [50, 0, 2, 0],
  ],
  "coliseum-4": [
    [25, 0, 0, 0],
    [30, 0, 0, 0],
    [28, 0, 0, 1],
    [40, 0, 0, 0],
    [45, 0, 0, 0],
    [38, 0, 0, 1],
    [55, 0, 0, 0],
    [50, 0, 0, 1],
    [65, 0, 0, 1],
    [75, 0, 0, 1],
  ],
  "coliseum-5": [
    [35, 0, 0, 0],
    [45, 0, 0, 1],
    [50, 0, 0, 0],
    [40, 0, 0, 2],
    [60, 0, 0, 1],
    [70, 0, 0, 0],
    [65, 0, 0, 2],
    [80, 0, 0, 1],
    [90, 0, 0, 2],
    [100, 0, 0, 2],
  ],
} as const;
export const playtestRewardTables = Object.entries(rows).map(([id, data]) => ({
  id,
  version: playtestRewardVersion,
  rows: data.map(([goldTokens, small, medium, large], i) => ({
    id: i + 1,
    goldTokens,
    crystals: { small, medium, large },
  })),
}));
export const playtestRewardReceipt = z.strictObject({
  version: z.literal(playtestRewardVersion),
  rngVersion: z.literal(rngVersion),
  status: z.enum(["awarded", "none"]),
  reason: z.string().nullable(),
  tableId: z.string().nullable(),
  row: z.number().int().min(1).max(10).nullable(),
  goldTokens: z.number().int().nonnegative().safe(),
  crystals: experienceCrystals,
  encounterId: z.uuid(),
  characterId: z.uuid(),
  eventSequence: z.number().int().nonnegative(),
  victoryEventHash: z.string().length(64).nullable(),
});
export function rewardBundle(tableId: string, seed: string) {
  const table = playtestRewardTables.find((t) => t.id === tableId);
  if (!table) throw new RangeError("Tabla de recompensa desconocida");
  const [face] = rollDie(seedRng(seed), 10);
  return {
    tableId: table.id,
    version: table.version,
    ...table.rows[face - 1]!,
  };
}
export function encounterReward(input: {
  policy?: string;
  encounterId: string;
  characterId: string;
  seed: string;
  kind: "random" | "coliseum";
  level: number | null;
  outcome: string | null;
  completedLevels: number[];
  eventSequence: number;
  victoryEventHash: string;
}) {
  const reason =
    input.policy !== playtestRewardVersion
      ? "Encuentro histórico sin recompensas"
      : input.outcome !== "won_encounter"
        ? "Solo las victorias conceden recompensas"
        : input.kind === "coliseum" &&
            input.level !== null &&
            input.completedLevels.includes(input.level)
          ? "El premio de este nivel ya fue cobrado por este personaje"
          : null;
  const tableId =
    input.kind === "random" ? "random" : "coliseum-" + input.level;
  const bundle = reason
    ? null
    : rewardBundle(
        tableId,
        JSON.stringify([
          playtestRewardVersion,
          "victory",
          input.seed,
          input.encounterId,
          input.characterId,
          tableId,
        ]),
      );
  return playtestRewardReceipt.parse({
    version: playtestRewardVersion,
    rngVersion,
    status: bundle ? "awarded" : "none",
    reason,
    tableId: bundle?.tableId ?? null,
    row: bundle?.id ?? null,
    goldTokens: bundle?.goldTokens ?? 0,
    crystals: bundle?.crystals ?? { small: 0, medium: 0, large: 0 },
    encounterId: input.encounterId,
    characterId: input.characterId,
    eventSequence: input.eventSequence,
    victoryEventHash:
      input.outcome === "won_encounter" ? input.victoryEventHash : null,
  });
}
