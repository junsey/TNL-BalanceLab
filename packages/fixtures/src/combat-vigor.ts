import type { TacticalSetup } from "../../engine/src/tactical.ts";
import { currentCalculationVersion } from "../../engine/src/current-rules.ts";
import { vigorAIVersion } from "../../engine/src/profiles.ts";
import {
  profileCombatVersion,
  activePreparationVersion,
} from "../../schemas/src/attack-profiles.ts";
import { profiledWeapons } from "./weapon-attack-profiles.ts";

/** Explicit new-encounter factory adapter. Never apply while restoring a saved state. */
export function withCombatVigor(input: TacticalSetup): TacticalSetup {
  // Historical scenarios remain reproducible in their declared scale.
  if (input.rules.calculationVersion !== currentCalculationVersion)
    return structuredClone(input);
  if (input.rules.combatVersion !== "core03-combat-v2")
    throw new RangeError("El combate vigente requiere core03-combat-v2");
  const setup = structuredClone(input);
  for (const { fighter } of setup.participants) {
    if (fighter.actorType === "creature") continue;
    const attach = (model: typeof fighter.weapon.model) => {
      const approved = profiledWeapons.find((w) => w.id === model.id);
      if (!approved)
        throw new RangeError(
          `Faltan perfiles de ensayo aprobados: ${model.id}`,
        );
      return {
        ...model,
        revision: Math.max(model.revision, approved.revision),
        attackProfiles: structuredClone(approved.attackProfiles),
      };
    };
    fighter.weapon.model = attach(fighter.weapon.model);
    if (fighter.reserveWeapon)
      fighter.reserveWeapon.model = attach(fighter.reserveWeapon.model);
    if (fighter.stowedDagger)
      fighter.stowedDagger.model = attach(fighter.stowedDagger.model);
    if (fighter.energy?.fallback)
      fighter.energy.fallback = attach(fighter.energy.fallback);
  }
  setup.rules.attackProfilesVersion = profileCombatVersion;
  setup.rules.preparationsVersion = activePreparationVersion;
  setup.rules.vigorAIVersion = vigorAIVersion;
  setup.rules.opportunityTriggerVersion = "zone-exit-opportunity-v2";
  setup.rules.technologyVersion = "body-technology-v1";
  return setup;
}
