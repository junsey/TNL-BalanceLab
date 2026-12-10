import { playtestEncounterProvider as single } from "./playtest-encounters.ts";
import {
  operationalColiseumCatalog,
  operationalColiseumVersion,
} from "./operational-coliseum.ts";
import {
  waveSeedSet,
  waveSpawns,
  type WavePlan,
} from "../../engine/src/coliseum-waves.ts";
import { rollDie, seedRng } from "../../engine/src/rng.ts";
import type { PlaytestEncounterProvider } from "../../engine/src/playtest-encounters.ts";
import type { OwnedPlaytestCharacter } from "../../engine/src/playtest-profile.ts";
export const waveProviderVersion = "playtest-waves-provider-v1";
const codes: Record<string, string> = {
  P: "small_stinging_creature",
  E: "fire_pit_scorpion",
  A: "four_armed_yellow_man",
  H: "humped_man",
  S: "night_hound",
  C: "yellow_thing",
  B: "fourteen_legged_beast",
  R: "pale_raider",
  L: "pale_spearman",
  G: "pale_brute",
};
export const waveCompositions = [
  [
    ["P", "P", "P"],
    ["2P", "E", "P+E"],
    ["2E", "E+2P", "3P"],
  ],
  [
    ["2E", "E+2P", "3P"],
    ["2E+P", "E+3P", "3E"],
    ["3E+P", "2E+3P", "4E"],
    ["A", "R", "A+P"],
  ],
  [
    ["R", "A", "A+P"],
    ["L", "R+2E", "A+3P"],
    ["H", "L+E", "R+A"],
    ["H+2P", "S", "G"],
    ["S+2E", "H+A", "G+R"],
  ],
  [
    ["L+E", "R+A", "H"],
    ["S", "H+2E", "G+P"],
    ["H+R", "S+A", "G+L"],
    ["C", "S+H", "2G"],
    ["C+2E", "B", "S+G+R"],
    ["B+P", "C+H", "2S+R"],
  ],
  [
    ["S+H", "C", "G+L+R"],
    ["B", "C+A", "2S"],
    ["C+H", "B+2E", "2G+L"],
    ["B+R", "C+S", "2H+G"],
    ["B+A", "C+G", "2S+H"],
    ["B+S", "2C", "2G+2L"],
    ["B+C", "B+S+H", "2C+G"],
  ],
] as const;
export function compositionIds(expression: string) {
  return expression.split("+").flatMap((part) => {
    const m = /^(\d*)([PEAHSCBRLG])$/.exec(part);
    if (!m) throw new RangeError("Composición inválida");
    return Array.from({ length: Number(m[1] || 1) }, () => codes[m[2]!]!);
  });
}
export function createWavePlans(
  character: OwnedPlaytestCharacter,
  level: number,
  seed: string,
  forcedVariant?: number,
): WavePlan[] {
  const rows = waveCompositions[level - 1];
  if (!rows) throw new RangeError("Nivel inexistente");
  return rows.map((row, i) => {
    const seeds = waveSeedSet(seed, i + 1),
      [draw] = rollDie(seedRng(seeds.composition), 3),
      variant = forcedVariant ?? draw;
    const pack = compositionIds(row[variant - 1]!);
    const spawn = waveSpawns(seeds.positions, pack.length, level);
    const setup = single.createSetup(character, "random", null, seeds.combat);
    setup.mapLabel = `Coliseo · Nivel ${level} · Oleada ${i + 1}/${rows.length}`;
    const hero = setup.participants.find((p) => p.fighter.id === character.id)!;
    setup.participants = [
      hero,
      ...pack.map((id, index) => ({
        fighter: operationalColiseumCatalog
          .find((p) => p.id === id)!
          .instantiate(seeds.generation + ":" + index, "enemy-" + index)
          .fighter,
        zone: spawn.positions[index]!,
      })),
    ];
    return { index: i + 1, variant, pattern: spawn.pattern, seeds, setup };
  });
}
export const waveLevelCatalog = waveCompositions.map((rows, i) => ({
  id: i + 1,
  order: i + 1,
  label: `Nivel ${i + 1}`,
  pack: compositionIds(rows[0]![0]),
  waveCount: rows.length,
  version: waveProviderVersion,
  status: "test" as const,
  source: operationalColiseumVersion + " · Materiales 03 bis/ter",
  notes:
    "Ensayo experimental; dificultad de variantes pendiente de calibración amplia.",
}));
export const coliseumWavesProvider: PlaytestEncounterProvider = {
  version: waveProviderVersion,
  levels: waveLevelCatalog,
  createWaves: createWavePlans,
  createSetup: (c, kind, level, seed) =>
    kind === "random"
      ? single.createSetup(c, kind, level, seed)
      : createWavePlans(c, level!, seed)[0]!.setup,
};
