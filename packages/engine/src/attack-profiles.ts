import {
  weapon,
  weaponAttackProfiles,
  attackProfileId,
  damageExpression,
  type AttackProfileId,
  type WeaponAttackProfile,
} from "../../schemas/src/index.ts";
import type { z } from "zod";
import { rollDice } from "./dice.ts";
import type { Rng } from "./rng.ts";
export {
  attackProfileVersion,
  profileCombatVersion,
  profileEngineVersion,
  profileCatalogVersion,
} from "../../schemas/src/attack-profiles.ts";
export type {
  AttackProfileId,
  WeaponAttackProfile,
} from "../../schemas/src/attack-profiles.ts";

/** Exact declared identity only: no fallback based on energy, Vigor or UI state. */
export function resolveWeaponAttackProfile(
  model: z.infer<typeof weapon>,
  requested: AttackProfileId,
): Readonly<WeaponAttackProfile> {
  const id = attackProfileId.parse(requested);
  const bundle = weaponAttackProfiles.parse(model.attackProfiles);
  const profile = bundle.profiles.find((p) => p.id === id);
  if (!profile)
    throw new RangeError(
      `Perfil ${id} no disponible en el modo actual de ${model.label}`,
    );
  return Object.freeze({ ...profile });
}

export function rollProfileDamageExpression(expression: string, rng: Rng) {
  damageExpression.parse(expression);
  return expression.includes("d")
    ? rollDice(expression, rng)
    : { faces: [] as number[], total: Number(expression), rng };
}

export function rollAttackProfileDamage(
  profile: Readonly<WeaponAttackProfile>,
  grade: "normal" | "half" | "quarter" | "critical",
  rng: Rng,
  thrown = false,
) {
  const expressions = [profile.damage];
  if (grade === "half") expressions.push(profile.halfExtra);
  if (grade === "quarter" || grade === "critical")
    expressions.push(profile.quarterExtra);
  if (thrown) expressions.push("1d6");
  let state = rng;
  let total = 0;
  const dice = expressions.map((expression) => {
    const result = rollProfileDamageExpression(expression, state);
    state = result.rng;
    total += result.total;
    return { expression, faces: result.faces, total: result.total };
  });
  return { dice, total, rng: state };
}
