import {
  makeColiseumWave as historicalWave,
  type ColiseumEntry,
  type ColiseumSettings,
  type ColiseumProfile,
} from "../../engine/src/coliseum.ts";
import { currentCalculationVersion } from "../../engine/src/current-rules.ts";
import { currentCreatureCatalog } from "./coliseum.ts";
import { withCombatVigor } from "./combat-vigor.ts";

/** Called only when creating a new run, never when validating or loading an existing one. */
export function newColiseumSettings(
  settings: ColiseumSettings,
  party: readonly ColiseumEntry[],
): ColiseumSettings {
  const current = party.every(
    (p) => p.fighter.rulesVersion === currentCalculationVersion,
  );
  if (
    !current &&
    party.some((p) => p.fighter.rulesVersion === currentCalculationVersion)
  )
    throw new RangeError(
      "No se pueden mezclar fichas actuales e históricas en una carrera",
    );
  return {
    ...settings,
    calculationVersion: current ? currentCalculationVersion : "core03-sheet-v1",
    combatVersion: current ? "core03-combat-v2" : "core03-combat-v1",
  };
}

/** Version chosen by the run, so historical wave regeneration remains identical. */
export function makeColiseumWave(
  number: number,
  party: readonly ColiseumEntry[],
  settings: ColiseumSettings,
  historicalCatalog: readonly ColiseumProfile[],
) {
  if (settings.calculationVersion !== currentCalculationVersion)
    return historicalWave(number, party, settings, historicalCatalog);
  const wave = historicalWave(number, party, settings, currentCreatureCatalog);
  return { ...wave, setup: withCombatVigor(wave.setup) };
}
