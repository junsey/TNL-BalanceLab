import {
  currentAttributeCategory,
  humanAttribute,
  creationHumanAttribute,
  progressedTraining,
  creationTraining,
  creatureAttribute,
  creatureActionTraining,
  currentHumanAttributes,
  currentRulesVersion,
  currentCalculationVersion,
  currentEngineVersion,
  currentCatalogVersion,
} from "../../schemas/src/current-rules.ts";
import { rollDice } from "./dice.ts";
import type { Rng } from "./rng.ts";

export {
  currentRulesVersion,
  currentCalculationVersion,
  currentEngineVersion,
  currentCatalogVersion,
};
export const currentAttributeGeneration = {
  very_favored: {
    formula: "2d8+8",
    count: 2,
    sides: 8,
    modifier: 8,
    min: 10,
    max: 24,
  },
  favored: { formula: "6d4", count: 6, sides: 4, modifier: 0, min: 6, max: 24 },
  normal: { formula: "3d8", count: 3, sides: 8, modifier: 0, min: 3, max: 24 },
  harmed: { formula: "3d6", count: 3, sides: 6, modifier: 0, min: 3, max: 18 },
  very_harmed: {
    formula: "2d8",
    count: 2,
    sides: 8,
    modifier: 0,
    min: 2,
    max: 16,
  },
} as const;
export type CurrentCategory = keyof typeof currentAttributeGeneration;

/** Universal Bonificación; species validation remains separate from human caps. */
export function attributeBonus(raw: number) {
  return 2 * creatureAttribute.parse(raw) + 2;
}
export function skillCapacity(
  raw: number,
  training: number,
  context: "human" | "creation" | "creature" = "human",
) {
  const attribute =
    context === "creature"
      ? creatureAttribute.parse(raw)
      : context === "creation"
        ? creationHumanAttribute.parse(raw)
        : humanAttribute.parse(raw);
  const learned =
    context === "creature"
      ? creatureActionTraining.parse(training)
      : context === "creation"
        ? creationTraining.parse(training)
        : progressedTraining.parse(training);
  return attributeBonus(attribute) + learned;
}
export function capacityThresholds(capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 0)
    throw new RangeError("Capacidad inválida");
  return {
    normal: capacity,
    half: Math.floor(capacity / 2),
    quarter: Math.floor(capacity / 4),
  };
}
export function deriveHumanReserves(attributes: unknown) {
  const a = currentHumanAttributes.parse(attributes);
  return {
    healthMax: 25 + Math.floor(attributeBonus(a.strength) / 2),
    mentalHealthMax: 25 + Math.floor(attributeBonus(a.will) / 2),
    vigorMax:
      4 +
      Math.floor((attributeBonus(a.strength) + attributeBonus(a.will)) / 20),
  };
}
export function classifyCurrent(
  natural: number,
  capacity: number,
  modified = natural,
) {
  const t = capacityThresholds(capacity);
  if (
    !Number.isInteger(natural) ||
    natural < 1 ||
    natural > 100 ||
    !Number.isSafeInteger(modified) ||
    modified < natural
  )
    throw new RangeError("Resultado porcentual inválido");
  if (natural === 100) return "fumble" as const;
  if (natural === 1) return "critical" as const;
  if (modified > t.normal) return "miss" as const;
  if (modified <= t.quarter) return "quarter" as const;
  if (modified <= t.half) return "half" as const;
  return "normal" as const;
}
export function resolveCurrentSkill(input: {
  attribute: number;
  training: number;
  trained: boolean;
  seerOnly?: boolean;
  isSeer?: boolean;
  natural: number;
}) {
  if (
    (input.trained && input.training === 0) ||
    (input.seerOnly && !input.isSeer)
  )
    throw new RangeError("La habilidad requiere aprendizaje o condición Seer");
  const capacity = skillCapacity(input.attribute, input.training);
  return {
    capacity,
    thresholds: capacityThresholds(capacity),
    grade: classifyCurrent(input.natural, capacity),
  };
}
export function resolveCurrentAttribute(
  raw: number,
  natural: number,
  specificSkillApplicable: boolean,
) {
  if (specificSkillApplicable)
    throw new RangeError("Debe utilizarse la habilidad específica aplicable");
  const capacity = attributeBonus(humanAttribute.parse(raw));
  return {
    capacity,
    thresholds: capacityThresholds(capacity),
    grade: classifyCurrent(natural, capacity),
  };
}
export function evaluateCurrentAttribute(
  category: CurrentCategory,
  faces: readonly number[],
) {
  const key = currentAttributeCategory.parse(category),
    spec = currentAttributeGeneration[key];
  if (
    faces.length !== spec.count ||
    faces.some(
      (face) => !Number.isInteger(face) || face < 1 || face > spec.sides,
    )
  )
    throw new RangeError("Dados incompatibles con la categoría");
  const value = faces.reduce((total, face) => total + face, spec.modifier);
  return {
    category: key,
    formula: spec.formula,
    faces: [...faces],
    value,
    bonus: attributeBonus(value),
  };
}
export function generateCurrentAttribute(category: CurrentCategory, rng: Rng) {
  const key = currentAttributeCategory.parse(category);
  const roll = rollDice(currentAttributeGeneration[key].formula, rng);
  return {
    ...evaluateCurrentAttribute(key, roll.faces),
    drawsBefore: rng.draws,
    drawsAfter: roll.rng.draws,
    rng: roll.rng,
  };
}
export function validateCurrentManualAttribute(
  category: CurrentCategory,
  value: number,
) {
  const spec =
    currentAttributeGeneration[currentAttributeCategory.parse(category)];
  creationHumanAttribute.parse(value);
  if (value < spec.min || value > spec.max)
    throw new RangeError("Atributo fuera del rango de su categoría");
  return value;
}
export function migrateAttributeCategory(category: string): CurrentCategory {
  return currentAttributeCategory.parse(
    category === "slightly_favored"
      ? "normal"
      : category === "slightly_harmed"
        ? "harmed"
        : category,
  );
}

/** Coverage of the inherited test bench, not new RPG effects. Empty tables are never fabricated. */
export function currentModelOmissions(rules: {
  criticalInjuries: boolean;
  fumbleConsequences: boolean;
  equipmentWear: boolean;
  defenseOverflow: boolean;
}) {
  const modules = [
    [
      "criticalInjuries",
      "critical-injuries",
      "Lesiones críticas: tablas pendientes",
    ],
    [
      "fumbleConsequences",
      "fumble-consequences",
      "Pifias: consecuencias pendientes",
    ],
    ["equipmentWear", "equipment-wear", "Deterioro: modelos pendientes"],
    ["defenseOverflow", "defense-overflow", "Parada superada: tabla pendiente"],
  ] as const;
  return modules
    .filter(([key]) => !rules[key])
    .map(([, id, label]) => ({ id, label }));
}
