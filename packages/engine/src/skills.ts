import type { Fighter } from "./attack.ts";
import { thresholds } from "./dice.ts";
import {
  currentCalculationVersion,
  skillCapacity,
  capacityThresholds,
} from "./current-rules.ts";

export const coreCalculationVersion = "core03-sheet-v1";
export const coreNaturalOnePolicy = "requiresImpact";

export function usesCurrentRules(fighter: Pick<Fighter, "rulesVersion">) {
  return fighter.rulesVersion === currentCalculationVersion;
}
export function fighterSkillValue(
  fighter: Pick<Fighter, "rulesVersion" | "actorType"> &
    Partial<Pick<Fighter, "armor">>,
  attribute: number,
  training: number,
  key?:
    "strength" | "dexterity" | "perception" | "will" | "knowledge" | "presence",
) {
  return fighter.rulesVersion === currentCalculationVersion
    ? (key && fighter.actorType !== "creature" && fighter.armor?.remaining !== 0
        ? 2 *
          (fighter.armor?.model.attributeBonuses?.[
            key as "strength" | "dexterity"
          ] ?? 0)
        : 0) +
        skillCapacity(
          attribute,
          training,
          fighter.actorType === "creature" ? "creature" : "human",
        )
    : skillValue(attribute, training, fighter.actorType !== "creature");
}

/** Universal CORE 01 sum. Creatures may have attributes above the human range. */
export function skillValue(attribute: number, training: number, human = true) {
  if (
    !Number.isSafeInteger(attribute) ||
    attribute < (human ? 5 : 0) ||
    (human && attribute > 50) ||
    !Number.isInteger(training) ||
    training < 0 ||
    training > 50
  )
    throw new RangeError("Atributo o entrenamiento fuera de rango");
  return Math.min(100, attribute + training);
}

export function attackSkill(
  fighter: Fighter,
  model = fighter.weapon.model,
  thrown = false,
) {
  if (thrown) {
    if (!fighter.sheet) throw new RangeError("Falta ficha para Arrojar arma");
    const attribute = usesCurrentRules(fighter)
      ? fighter.sheet.attributes.perception
      : fighter.sheet.attributes.dexterity;
    const mastery = fighter.sheet.mastery.throwing ?? 0;
    return {
      attribute,
      mastery,
      capacity: fighterSkillValue(fighter, attribute, mastery, "perception"),
      domain: "throwing",
    };
  }
  if (fighter.actorType === "creature") {
    const action = fighter.creatureActions?.find(
      (a) => a.model.id === model.id,
    );
    const attribute =
      action?.attributeKey && fighter.creatureAttributes?.[action.attributeKey];
    if (!action || typeof attribute !== "number")
      throw new RangeError(
        "Falta Atributo asociado en la acción " + model.label,
      );
    return {
      attribute,
      mastery: action.value,
      capacity: fighterSkillValue(fighter, attribute, action.value),
      domain: model.id,
    };
  }
  if (!fighter.sheet || !model.skill)
    throw new RangeError("Falta ficha o Dominio del arma " + model.label);
  const attribute = fighter.sheet.attributes[model.skill.attribute];
  const mastery = fighter.sheet.mastery[model.skill.domain] ?? 0;
  return {
    attribute,
    mastery,
    capacity: fighterSkillValue(
      fighter,
      attribute,
      mastery,
      model.skill.attribute,
    ),
    domain: model.skill.domain,
  };
}

export function totalBodyResistance(fighter: Fighter) {
  const r = bodyResistance(fighter);
  return r.naturalResistance + r.armorBonus;
}
export function bodyResistance(fighter: Fighter) {
  if (fighter.naturalResistance === undefined)
    throw new RangeError("Falta Resistencia natural de " + fighter.id);
  const bonus = (item: Fighter["armor"] | Fighter["shield"]) => {
    if (!item || item.remaining === 0) return 0;
    if (item.model.resistanceBonus === undefined)
      throw new RangeError(
        "Falta bonificación de Resistencia de " + item.model.label,
      );
    return item.model.resistanceBonus;
  };
  const hands = fighter.hands;
  const shieldEquipped =
    !hands || hands.right === "shield" || hands.left === "shield";
  return {
    naturalResistance: fighter.naturalResistance,
    armorBonus: bonus(fighter.armor),
    shieldBonus: shieldEquipped ? bonus(fighter.shield) : 0,
  };
}

/** Produces the immutable comparison context captured by the attack event. */
export function coreResistance(
  attacker: Fighter,
  defender: Fighter,
  model = attacker.weapon.model,
  thrown = false,
) {
  const skill = attackSkill(attacker, model, thrown);
  return {
    version: usesCurrentRules(attacker)
      ? ("resistance-core-v2" as const)
      : ("resistance-experiment-v1" as const),
    associatedAttribute: skill.attribute,
    ...(usesCurrentRules(attacker) &&
      attacker.actorType !== "creature" &&
      attacker.armor?.remaining !== 0 &&
      model.skill &&
      !!attacker.armor?.model.attributeBonuses?.[
        model.skill.attribute as "strength" | "dexterity"
      ] &&
      ["strength", "dexterity"].includes(model.skill.attribute) && {
        capacityBonus:
          2 *
          (attacker.armor?.model.attributeBonuses?.[
            model.skill.attribute as "strength" | "dexterity"
          ] ?? 0),
      }),
    mastery: skill.mastery,
    ...bodyResistance(defender),
    naturalOne: (usesCurrentRules(attacker)
      ? "alwaysCritical"
      : coreNaturalOnePolicy) as "alwaysCritical" | "requiresImpact",
    gradeBasis: "modifiedRoll" as const,
  };
}

export function commonSkills(fighter: Fighter) {
  if (!fighter.sheet) throw new RangeError("Falta ficha de " + fighter.id);
  const { attributes: a, training: t } = fighter.sheet;
  return {
    dodge: fighterSkillValue(fighter, a.dexterity, t.dodge ?? 0, "dexterity"),
    alert: fighterSkillValue(fighter, a.perception, t.alert ?? 0),
    endurance: fighterSkillValue(
      fighter,
      a.strength,
      t.endurance ?? 0,
      "strength",
    ),
    firstAid: fighterSkillValue(fighter, a.knowledge, t.firstAid ?? 0),
  };
}

export function combatSkill(
  fighter: Fighter,
  key: "dodge" | "alert" | "endurance" | "firstAid",
  core: boolean,
) {
  if (core && usesCurrentRules(fighter) && fighter.actorType === "creature") {
    const skill =
      key === "dodge"
        ? fighter.creatureReactions?.dodge
        : fighter.creatureSkills?.[key];
    if (!skill?.attributeKey || skill.value === undefined) return 0;
    return fighterSkillValue(
      fighter,
      fighter.creatureAttributes?.[skill.attributeKey] ?? NaN,
      skill.value,
    );
  }
  return core && fighter.actorType !== "creature"
    ? commonSkills(fighter)[key]
    : (fighter[key] ?? 0);
}

export function attackThresholds(
  fighter: Fighter,
  model = fighter.weapon.model,
) {
  const capacity = attackSkill(fighter, model).capacity;
  return usesCurrentRules(fighter)
    ? capacityThresholds(capacity)
    : thresholds(capacity);
}
