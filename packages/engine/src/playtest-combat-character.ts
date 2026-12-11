import { fighterState, type Fighter } from "./attack.ts";
import {
  deriveHumanReserves,
  currentCalculationVersion,
} from "./current-rules.ts";
import { commonSkills, attackSkill, fighterSkillValue } from "./skills.ts";
import type { OwnedPlaytestCharacter } from "./playtest-profile.ts";

export type PlaytestCombatModels = {
  devices?: readonly {
    id: string;
    device?: NonNullable<Fighter["technology"]>["model"];
  }[];
  weapons: readonly Fighter["weapon"]["model"][];
  armors: readonly NonNullable<Fighter["armor"]>["model"][];
  shields: readonly NonNullable<Fighter["shield"]>["model"][];
};
const domains = {
  swords: "dominio_de_espadas",
  daggers: "dominio_de_dagas",
  axes: "dominio_de_hachas",
  maces: "dominio_de_mazas",
  heavy: "dominio_de_armas_pesadas",
  sabers: "dominio_de_sables",
  spears: "dominio_de_lanzas",
  manualTechnology: "dominio_de_armas_tecnologicas_manuales",
  throwing: "dominio_de_armas_arrojadizas",
  bows: "dominio_del_arco",
  firearms: "dominio_de_armas_de_fuego",
  advancedTechnology: "dominio_de_armas_tecnologicas_avanzadas",
};
/** Explicit bench resistance, never a canonical value or a grant of weapon training. */
export function playtestCombatCharacter(
  c: OwnedPlaytestCharacter,
  models: PlaytestCombatModels,
  naturalResistance: number,
): Fighter {
  if (c.source.traits.includes("ceguera_congenita"))
    throw new RangeError(
      "Combate con ceguera pendiente de reglas; tu ficha se conserva",
    );
  const item = (id: string | null) => c.inventory.find((i) => i.id === id);
  const right = item(c.equipment.mainHand),
    left = item(c.equipment.offHand);
  const held = [right, left].filter((i) => i?.kind === "weapon");
  const primary =
    held[0] ??
    (c.equipment.device
      ? c.inventory.find((i) => i.kind === "weapon")
      : undefined);
  if (!primary?.catalogId)
    throw new RangeError("Equipá un arma poseída antes de entrar al combate");
  const model = models.weapons.find((w) => w.id === primary.catalogId);
  if (!model) throw new RangeError("Arma sin modelo compatible");
  const secondary = held.find((i) => i?.id !== primary.id);
  const powered =
    model.id === "diskos-off"
      ? models.weapons.find((w) => w.id === "diskos-on")
      : undefined;
  const secondaryModel =
    secondary && models.weapons.find((w) => w.id === secondary.catalogId);
  const armor = item(c.equipment.armor),
    armorModel = armor && models.armors.find((m) => m.id === armor.catalogId);
  const shield = [right, left].find((i) => i?.kind === "shield"),
    shieldModel =
      shield && models.shields.find((m) => m.id === shield.catalogId);
  const skill = (id: string) =>
    c.progression.skills.find((s) => s.catalogId === id)?.training ?? 0;
  const mastery = Object.fromEntries(
    Object.entries(domains).map(([domain, id]) => [domain, skill(id)]),
  );
  const max = deriveHumanReserves(c.progression.attributes);
  const slot = (i: typeof right): "weapon" | "reserve" | "shield" | null =>
    !i
      ? null
      : i.kind === "shield"
        ? "shield"
        : i.id === primary.id
          ? "weapon"
          : i.id === secondary?.id
            ? "reserve"
            : null;
  const f = fighterState.parse({
    ...(c.equipment.device &&
      (() => {
        const owned = item(c.equipment.device);
        const definition = models.devices?.find(
          (d) => d.id === owned?.catalogId,
        )?.device;
        if (!owned || !definition)
          throw new RangeError("Dispositivo sin modelo compatible");
        return {
          technology: {
            instanceId: owned.id,
            model: definition,
            remaining: owned.energy ?? definition.capacity,
            active: false,
            durability: owned.durability,
          },
        };
      })()),
    ...(c.equipment.accessory && {
      electricProtector:
        item(c.equipment.accessory)?.catalogId === "electric-protector",
    }),
    id: c.id,
    schemaVersion: 3,
    rulesVersion: currentCalculationVersion,
    catalogVersion: c.catalogVersion,
    source: {
      sourceDoc: "CORE02 + CORE03 + perfil de ensayo autorizado",
      sourceSection:
        "creation-resistance-4-v1 · Resistencia provisional del banco",
      status: "BANCO_DE_PRUEBAS",
    },
    sheet: {
      name: c.name,
      role: c.source.archetypeId,
      attributes: c.progression.attributes,
      training: {
        ...Object.fromEntries(
          c.progression.skills.map((s) => [s.id, s.training]),
        ),
        alert: skill("alerta"),
        dodge: skill("esquivar"),
        endurance: skill("aguante"),
        firstAid: skill("primeros_auxilios"),
        temple: skill("temple"),
        deception: skill("engano"),
        intuition: skill("intuicion"),
      },
      mastery,
    },
    ...max,
    health: max.healthMax,
    mentalHealth: max.mentalHealthMax,
    vigor: max.vigorMax,
    naturalResistance,
    actorType: "human",
    mastery: mastery[model.skill!.domain] ?? 0,
    dodge: 0,
    parry: 0,
    alert: 0,
    endurance: 0,
    recovery: "none",
    weapon: { model: powered ?? model, remaining: primary.durability },
    ...(powered && {
      energy: {
        capacity: 10,
        remaining: Math.min(primary.energy ?? 10, 10),
        perRound: 0,
        betweenEncounters: 0,
        mode: "off",
        fallback: model,
        extended: false,
        controls: {
          powerOn: { action: "minor", vigor: 0, energy: 0 },
          powerOff: { action: "minor", vigor: 0, energy: 0 },
          extend: { action: "minor", vigor: 0, energy: 0 },
          retract: { action: "minor", vigor: 0, energy: 0 },
        },
      },
    }),
    ...(secondaryModel &&
      secondary && {
        reserveWeapon: {
          model: secondaryModel,
          remaining: secondary.durability,
        },
      }),
    armor:
      armorModel && armor
        ? { model: armorModel, remaining: armor.durability }
        : null,
    shield:
      shieldModel && shield
        ? { model: shieldModel, remaining: shield.durability }
        : null,
    hands: { right: slot(right), left: slot(left) },
    injections: {
      medical: c.inventory
        .filter(
          (i) => i.kind === "consumable" && i.catalogId === "medical-injection",
        )
        .reduce((n, i) => n + i.quantity, 0),
      stamina: c.inventory
        .filter(
          (i) => i.kind === "consumable" && i.catalogId === "stamina-injection",
        )
        .reduce((n, i) => n + i.quantity, 0),
    },
  });
  Object.assign(f, commonSkills(f));
  f.mastery = attackSkill(f).mastery;
  f.parry = fighterSkillValue(f, c.progression.attributes.dexterity, f.mastery);
  return f;
}
