import { z } from "zod";
import { experienceCrystals } from "../../schemas/src/current-rules.ts";
import { seedRng, rollDie, rngVersion } from "./rng.ts";
export const waveRewardsVersion = "coliseum-wave-rewards-v1";
export const rewardBands = [
  [1, 1, 2],
  [2, 2, 3, 3],
  [3, 3, 4, 4, 4],
  [4, 4, 5, 5, 5, 5],
  [5, 5, 6, 6, 6, 6, 6],
] as const;
export const waveRewardReceipt = z.strictObject({
  version: z.literal(waveRewardsVersion),
  rngVersion: z.literal(rngVersion),
  attemptId: z.uuid(),
  characterId: z.uuid(),
  wave: z.number().int().min(1).max(7),
  band: z.number().int().min(1).max(6),
  seed: z.string(),
  moneyDie: z.number().int().min(1).max(10),
  crystalDie: z.number().int().min(1).max(10),
  goldTokens: z.number().int().nonnegative().safe(),
  crystals: experienceCrystals,
  victoryHash: z.string().length(64),
});
export function bandReward(band: number, moneyDie: number, crystalDie: number) {
  if (
    ![band, moneyDie, crystalDie].every(Number.isInteger) ||
    band < 1 ||
    band > 6 ||
    moneyDie < 1 ||
    moneyDie > 10 ||
    crystalDie < 1 ||
    crystalDie > 10
  )
    throw new RangeError("Dados/banda inválidos");
  const goldTokens =
    band === 1
      ? 2 + Math.floor(moneyDie / 2)
      : band === 2
        ? 4 + Math.floor(moneyDie / 2)
        : [0, 0, 0, 5, 8, 12, 18][band]! + moneyDie;
  const crystals = { small: 0, medium: 0, large: 0 },
    d = crystalDie;
  if (band === 1) crystals.small = d === 10 ? 2 : d >= 4 ? 1 : 0;
  if (band === 2) {
    crystals.small = d >= 8 && d <= 9 ? 2 : d >= 3 && d <= 7 ? 1 : 0;
    crystals.medium = d === 10 ? 1 : 0;
  }
  if (band === 3) {
    crystals.small = d >= 3 && d <= 5 ? 2 : 0;
    crystals.medium = d === 10 ? 2 : d >= 6 ? 1 : 0;
  }
  if (band === 4) {
    crystals.medium = d >= 5 && d <= 8 ? 2 : d >= 2 && d <= 4 ? 1 : 0;
    crystals.large = d >= 9 ? 1 : 0;
  }
  if (band === 5) {
    crystals.medium = d <= 2 ? 1 : d <= 5 ? 2 : 0;
    crystals.large = d === 10 ? 2 : d >= 6 ? 1 : 0;
  }
  if (band === 6) {
    crystals.medium = d <= 3 ? 2 : 0;
    crystals.large = d >= 8 ? 2 : d >= 4 ? 1 : 0;
  }
  return { goldTokens, crystals };
}
export function rollWaveReward(input: {
  attemptId: string;
  characterId: string;
  level: number;
  wave: number;
  seed: string;
  victoryHash: string;
}) {
  const band = rewardBands[input.level - 1]?.[input.wave - 1];
  if (!band) throw new RangeError("Oleada sin banda");
  const [moneyDie, next] = rollDie(seedRng(input.seed), 10),
    [crystalDie] = rollDie(next, 10);
  return waveRewardReceipt.parse({
    version: waveRewardsVersion,
    rngVersion,
    attemptId: input.attemptId,
    characterId: input.characterId,
    wave: input.wave,
    seed: input.seed,
    victoryHash: input.victoryHash,
    band,
    moneyDie,
    crystalDie,
    ...bandReward(band, moneyDie, crystalDie),
  });
}
