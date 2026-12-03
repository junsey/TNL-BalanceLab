import { z } from "zod";

export const attackProfileVersion = "weapon-attack-profiles-v1";
export const profileCombatVersion = "core03-combat-vigor-v1";
export const profileEngineVersion = "0.16.0-combat-vigor";
export const activePreparationVersion = "active-preparations-v1";
export const preparationEngineVersion = "0.17.0-active-recovery";
export const profileCatalogVersion = "core03-weapon-profiles-2026-12-03-v1";
export const attackProfileId = z.enum(["contained", "precise", "special"]);
// Constants are real damage expressions, not synthetic dice (and consume no RNG).
export const damageExpression = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,5}|[1-9]\d{0,2}d(?:[2-9]|[1-9]\d{1,3})(?:\+\d{1,5})?)$/,
  );
export const weaponAttackProfile = z
  .strictObject({
    id: attackProfileId,
    label: z.string().min(1),
    damage: damageExpression,
    halfExtra: damageExpression,
    quarterExtra: damageExpression,
    vigorCost: z.number().int().nonnegative().max(100),
    energyCost: z.number().int().nonnegative().max(100),
    offensiveEffects: z.boolean(),
    statuses: z.boolean(),
    criticalInjuries: z.boolean(),
  })
  .superRefine((profile, ctx) => {
    if (
      profile.id === "contained" &&
      (profile.vigorCost !== 0 ||
        profile.energyCost !== 0 ||
        profile.halfExtra !== "1" ||
        profile.quarterExtra !== "2" ||
        profile.offensiveEffects ||
        profile.statuses ||
        profile.criticalInjuries)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Contenido: coste cero, extras +1/+2 y sin efectos ofensivos, estados ni lesiones",
      });
  });
export const weaponAttackProfiles = z
  .strictObject({
    version: z.literal(attackProfileVersion),
    catalogVersion: z.literal(profileCatalogVersion),
    physicalWeaponId: z.string().min(1),
    mode: z.enum(["physical", "powered"]),
    profiles: z.array(weaponAttackProfile).min(1).max(3),
  })
  .superRefine((bundle, ctx) => {
    const ids = bundle.profiles.map((p) => p.id);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", message: "Perfiles duplicados" });
    if (
      bundle.mode === "physical" &&
      (!ids.includes("contained") ||
        !ids.includes("precise") ||
        ids.includes("special"))
    )
      ctx.addIssue({
        code: "custom",
        message: "Modo físico requiere contenido y preciso",
      });
    if (bundle.mode === "powered" && (ids.length !== 1 || ids[0] !== "special"))
      ctx.addIssue({
        code: "custom",
        message:
          "Modo activado requiere perfil especial; usar el control de apagado para perfiles físicos",
      });
  });
export type AttackProfileId = z.infer<typeof attackProfileId>;
export type WeaponAttackProfile = z.infer<typeof weaponAttackProfile>;
