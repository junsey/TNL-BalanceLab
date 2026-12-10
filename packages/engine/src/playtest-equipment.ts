import { z } from "zod";
import { weapon, armor, shield } from "../../schemas/src/index.ts";
import { bodyDevice } from "./attack.ts";
import {
  findOwnedCharacter,
  requirePlaytestRest,
  retryPlaytestOperation,
  PlaytestConflict,
  playtestOperation,
  type PlaytestProfile,
  type OwnedPlaytestCharacter,
} from "./playtest-profile.ts";
import { stateHash } from "./state.ts";

export const playtestCatalogItem = z.strictObject({
  requiredLevel: z.number().int().min(1).max(5).optional(),
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum([
    "weapon",
    "armor",
    "shield",
    "consumable",
    "possession",
    "device",
    "accessory",
  ]),
  device: bodyDevice.optional(),
  accessory: z.literal("electric-protector").optional(),
  description: z.string().min(1),
  version: z.string().min(1),
  source: z.string().min(1),
  status: z.enum(["test", "pending", "current", "historical"]),
  commercial: z.boolean().default(false),
  price: z.number().int().nonnegative().safe().nullable(),
  currency: z.literal("goldTokens"),
  availability: z.enum(["reference", "pending"]),
  weapon: weapon.nullable(),
  weaponModes: z.array(weapon).default([]),
  armor: armor.nullable(),
  shield: shield.nullable(),
  consumable: z
    .strictObject({
      kind: z.enum(["medical", "stamina"]),
      action: z.literal("minor"),
      effect: z.string().min(1),
    })
    .nullable(),
  possessionTexts: z.array(z.string()),
  pending: z.array(z.string()),
});
export type PlaytestCatalogItem = z.infer<typeof playtestCatalogItem>;
export const futurePurchaseContract = z
  .strictObject({
    transactionId: z.uuid(),
    buyerProfileId: z.uuid(),
    characterId: z.uuid(),
    catalogId: z.string().min(1),
    quantity: z.number().int().positive().safe(),
    unitPrice: z.number().int().nonnegative().safe(),
    total: z.number().int().nonnegative().safe(),
    currency: z.literal("goldTokens"),
    at: z.iso.datetime(),
    expectedRevision: z.number().int().positive().safe(),
  })
  .refine(
    (q) =>
      Number.isSafeInteger(q.quantity * q.unitPrice) &&
      q.total === q.quantity * q.unitPrice,
    "Total inconsistente",
  );
export const equipPlaytestRequest = z.strictObject({
  operationId: z.uuid(),
  characterId: z.uuid(),
  expectedRevision: z.number().int().positive().safe(),
  slot: z.enum(["mainHand", "offHand", "armor", "device", "accessory"]),
  itemId: z.uuid().nullable(),
});

/** Catalog classification only: same owned instance, never a grant, loan, auto-equip or quantity change. */
export function recognizePlaytestPossessions(
  profile: PlaytestProfile,
  catalog: readonly PlaytestCatalogItem[],
  now: string,
) {
  if (profile.activeEncounterId) return;
  let changed = false;
  for (const c of profile.characters) {
    let updated = false;
    for (const i of c.inventory) {
      // Old mode IDs describe the same physical weapon. Preserve each owned
      // instance and all snapshots; normalize only future catalogue lookup.
      if (i.kind === "weapon" && i.catalogId === "diskos-on") {
        i.catalogId = "diskos-off";
        if (i.label === "Diskos encendido") i.label = "Diskos";
        updated = true;
      }
      if (
        i.kind === "weapon" &&
        i.catalogId === "diskos-off" &&
        i.energyMax !== 10
      ) {
        i.energyMax = 10;
        i.energy = Math.min(i.energy ?? 10, 10);
        updated = true;
      }
      if (
        i.kind !== "possession" ||
        i.catalogId !== null ||
        i.source !== "origin"
      )
        continue;
      const definition = catalog.find(
        (d) =>
          d.availability === "reference" && d.possessionTexts.includes(i.label),
      );
      if (!definition) continue;
      i.kind = definition.kind;
      i.catalogId = definition.id;
      const model = definition.weapon ?? definition.armor ?? definition.shield;
      i.durability = i.durabilityMax = model?.durability ?? null;
      if (definition.id === "diskos-off") i.energy = i.energyMax = 10;
      // Undefined energy capacity remains unknown, never infinity or a fabricated refill.
      updated = true;
    }
    // An already equipped Diskos occupies its free second hand; never displace
    // another owned item or rewrite an active encounter's historical loadout.
    for (const slot of ["mainHand", "offHand"] as const) {
      const item = c.inventory.find((i) => i.id === c.equipment[slot]);
      const other = slot === "mainHand" ? "offHand" : "mainHand";
      if (
        item?.catalogId === "diskos-off" &&
        !c.equipment[other] &&
        catalog.find((d) => d.id === item.catalogId)?.weapon?.twoHanded
      ) {
        c.equipment[other] = item.id;
        updated = true;
      }
    }
    if (updated) {
      c.revision++;
      c.updatedAt = now;
      changed = true;
    }
  }
  if (changed) profile.revision++;
}
export function validatePlaytestEquipment(
  c: OwnedPlaytestCharacter,
  catalog: readonly PlaytestCatalogItem[],
) {
  const lookup = (id: string | null) =>
    id ? c.inventory.find((i) => i.id === id) : undefined;
  const main = lookup(c.equipment.mainHand),
    off = lookup(c.equipment.offHand),
    body = lookup(c.equipment.armor);
  for (const slot of ["device", "accessory"] as const) {
    const equipped = c.equipment[slot];
    const owned = lookup(equipped ?? null);
    if (
      equipped &&
      (!owned ||
        owned.kind !== slot ||
        !catalog.some(
          (d) => d.id === owned.catalogId && d.kind === slot && d[slot],
        ))
    )
      throw new RangeError("Ranura corporal incompatible");
  }
  for (const [id, item] of [
    [c.equipment.mainHand, main],
    [c.equipment.offHand, off],
    [c.equipment.armor, body],
  ] as const)
    if (id && !item) throw new RangeError("Objeto no poseído");
  if (body && body.kind !== "armor")
    throw new RangeError("La ranura requiere armadura");
  for (const hand of [main, off])
    if (hand && !["weapon", "shield"].includes(hand.kind))
      throw new RangeError("La mano requiere arma o escudo");
  for (const item of [main, off, body])
    if (item) {
      const model = catalog.find(
        (d) =>
          d.id === item.catalogId &&
          d.kind === item.kind &&
          d.availability === "reference",
      );
      if (!model || !(model.weapon || model.armor || model.shield))
        throw new RangeError("Objeto sin modelo de equipo utilizable");
    }
  const twoHanded = (i: typeof main) =>
    i?.kind === "weapon" &&
    catalog.find((d) => d.id === i.catalogId)?.weapon?.twoHanded;
  if (twoHanded(main) || twoHanded(off)) {
    if (!main || main.id !== off?.id)
      throw new RangeError(
        "El arma de dos manos requiere ambas ranuras libres",
      );
  } else if (main && main.id === off?.id)
    throw new RangeError("Una instancia no puede ocupar ambas manos");
}
/** Shared, read-only candidate for drag targets and authoritative mutations. */
export function previewPlaytestEquipment(
  c: OwnedPlaytestCharacter,
  request: Pick<z.infer<typeof equipPlaytestRequest>, "slot" | "itemId">,
  catalog: readonly PlaytestCatalogItem[],
) {
  const candidate = structuredClone(c);
  if (request.itemId) {
    const item = c.inventory.find((i) => i.id === request.itemId);
    if (!item) throw new RangeError("Objeto no poseído");
    const model = catalog.find((d) => d.id === item.catalogId);
    if (request.slot !== "armor" && model?.weapon?.twoHanded) {
      const other = request.slot === "mainHand" ? "offHand" : "mainHand";
      const previousItem = c.inventory.find(
        (i) => i.id === candidate.equipment[request.slot],
      );
      const replacesPair =
        previousItem?.id === candidate.equipment[other] &&
        !!catalog.find((d) => d.id === previousItem?.catalogId)?.weapon
          ?.twoHanded;
      if (
        candidate.equipment[other] &&
        candidate.equipment[other] !== request.itemId &&
        !replacesPair
      )
        throw new RangeError("Liberá la otra mano antes de equipar esta arma");
      candidate.equipment[other] = request.itemId;
    }
    candidate.equipment[request.slot] = request.itemId;
  } else {
    const current = c.equipment[request.slot];
    candidate.equipment[request.slot] = null;
    if (request.slot !== "armor")
      for (const slot of ["mainHand", "offHand"] as const)
        if (candidate.equipment[slot] === current)
          candidate.equipment[slot] = null;
  }
  // Completing a free second hand also lets a legacy one-handed Diskos be
  // corrected by unequipping its conflicting shield through the normal action.
  for (const slot of ["mainHand", "offHand"] as const) {
    const item = c.inventory.find((i) => i.id === candidate.equipment[slot]);
    const other = slot === "mainHand" ? "offHand" : "mainHand";
    if (
      item &&
      !candidate.equipment[other] &&
      catalog.find((d) => d.id === item.catalogId)?.weapon?.twoHanded
    )
      candidate.equipment[other] = item.id;
  }
  validatePlaytestEquipment(candidate, catalog);
  return candidate.equipment;
}
export function equipPlaytestCharacter(
  profile: PlaytestProfile,
  raw: z.input<typeof equipPlaytestRequest>,
  catalog: readonly PlaytestCatalogItem[],
  now: string,
) {
  const request = equipPlaytestRequest.parse(raw),
    hash = stateHash({ operationKind: "equip", ...request });
  const previous = retryPlaytestOperation(profile, request.operationId, hash);
  if (previous) return previous;
  requirePlaytestRest(profile);
  const c = findOwnedCharacter(profile, request.characterId);
  if (c.revision !== request.expectedRevision)
    throw new PlaytestConflict("El personaje cambió; recargá su ficha");
  const before = structuredClone(c.equipment);
  c.equipment = previewPlaytestEquipment(c, request, catalog);
  c.revision++;
  c.updatedAt = now;
  profile.revision++;
  const op = playtestOperation.parse({
    id: request.operationId,
    characterId: c.id,
    kind: "equipment",
    requestHash: hash,
    seed: "no-rng",
    createdAt: now,
    result: { before, after: c.equipment, characterRevision: c.revision },
  });
  profile.operations.push(op);
  return op;
}
