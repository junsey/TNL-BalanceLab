import { initialWavePresetMatrix } from "../../engine/src/coliseum.ts";
import {
  playtestArena,
  playtestSpawnZones,
  playtestLevel,
  type PlaytestEncounterProvider,
} from "../../engine/src/playtest-encounters.ts";
import { playtestCombatCharacter } from "../../engine/src/playtest-combat-character.ts";
import { currentCalculationVersion } from "../../engine/src/current-rules.ts";
import { seedRng, rollDie } from "../../engine/src/rng.ts";
import { currentCreatureCatalog } from "./coliseum.ts";
import { weapons, armors } from "./index.ts";
import {
  playtestShields,
  playtestArmors,
  playtestEquipmentCatalog,
} from "./playtest-equipment.ts";
import { withCombatVigor } from "./combat-vigor.ts";

export const playtestEncounterProviderVersion = "playtest-presets-v7-zone-exit";
// Only the first three existing one-character minor-fauna presets are compatible.
// Do not invent levels4/5 or call this sequence balanced difficulty.
export const playtestLevelCatalog = Array.from({ length: 5 }, (_, i) =>
  playtestLevel.parse({
    id: i + 1,
    order: i + 1,
    label: `Nivel ${i + 1}`,
    pack: i < 3 ? initialWavePresetMatrix[i]![0] : [],
    version: playtestEncounterProviderVersion,
    status: i < 3 ? "test" : "pending",
    source: "initialWavePresetMatrix · presets existentes para1PJ, fauna menor",
    notes:
      i < 3
        ? "Ensayo parcial; composición heredada sin aprobación de dificultad creciente"
        : "Composición pendiente de diseño y aprobación; no se puede iniciar",
  }),
);
export const playtestEncounterProvider: PlaytestEncounterProvider = {
  version: playtestEncounterProviderVersion,
  levels: playtestLevelCatalog,
  createSetup(character, kind, level, seed) {
    let pack: string[];
    if (kind === "random") {
      const [choice] = rollDie(
        seedRng(
          JSON.stringify(["playtest-presets-v6-zone-entry", "pack", seed]),
        ),
        3,
      );
      pack = [...initialWavePresetMatrix[choice - 1]![0]!];
    } else {
      const entry = playtestLevelCatalog.find((l) => l.id === level);
      if (!entry || entry.status === "pending")
        throw new RangeError("Composición pendiente de diseño");
      pack = [...entry.pack];
    }
    const player = playtestCombatCharacter(
      character,
      {
        weapons,
        armors: playtestArmors,
        shields: playtestShields,
        devices: playtestEquipmentCatalog,
      },
      4,
    );
    const positions = playtestSpawnZones(seed, pack.length);
    const enemies = pack.map((id, i) => {
      const model = currentCreatureCatalog.find(
        (p) => p.id === id && !p.pending.length,
      );
      if (!model) throw new RangeError("Criatura de ensayo no disponible");
      return {
        fighter: model.instantiate(seed + ":enemy:" + i, "enemy-" + i).fighter,
        zone: positions[i]!,
      };
    });
    return withCombatVigor({
      schemaVersion: 1,
      seed,
      rngStreams: "isolated-streams-v2",
      mapLabel: "Encuentro de ensayo · hexágono19zonas",
      player: player.id,
      playerTeam: [player.id],
      aggressor: "enemies",
      zones: playtestArena(),
      participants: [{ fighter: player, zone: "0,0" }, ...enemies],
      roundLimit: 100,
      stopAtIncapacitation: true,
      light: "sufficient",
      disabled: {
        opportunities: false,
        preparedActions: false,
        stabilization: false,
      },
      maneuvers: { version: 1, kickVigor: 1, sneakVigor: 1, sweepSurcharge: 1 },
      rules: {
        calculationVersion: currentCalculationVersion,
        combatVersion: "core03-combat-v2",
        weaponDomainPolicy: "bonus-plus-domain-v1",
        fumbleConsequences: false,
        criticalInjuries: false,
        dodgeDisplacement: false,
        equipmentWear: false,
        defenseOverflow: false,
      },
    });
  },
};
