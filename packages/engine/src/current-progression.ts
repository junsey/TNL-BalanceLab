import { z } from "zod";
import {
  currentHumanAttributes,
  currentAttributeKey,
  experienceCrystals,
  progressedTraining,
  currentRulesVersion,
} from "../../schemas/src/current-rules.ts";
import {
  deriveHumanReserves,
  skillCapacity,
  capacityThresholds,
} from "./current-rules.ts";
import { rollDie, rngVersion, type Rng } from "./rng.ts";

export const progressionVersion = "core04-crystals-v1";
export const progressionSkill = z.strictObject({
  id: z.string().min(1),
  catalogId: z.string().min(1),
  label: z.string().min(1),
  attribute: currentAttributeKey,
  training: progressedTraining,
  trained: z.boolean(),
  seer: z.boolean(),
  specialized: z.boolean(),
});
export const progressionCharacter = z.strictObject({
  attributes: currentHumanAttributes,
  skills: z.array(progressionSkill),
  isSeer: z.boolean(),
  crystals: experienceCrystals,
});
export const improvementSelection = z.strictObject({
  kind: z.enum(["skill", "attribute"]),
  targetId: z.string().min(1).max(160),
  crystals: experienceCrystals,
});
export type ProgressionCharacter = z.infer<typeof progressionCharacter>;
export type ImprovementSelection = z.infer<typeof improvementSelection>;

/** Pure engine operation. The server owns the RNG and persists its entire result atomically. */
export function improveCurrentCharacter(
  raw: ProgressionCharacter,
  selectionRaw: ImprovementSelection,
  rng: Rng,
) {
  const character = progressionCharacter.parse(raw),
    selection = improvementSelection.parse(selectionRaw);
  const sizes = ["small", "medium", "large"] as const;
  const count = sizes.reduce((sum, size) => sum + selection.crystals[size], 0);
  if (!Number.isSafeInteger(count) || count < 1 || count > 1000)
    throw new RangeError("Cantidad de cristales inválida");
  for (const size of sizes)
    if (character.crystals[size] < selection.crystals[size])
      throw new RangeError("Cristales insuficientes");
  const skill = character.skills.find((s) => s.id === selection.targetId);
  const attribute = currentAttributeKey.safeParse(selection.targetId);
  let before: number;
  if (selection.kind === "attribute") {
    if (!attribute.success) throw new RangeError("Atributo desconocido");
    before = character.attributes[attribute.data];
    if (selection.crystals.small)
      throw new RangeError("Los cristales pequeños no mejoran Atributos");
    if (before === 30 || count > 30 - before)
      throw new RangeError("Cantidad superior a los incrementos posibles");
  } else {
    if (!skill || (skill.seer && !character.isSeer))
      throw new RangeError("Habilidad no elegible");
    if (skill.trained && skill.training === 0)
      throw new RangeError("Aprendizaje pendiente de reglas");
    before = skill.training;
    if (before === 100) throw new RangeError("Entrenamiento máximo alcanzado");
  }
  let value = before,
    excess = 0;
  const rolls: {
    size: (typeof sizes)[number];
    sides: number;
    result: number;
    threshold: number | null;
    before: number;
    after: number;
    success: boolean;
  }[] = [];
  for (const size of sizes) {
    character.crystals[size] -= selection.crystals[size];
    const sides = { small: 4, medium: 8, large: 12 }[size];
    for (let i = 0; i < selection.crystals[size]; i++) {
      const [result, next] = rollDie(rng, sides);
      rng = next;
      const previous = value,
        threshold =
          selection.kind === "attribute" ? (value < 25 ? 5 : 8) : null;
      if (threshold !== null) value += Number(result >= threshold);
      else {
        excess += Math.max(0, value + result - 100);
        value = Math.min(100, value + result);
      }
      rolls.push({
        size,
        sides,
        result,
        threshold,
        before: previous,
        after: value,
        success: threshold === null || result >= threshold,
      });
    }
  }
  if (selection.kind === "attribute" && attribute.success)
    character.attributes[attribute.data] = value;
  else skill!.training = value;
  const derived = {
    reserves: deriveHumanReserves(character.attributes),
    skills: character.skills.map((s) => ({
      id: s.id,
      ...capacityThresholds(
        skillCapacity(character.attributes[s.attribute], s.training),
      ),
    })),
  };
  return {
    character,
    selection,
    before,
    after: value,
    excess,
    rolls,
    derived,
    rng,
    rulesVersion: currentRulesVersion,
    progressionVersion,
    rngVersion,
  };
}
