import { currentCreatureCatalog } from "./coliseum.ts";
import { fighterState, type Fighter } from "../../engine/src/attack.ts";
import { rollDice } from "../../engine/src/dice.ts";
import { seedRng } from "../../engine/src/rng.ts";
import {
  currentAttributeGeneration,
  currentCalculationVersion,
  deriveHumanReserves,
} from "../../engine/src/current-rules.ts";
import {
  commonSkills,
  attackSkill,
  coreResistance,
} from "../../engine/src/skills.ts";
import { standardProfile } from "../../engine/src/profiles.ts";
import { profiledWeapons } from "./weapon-attack-profiles.ts";
import { armors } from "./index.ts";
import type {
  ColiseumProfile,
  ColiseumEntry,
} from "../../engine/src/coliseum.ts";
export const operationalColiseumVersion = "coliseum-operational-v1";
const humanIds = ["pale_raider", "pale_spearman", "pale_brute"] as const;
function human(
  profile: (typeof humanIds)[number],
  seed: string,
  id: string,
): ColiseumEntry {
  let rng = seedRng(seed);
  const rolls: ColiseumEntry["rolls"] = [];
  const roll = (expression: string) => {
    const r = rollDice(expression, rng);
    rng = r.rng;
    rolls.push({ expression, faces: r.faces, total: r.total });
    return r.total;
  };
  const index = humanIds.indexOf(profile),
    categories = [
      ["normal", "very_favored", "favored", "normal", "harmed", "normal"],
      ["favored", "normal", "favored", "favored", "harmed", "normal"],
      ["very_favored", "normal", "normal", "favored", "very_harmed", "normal"],
    ] as const;
  const attributes = Object.fromEntries(
    [
      "strength",
      "dexterity",
      "perception",
      "will",
      "knowledge",
      "presence",
    ].map((key, i) => [
      key,
      roll(currentAttributeGeneration[categories[index]![i]!].formula),
    ]),
  );
  const model = profiledWeapons.find(
    (w) => w.id === ["espada-corta", "lanza", "espadon"][index],
  )!;
  const trainingRows = [
    ["3d6+10", "3d6+10", "2d6", "3d6", "3d6+5", "2d6", "3d6"],
    ["3d6+15", "2d6", "3d6", "3d6", "2d6", "3d6", "0"],
    ["3d6+20", "1d6", "3d6+10", "2d6", "1d6", "2d6", "0"],
  ];
  const [mastery, dodge, endurance, alert, deception, intuition, daggers] =
    trainingRows[index]!.map((x) => (x === "0" ? 0 : roll(x)));
  const armor = armors[index]!;
  const reserves = deriveHumanReserves(attributes);
  const f = fighterState.parse({
    id,
    schemaVersion: 3,
    rulesVersion: currentCalculationVersion,
    catalogVersion: operationalColiseumVersion,
    source: {
      sourceDoc: "Materiales de simulación 03 bis",
      sourceSection: "Humanos experimentales",
      status: "BANCO_DE_PRUEBAS",
    },
    actorType: "human",
    profileId: profile,
    sheet: {
      name: ["Saqueador", "Lancero", "Bruto"][index],
      role: "Humano experimental",
      attributes,
      training: { dodge, endurance, alert, deception, intuition },
      mastery: {
        [model.skill!.domain]: mastery,
        ...(index === 0 && { daggers }),
      },
    },
    ...reserves,
    health: reserves.healthMax,
    mentalHealth: reserves.mentalHealthMax,
    vigor: reserves.vigorMax,
    naturalResistance: 4,
    mastery,
    dodge: 0,
    parry: 0,
    alert: 0,
    endurance: 0,
    recovery: "none",
    weapon: { model, remaining: model.durability },
    ...(index === 0 && {
      reserveWeapon: {
        model: profiledWeapons.find((w) => w.id === "daga")!,
        remaining: null,
      },
    }),
    hands: { right: "weapon", left: model.twoHanded ? "weapon" : null },
    armor: { model: armor, remaining: armor.durability },
    shield: null,
    ai: {
      ...standardProfile,
      style: ["raider", "spearman", "brute"][index],
      defenses:
        index === 0 ? ["dodge", "parry", "none"] : ["parry", "dodge", "none"],
    },
  });
  Object.assign(f, commonSkills(f));
  f.mastery = attackSkill(f).mastery;
  return { fighter: f, rolls, resistance: coreResistance(f, f) };
}
const specials: Record<
  string,
  {
    id: string;
    label: string;
    cost: number;
    damage: string;
    extra: string;
    value: number;
    area?: boolean;
  }
> = {
  four_armed_yellow_man: {
    id: "multiple_blow",
    label: "Golpe múltiple",
    cost: 2,
    damage: "3d6",
    extra: "1d6",
    value: 20,
  },
  yellow_thing: {
    id: "crush",
    label: "Aplastamiento",
    cost: 3,
    damage: "4d8",
    extra: "1d8",
    value: 20,
  },
  fourteen_legged_beast: {
    id: "roll",
    label: "Rodar",
    cost: 3,
    damage: "3d8",
    extra: "1d8",
    value: 15,
    area: true,
  },
};
/** Explicit usable variants. Definitive pending mechanics remain in the original catalog. */
export const operationalColiseumCatalog: ColiseumProfile[] = [
  ...currentCreatureCatalog.map((p) => ({
    ...p,
    pending: [],
    instantiate: (seed: string, id: string) => {
      const entry = p.instantiate(seed, id),
        f = entry.fighter;
      f.catalogVersion = operationalColiseumVersion;
      f.unresolvedMechanics = p.pending.map(
        (x) => "Omitido en variante experimental: " + x,
      );
      const special = specials[p.id];
      if (special) {
        const model = {
          ...f.weapon.model,
          id: special.id,
          label: special.label,
          vigorCost: special.cost,
          damage: special.damage,
          halfExtra: special.extra,
          quarterExtra: special.extra.replace("1d", "2d"),
          damageType: "blunt" as const,
        };
        f.creatureActions!.push({
          model,
          attributeKey: "strength",
          value: special.value,
          ...(special.area && { area: true }),
        });
      }
      entry.fighter = fighterState.parse(f);
      return entry;
    },
  })),
  ...humanIds.map((id) => ({
    id,
    name:
      id === "pale_raider"
        ? "Saqueador"
        : id === "pale_spearman"
          ? "Lancero"
          : "Bruto",
    kind: "human" as const,
    pending: [],
    instantiate: (seed: string, instance: string) => human(id, seed, instance),
  })),
];
