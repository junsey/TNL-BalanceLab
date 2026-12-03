import { z } from "zod";
import { classifyModified } from "./dice.ts";
import { skillValue } from "./skills.ts";
import { attributeBonus, classifyCurrent } from "./current-rules.ts";

export const resistanceExperiment = z
  .strictObject({
    version: z.enum(["resistance-experiment-v1", "resistance-core-v2"]),
    associatedAttribute: z.number().int().nonnegative().safe(),
    capacityBonus: z.number().int().min(1).max(20).optional(),
    mastery: z.number().int().min(0).max(100),
    weaponSkills: z
      .record(
        z.string().min(1),
        z.strictObject({
          attribute: z.number().int().nonnegative().safe(),
          mastery: z.number().int().min(0).max(100),
        }),
      )
      .optional(),
    naturalResistance: z.number().int().nonnegative().safe(),
    armorBonus: z.number().int().nonnegative().safe(),
    shieldBonus: z.number().int().nonnegative().safe(),
    naturalOne: z.enum(["alwaysCritical", "requiresImpact"]),
    gradeBasis: z.enum(["modifiedRoll", "effectiveThreshold"]),
  })
  .superRefine((value, ctx) => {
    if (
      value.version === "resistance-experiment-v1" &&
      (value.associatedAttribute > 100 ||
        value.mastery > 50 ||
        Object.values(value.weaponSkills ?? {}).some(
          (skill) => skill.attribute > 100 || skill.mastery > 50,
        ))
    )
      ctx.addIssue({
        code: "custom",
        message: "Escala histórica de Resistencia inválida",
      });
    if (
      value.version === "resistance-core-v2" &&
      (value.naturalOne !== "alwaysCritical" ||
        value.gradeBasis !== "modifiedRoll")
    )
      ctx.addIssue({
        code: "custom",
        message:
          "La versión vigente requiere 01 crítico y grados por resultado modificado",
      });
  });

export function compareResistanceAttack(input: unknown, naturalRoll: number) {
  const config = resistanceExperiment.parse(input);
  const natural = z.number().int().min(1).max(100).parse(naturalRoll);
  const current = config.version === "resistance-core-v2";
  const capacity = current
    ? attributeBonus(config.associatedAttribute) +
      config.mastery +
      (config.capacityBonus ?? 0)
    : skillValue(config.associatedAttribute, config.mastery, false);
  const compare = (
    shieldBonus: number,
    reacting = false,
  ): {
    natural: number;
    resistance: number;
    modified: number;
    capacity: number;
    grade: "fumble" | "miss" | "normal" | "half" | "quarter" | "critical";
  } => {
    const resistance =
      config.naturalResistance + config.armorBonus + shieldBonus;
    const modified = natural + resistance;
    const score = config.gradeBasis === "modifiedRoll" ? modified : natural;
    const threshold =
      config.gradeBasis === "modifiedRoll" ? capacity : capacity - resistance;
    const grade = current
      ? natural === 1 && reacting && modified > capacity
        ? "miss"
        : classifyCurrent(natural, capacity, modified)
      : config.gradeBasis === "modifiedRoll"
        ? classifyModified(natural, modified, capacity, config.naturalOne)
        : natural === 100
          ? "fumble"
          : natural === 1 && config.naturalOne === "alwaysCritical"
            ? "critical"
            : modified > capacity
              ? "miss"
              : natural === 1
                ? "critical"
                : score <= Math.floor(threshold / 4)
                  ? "quarter"
                  : score <= Math.floor(threshold / 2)
                    ? "half"
                    : "normal";
    return { natural, resistance, modified, capacity, grade };
  };
  return { initial: compare(0), withShield: compare(config.shieldBonus, true) };
}
