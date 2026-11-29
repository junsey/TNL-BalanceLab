import { mkdir, writeFile } from "node:fs/promises";
import { currentCombatFixture } from "../packages/fixtures/src/current-combat.ts";
import { currentCreatureCatalog } from "../packages/fixtures/src/coliseum.ts";
import {
  playtestLevelCatalog,
  playtestEncounterProviderVersion,
} from "../packages/fixtures/src/playtest-encounters.ts";
import {
  playtestArena,
  playtestSpawnZones,
} from "../packages/engine/src/playtest-encounters.ts";
import { runAutomaticEncounter } from "../packages/engine/src/automation.ts";
import { startTacticalEncounter } from "../packages/engine/src/tactical.ts";
import { simulationVersions } from "../packages/engine/src/versions.ts";

const sample = 30;
const results = playtestLevelCatalog.map((level) => {
  if (level.status === "pending")
    return {
      level: level.id,
      status: level.status,
      pack: level.pack,
      note: level.notes,
    };
  const outcomes: Record<string, number> = {};
  let totalRounds = 0,
    totalHealthLost = 0;
  const hashes: string[] = [];
  let versions: ReturnType<typeof simulationVersions> | null = null;
  for (let i = 0; i < sample; i++) {
    const seed = `playtest-level-audit-${level.id}-${i}`,
      setup = currentCombatFixture(seed);
    const player = setup.participants[0]!;
    player.zone = "0,0";
    const spawn = playtestSpawnZones(seed, level.pack.length);
    setup.zones = playtestArena();
    setup.roundLimit = 100;
    setup.light = "sufficient";
    setup.mapLabel = "Arena19zonas de ensayo";
    setup.participants = [
      player,
      ...level.pack.map((id, index) => ({
        fighter: currentCreatureCatalog
          .find((c) => c.id === id && !c.pending.length)!
          .instantiate(seed + ":enemy:" + index, "enemy-" + index).fighter,
        zone: spawn[index]!,
      })),
    ];
    const result = runAutomaticEncounter(
      startTacticalEncounter(setup).state,
      new Map(),
      { actionLimit: 20000 },
    );
    const outcome = result.state.outcome ?? result.status;
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    totalRounds += result.state.round;
    totalHealthLost += Math.max(
      0,
      player.fighter.health -
        result.state.actors.find((a) => a.fighter.id === setup.player)!.fighter
          .health,
    );
    hashes.push(result.hash);
    versions = simulationVersions(setup, result.state.engineVersion);
  }
  return {
    level: level.id,
    status: level.status,
    pack: level.pack,
    sample,
    outcomes,
    meanRounds: totalRounds / sample,
    meanHealthLost: totalHealthLost / sample,
    firstHash: hashes[0],
    lastHash: hashes.at(-1),
    versions,
  };
});
await mkdir("reports/playtest-v2", { recursive: true });
await writeFile(
  "reports/playtest-v2/encounter-difficulty-v1.json",
  JSON.stringify(
    {
      providerVersion: playtestEncounterProviderVersion,
      fixture:
        "Vigía aprobado convertido explícitamente al CORE actual; IA automática también para el PJ solo en esta auditoría",
      scope:
        "Ensayo parcial, sin recompensas. No demuestra dificultad creciente ni aprueba balance. Niveles4/5 pendientes; cada personaje puede dar resultados distintos.",
      results,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Informe de dificultad:90 encuentros reproducibles,3 presets heredados; niveles4/5 pendientes.",
);
