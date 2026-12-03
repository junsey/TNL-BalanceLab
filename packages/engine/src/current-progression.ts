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
  attributeBonus,
} from "./current-rules.ts";
import { rollDie, rngVersion, type Rng } from "./rng.ts";

export const progressionVersion = "core04-crystals-v1";
export const experienceCrystalSizes = ["small", "medium", "large"] as const;
export const experienceCrystalSides = {
  small: 4,
  medium: 8,
  large: 12,
} as const;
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
  const sizes = experienceCrystalSizes;
  const count = sizes.reduce((sum, size) => sum + selection.crystals[size], 0);
  if (!Number.isSafeInteger(count) || count < 1 || count > 1000)
    throw new RangeError("Cantidad de cristales inválida");
  for (const size of sizes)
    if (character.crystals[size] < selection.crystals[size])
      throw new RangeError("Cristales insuficientes");
  const skill = character.skills.find((s) => s.id === selection.targetId);
  const attribute = currentAttributeKey.safeParse(selection.targetId);
  if (selection.kind === "attribute" && !attribute.success)
    throw new RangeError("Atributo desconocido");
  const target = currentImprovementTarget(
    character,
    selection.kind,
    selection.targetId,
  );
  if (target.reason) throw new RangeError(target.reason);
  const before = target.before;
  if (selection.kind === "attribute") {
    if (selection.crystals.small)
      throw new RangeError("Los cristales pequeños no mejoran Atributos");
    if (before === 30 || count > 30 - before)
      throw new RangeError("Cantidad superior a los incrementos posibles");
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
    const sides = experienceCrystalSides[size];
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

/** Read-only eligibility and numeric presentation share the same domain contracts. */
export function currentImprovementTarget(
  raw: ProgressionCharacter,
  kind: ImprovementSelection["kind"],
  targetId: string,
) {
  const character = progressionCharacter.parse(raw);
  if (kind === "attribute") {
    const key = currentAttributeKey.parse(targetId),
      before = character.attributes[key];
    return {
      kind,
      targetId: key,
      label: key,
      before,
      limit: 30,
      bonus: attributeBonus(before),
      capacity: null as number | null,
      thresholds: null as ReturnType<typeof capacityThresholds> | null,
      threshold: before < 25 ? 5 : 8,
      maxAttempts: 30 - before,
      reason: before === 30 ? "Atributo máximo alcanzado" : "",
    };
  }
  const skill = character.skills.find((s) => s.id === targetId);
  if (!skill) throw new RangeError("Habilidad no elegible");
  const capacity = skillCapacity(
    character.attributes[skill.attribute],
    skill.training,
  );
  return {
    kind,
    targetId,
    label: skill.label,
    before: skill.training,
    limit: 100,
    bonus: attributeBonus(character.attributes[skill.attribute]),
    capacity,
    thresholds: capacityThresholds(capacity),
    threshold: null,
    maxAttempts: 1000,
    reason:
      skill.seer && !character.isSeer
        ? "Habilidad no elegible: requiere condición Seer"
        : skill.trained && skill.training === 0
          ? "Requiere Aprender con cristales (mínimo20)"
          : skill.training === 100
            ? "Entrenamiento máximo alcanzado"
            : "",
  };
}
export function currentImprovementSelectionView(
  raw: ProgressionCharacter,
  kind: ImprovementSelection["kind"],
  targetId: string,
  counts: z.infer<typeof experienceCrystals>,
) {
  const character = progressionCharacter.parse(raw),
    crystals = experienceCrystals.parse(counts),
    target = currentImprovementTarget(character, kind, targetId),
    count = experienceCrystalSizes.reduce((n, size) => n + crystals[size], 0);
  const overBalance = experienceCrystalSizes.some(
    (size) => crystals[size] > character.crystals[size],
  );
  const reason =
    target.reason ||
    (!Number.isSafeInteger(count) || count > 1000
      ? "Demasiados cristales seleccionados"
      : overBalance
        ? "Cristales insuficientes"
        : kind === "attribute" && crystals.small
          ? "Los pequeños no mejoran Atributos"
          : kind === "attribute" && count > target.maxAttempts
            ? "Cantidad superior a los incrementos posibles"
            : count === 0
              ? "Seleccioná al menos un cristal"
              : "");
  const rawMaximum = experienceCrystalSizes.reduce(
      (n, size) => n + experienceCrystalSides[size] * crystals[size],
      0,
    ),
    remaining = target.limit - target.before;
  return {
    target,
    count,
    reason,
    canConfirm: reason === "",
    canAdd: Object.fromEntries(
      experienceCrystalSizes.map((size) => [
        size,
        !target.reason &&
          count < 1000 &&
          crystals[size] < character.crystals[size] &&
          (kind === "skill" ||
            (size !== "small" && count < target.maxAttempts)),
      ]),
    ) as Record<(typeof experienceCrystalSizes)[number], boolean>,
    rawMinimum: count,
    rawMaximum,
    effectiveMinimum: Math.min(remaining, count),
    effectiveMaximum: Math.min(remaining, rawMaximum),
    overflowPossible: kind === "skill" && rawMaximum > remaining,
    mayCross25:
      kind === "attribute" &&
      target.before < 25 &&
      target.before + count >= 25 &&
      count > 1,
  };
}
const improvementResultSchema = z
  .object({
    character: progressionCharacter,
    selection: improvementSelection,
    before: z.number().int().min(0).max(100),
    after: z.number().int().min(0).max(100),
    excess: z.number().int().nonnegative().safe(),
    rolls: z
      .array(
        z.strictObject({
          size: z.enum(experienceCrystalSizes),
          sides: z.number().int().min(4).max(12),
          result: z.number().int().min(1).max(12),
          threshold: z.union([z.literal(5), z.literal(8), z.null()]),
          before: z.number().int().min(0).max(100),
          after: z.number().int().min(0).max(100),
          success: z.boolean(),
        }),
      )
      .max(1000),
    rulesVersion: z.literal(currentRulesVersion),
    progressionVersion: z.literal(progressionVersion),
    rngVersion: z.literal(rngVersion),
  })
  .superRefine((r, ctx) => {
    if (
      r.rolls.some(
        (d) => d.sides !== experienceCrystalSides[d.size] || d.result > d.sides,
      ) ||
      r.rolls.length !==
        experienceCrystalSizes.reduce((n, s) => n + r.selection.crystals[s], 0)
    )
      ctx.addIssue({
        code: "custom",
        message: "Tiradas inconsistentes en la mejora guardada",
      });
  });
export function currentImprovementResultView(raw: unknown) {
  const r = improvementResultSchema.parse(raw),
    before = structuredClone(r.character);
  if (r.selection.kind === "attribute")
    before.attributes[currentAttributeKey.parse(r.selection.targetId)] =
      r.before;
  else {
    const skill = before.skills.find((s) => s.id === r.selection.targetId);
    if (!skill) throw new RangeError("Habilidad del resultado no encontrada");
    skill.training = r.before;
  }
  const targetBefore = currentImprovementTarget(
      before,
      r.selection.kind,
      r.selection.targetId,
    ),
    targetAfter = currentImprovementTarget(
      r.character,
      r.selection.kind,
      r.selection.targetId,
    );
  const reservesBefore = deriveHumanReserves(before.attributes),
    reservesAfter = deriveHumanReserves(r.character.attributes);
  const skillsChanged = r.character.skills.flatMap((s) => {
    const old = before.skills.find((v) => v.id === s.id)!;
    const previous = skillCapacity(
        before.attributes[old.attribute],
        old.training,
      ),
      next = skillCapacity(r.character.attributes[s.attribute], s.training);
    return previous === next
      ? []
      : [
          {
            id: s.id,
            label: s.label,
            before: previous,
            after: next,
            thresholds: capacityThresholds(next),
          },
        ];
  });
  return {
    ...r,
    rolls: r.rolls.map((d) => ({ ...d, increment: d.after - d.before })),
    total: r.rolls.reduce((n, d) => n + d.result, 0),
    applied: r.after - r.before,
    targetBefore,
    targetAfter,
    reservesChanged: (
      Object.keys(reservesBefore) as (keyof typeof reservesBefore)[]
    ).flatMap((key) =>
      reservesBefore[key] === reservesAfter[key]
        ? []
        : [{ key, before: reservesBefore[key], after: reservesAfter[key] }],
    ),
    skillsChanged,
  };
}
