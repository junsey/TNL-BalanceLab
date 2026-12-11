import { weapons, armors } from "./index.ts";
import { shield } from "../../schemas/src/index.ts";
import {
  playtestCatalogItem,
  type PlaytestCatalogItem,
} from "../../engine/src/playtest-equipment.ts";
import { currentCreationCatalogData } from "./current-creation-catalog.ts";
import { stateHash } from "../../engine/src/state.ts";
import {
  dragonArea,
  dragonProjectile,
  exoskeletonArmor,
} from "../../engine/src/technology.ts";
export const playtestArmors = [...armors, exoskeletonArmor];
export const playtestEquipmentCatalogVersion =
  "playtest-equipment-v6-body-technology";
const weaponPrices: Record<string, number> = {
  daga: 15,
  "espada-corta": 30,
  lanza: 35,
  hacha: 45,
  espadon: 70,
  "diskos-off": 100,
};
const armorPrices: Record<string, number> = {
  ligera: 35,
  media: 60,
  avanzada: 100,
};
export const playtestShields = (["light", "heavy"] as const).map((size) =>
  shield.parse({
    schemaVersion: 1,
    revision: 1,
    id: "shield-" + size,
    label: size === "light" ? "Escudo ligero" : "Escudo pesado",
    category: size,
    durability: size === "light" ? 8 : 12,
    resistanceBonus: size === "light" ? 3 : 6,
    absorption: null,
    wear: null,
  }),
);
const base = {
  version: playtestEquipmentCatalogVersion,
  source: "CORE03 · catálogo existente de equipo de ensayo",
  status: "test",
  price: null,
  commercial: false,
  currency: "goldTokens",
  availability: "reference",
  weapon: null,
  armor: null,
  shield: null,
  consumable: null,
  possessionTexts: [],
  pending: [],
};
export const playtestEquipmentCatalog: PlaytestCatalogItem[] = [
  ...(
    [
      {
        id: "dragon-breath",
        label: "Aliento de Dragón",
        price: 180,
        requiredLevel: 3,
        device: {
          kind: "dragon",
          capacity: 3,
          area: dragonArea,
          projectile: dragonProjectile,
        },
      },
      {
        id: "electric-coil",
        label: "Bobina Eléctrica",
        price: 220,
        requiredLevel: 5,
        device: { kind: "coil", capacity: 10 },
      },
    ] as const
  ).map((d) =>
    playtestCatalogItem.parse({
      ...base,
      ...d,
      kind: "device",
      commercial: true,
      description:
        d.id === "dragon-breath"
          ? "Dispositivo corporal Earth-Current. Proyección: todos los demás Cerca, incluidos aliados; proyectil: un blanco visible. Mayor, 2 Vigor y 1 carga por uso. Recarga solo en Home."
          : "Dispositivo corporal. Control Menor; cada entrada ajena sin protector consume 1 carga y descarga 1D6 con reducción de armadura. Recarga solo Home.",
    }),
  ),
  playtestCatalogItem.parse({
    ...base,
    id: "electric-protector",
    label: "Protector eléctrico",
    kind: "accessory",
    commercial: true,
    price: 15,
    accessory: "electric-protector",
    description:
      "Accesorio independiente: evita la descarga y consumo de una Bobina compatible; no es inmunidad eléctrica universal.",
  }),
  playtestCatalogItem.parse({
    ...base,
    id: "exoskeleton",
    label: exoskeletonArmor.label,
    kind: "armor",
    armor: exoskeletonArmor,
    commercial: true,
    price: 250,
    requiredLevel: 4,
    description:
      "Pesada: +12 Resistencia, reducción 3, Durabilidad 24. +5 Fuerza/Destreza efectivas (+10 a capacidades asociadas). Reservas naturales sin cambios.",
  }),
  ...weapons
    .filter((w) => w.id !== "diskos-on")
    .map((w) =>
      playtestCatalogItem.parse({
        ...base,
        id: w.id,
        ...(w.id === "diskos-off" && { requiredLevel: 2 }),
        label: w.id === "diskos-off" ? "Diskos" : w.label,
        kind: "weapon",
        description:
          w.id === "diskos-off"
            ? "Un disco cortante montado en un mango, empuñado a dos manos. Apagado y encendido son modos de esta misma arma. Reserva de ensayo: 10 Energía; encender, apagar y extender/retraer cuestan una Menor, sin Vigor."
            : "Modelo de arma del banco de pruebas. Sus cifras no constituyen balance definitivo.",
        weapon: w,
        commercial: weaponPrices[w.id] !== undefined,
        price: weaponPrices[w.id] ?? null,
        weaponModes:
          w.id === "diskos-off"
            ? weapons.filter((model) => model.id.startsWith("diskos-"))
            : [],
        possessionTexts:
          w.id === "diskos-off"
            ? [
                "Un Diskos de servicio.",
                "Un Diskos de servicio. (Propiedad de la Watch)",
              ]
            : [],
        pending: [
          "Desgaste, reparación y capacidad estructural de Parada",
          ...(w.id.startsWith("diskos-")
            ? [
                "Configuración provisional aprobada: 10 Energía; sin recarga durante el encuentro",
              ]
            : []),
        ],
      }),
    ),
  ...armors.map((a) =>
    playtestCatalogItem.parse({
      ...base,
      id: a.id,
      label: a.label,
      kind: "armor",
      ...(a.id === "avanzada" && { requiredLevel: 1 }),
      description:
        "Modelo de armadura de ensayo existente; no equivale automáticamente a una nightsuit narrativa.",
      armor: a,
      commercial: true,
      price: armorPrices[a.id] ?? null,
      pending: ["Deterioro por tramos y reparación particular del modelo"],
    }),
  ),
  ...(["light", "heavy"] as const).map((size) =>
    playtestCatalogItem.parse({
      ...base,
      id: "shield-" + size,
      label: size === "light" ? "Escudo ligero" : "Escudo pesado",
      kind: "shield",
      description:
        "Modelo provisional aprobado de ensayo. Bloquear recompara el ataque con la Resistencia temporal del escudo; no agrega absorción.",
      shield: playtestShields.find((s) => s.category === size),
      commercial: true,
      price: size === "light" ? 25 : 45,
      pending: ["Sin regla adicional de desgaste ni reparación"],
    }),
  ),
  playtestCatalogItem.parse({
    ...base,
    id: "stamina-injection",
    commercial: true,
    price: 8,
    label: "Inyección de estamina",
    kind: "consumable",
    description: "Consumible experimental del banco de pruebas.",
    consumable: {
      kind: "stamina",
      action: "minor",
      effect: "Recupera Vigor hasta el máximo; no cura Salud ni lesiones.",
    },
  }),
  playtestCatalogItem.parse({
    ...base,
    id: "medical-injection",
    commercial: true,
    price: 10,
    label: "Inyección médica",
    kind: "consumable",
    description: "Consumible experimental del banco de pruebas.",
    consumable: {
      kind: "medical",
      action: "minor",
      effect:
        "Recupera 2d6+4 de Salud hasta el máximo; no elimina lesiones ni revive muertos. Puede asistir a un incapacitado vivo.",
    },
  }),
  ...Array.from(
    new Set(
      currentCreationCatalogData.archetypes
        .flatMap((a) =>
          a.possessionsText
            .split("\n")
            .filter((line) => line.startsWith("* "))
            .map((line) => line.slice(2)),
        )
        .filter(
          (text) =>
            !text.startsWith("Ahorros por ") &&
            !text.includes("Diskos de servicio"),
        ),
    ),
  ).map((text) =>
    playtestCatalogItem.parse({
      ...base,
      id: "possession-" + stateHash(text).slice(0, 16),
      label: text,
      kind: "possession",
      description:
        "Posesión narrativa de Arquetipo. Su descripción no concede estadísticas ni efectos de combate.",
      source: "CORE02 · Arquetipos y posesiones iniciales",
      status: "current",
      possessionTexts: [],
      pending: ["Sin modelo numérico de combate asociado"],
    }),
  ),
];
