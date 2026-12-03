import { z } from "zod";
import { fighterSkillValue } from "./skills.ts";
import { legalDefenses, type Fighter, type AttackRules } from "./attack.ts";
import { coreResistance } from "./skills.ts";
export function legalFeintDefenses(
  attacker: Fighter,
  defender: Fighter,
  rules: AttackRules,
) {
  return legalDefenses(
    defender,
    coreResistance(attacker, defender),
    rules,
  ).filter((d) => d !== "none");
}
import { activePreparationVersion } from "../../schemas/src/attack-profiles.ts";
export { activePreparationVersion } from "../../schemas/src/attack-profiles.ts";
export const tacticalPreparation = z.strictObject({
  version: z.literal(activePreparationVersion),
  turn: z.number().int().nonnegative(),
  guardUntil: z.number().int().nonnegative().nullable(),
  aimTurn: z.number().int().nonnegative().nullable(),
});
export const pendingFeint = z.strictObject({
  version: z.literal(activePreparationVersion),
  actor: z.string().min(1),
  defender: z.string().min(1),
});
export function socialCombatCapacity(
  f: Fighter,
  key: "deception" | "intuition",
) {
  if (f.actorType === "creature") {
    const entry = f.creatureSkills?.[key];
    const attribute = entry && f.creatureAttributes?.[entry.attributeKey];
    return entry && attribute !== undefined
      ? fighterSkillValue(f, attribute, entry.value)
      : null;
  }
  if (!f.sheet) return null;
  return fighterSkillValue(
    f,
    f.sheet.attributes[key === "deception" ? "presence" : "perception"],
    f.sheet.training[key] ??
      f.sheet.training[key === "deception" ? "engano" : "intuicion"] ??
      0,
  );
}
