import { z } from "zod";

/** Separate meanings from historical percentage attributes; never reinterpret v1/v2. */
export const currentRulesVersion = "core-2026-11-24-v1";
export const currentCalculationVersion = "core03-sheet-v2";
export const currentEngineVersion = "0.15.0-current-core";
export const currentCatalogVersion = "core-fixtures-v3";
export const currentAttributeKeys = [
  "strength",
  "dexterity",
  "perception",
  "will",
  "knowledge",
  "presence",
] as const;
export const currentAttributeKey = z.enum(currentAttributeKeys);
const count = z.number().int().nonnegative().safe();
export const humanAttribute = count.min(1).max(30);
export const creationHumanAttribute = humanAttribute.max(24);
export const progressedTraining = count.max(100);
export const creationTraining = progressedTraining.max(50);
export const creatureAttribute = count.max(
  Math.floor((Number.MAX_SAFE_INTEGER - 102) / 2),
);
export const creatureActionTraining = count.max(50);
export const experienceCrystals = z.strictObject({
  small: count,
  medium: count,
  large: count,
});
export const startingExperienceCrystals = z.strictObject({
  small: z.literal(10),
  medium: z.literal(0),
  large: z.literal(0),
});
export const currentHumanAttributes = z.strictObject({
  strength: humanAttribute,
  dexterity: humanAttribute,
  perception: humanAttribute,
  will: humanAttribute,
  knowledge: humanAttribute,
  presence: humanAttribute,
});
export const currentCreationAttributes = z.strictObject({
  strength: creationHumanAttribute,
  dexterity: creationHumanAttribute,
  perception: creationHumanAttribute,
  will: creationHumanAttribute,
  knowledge: creationHumanAttribute,
  presence: creationHumanAttribute,
});
export const currentAttributeCategory = z.enum([
  "very_favored",
  "favored",
  "normal",
  "harmed",
  "very_harmed",
]);
const source = z.strictObject({
  sourceDoc: z.string().min(1),
  sourceSection: z.string().min(1),
  status: z.enum([
    "CORE_DEFINIDO",
    "BANCO_DE_PRUEBAS",
    "PENDIENTE_DE_REGLAS",
    "HISTORICO",
  ]),
});
export const currentHumanSheet = z
  .strictObject({
    schemaVersion: z.literal(3),
    rulesVersion: z.literal(currentRulesVersion),
    calculationVersion: z.literal(currentCalculationVersion),
    catalogVersion: z.string().min(1),
    id: z.string().min(1),
    revision: count.min(1),
    name: z.string().trim().min(1).max(120),
    attributes: currentHumanAttributes,
    training: z.record(z.string().min(1), progressedTraining),
    mastery: z.record(z.string().min(1), progressedTraining),
    weaponId: z.string().min(1).nullable(),
    armorId: z.string().min(1).nullable(),
    shieldId: z.string().min(1).nullable(),
    naturalResistance: count.nullable(),
    resistanceSource: source.nullable(),
    source,
  })
  .superRefine((sheet, ctx) => {
    if (
      sheet.naturalResistance !== null &&
      (!sheet.resistanceSource ||
        !["CORE_DEFINIDO", "BANCO_DE_PRUEBAS"].includes(
          sheet.resistanceSource.status,
        ))
    )
      ctx.addIssue({
        code: "custom",
        path: ["resistanceSource"],
        message:
          "Resistencia numérica requiere procedencia confirmada o de ensayo",
      });
  });
export const currentCreationSheet = currentHumanSheet.safeExtend({
  attributes: currentCreationAttributes,
  training: z.record(z.string().min(1), creationTraining),
  mastery: z.record(z.string().min(1), creationTraining),
});
export const currentResources = z
  .strictObject({
    health: z.number().int().safe(),
    healthMax: count.min(1),
    mentalHealth: z.number().int().safe(),
    mentalHealthMax: count.min(1),
    vigor: count,
    vigorMax: count,
  })
  .superRefine((r, ctx) => {
    for (const [value, max] of [
      [r.health, r.healthMax],
      [r.mentalHealth, r.mentalHealthMax],
      [r.vigor, r.vigorMax],
    ] as const)
      if (value > max)
        ctx.addIssue({ code: "custom", message: "Reserva superior al máximo" });
  });
export type CurrentHumanSheet = z.infer<typeof currentHumanSheet>;
export type CurrentAttribute = z.infer<typeof currentAttributeKey>;
export type CurrentResources = z.infer<typeof currentResources>;
