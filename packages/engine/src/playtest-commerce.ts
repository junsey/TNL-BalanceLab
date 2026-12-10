import { z } from "zod";
import {
  playtestInventoryItem,
  playtestOperation,
  retryPlaytestOperation,
  requirePlaytestRest,
  findOwnedCharacter,
  PlaytestConflict,
  type PlaytestProfile,
} from "./playtest-profile.ts";
import type { PlaytestCatalogItem } from "./playtest-equipment.ts";
import { stateHash } from "./state.ts";
const common = {
  operationId: z.uuid(),
  characterId: z.uuid(),
  expectedRevision: z.number().int().positive().safe(),
  quantity: z.number().int().min(1).max(1000),
  catalogVersion: z.string().min(1),
};
export const purchaseRequest = z.strictObject({
  ...common,
  catalogId: z.string().min(1),
});
export const saleRequest = z.strictObject({ ...common, itemId: z.uuid() });
export function isCommercialItem(item: PlaytestCatalogItem) {
  return (
    item.commercial &&
    item.price !== null &&
    item.availability !== "pending" &&
    item.kind !== "possession" &&
    !!item[item.kind]
  );
}
export function tradePlaytest(
  profile: PlaytestProfile,
  kind: "purchase" | "sale",
  raw: z.input<typeof purchaseRequest> | z.input<typeof saleRequest>,
  catalog: readonly PlaytestCatalogItem[],
  context: { now: string; newId: () => string },
) {
  const request =
      kind === "purchase" ? purchaseRequest.parse(raw) : saleRequest.parse(raw),
    requestHash = stateHash({ operationKind: kind, ...request });
  const prior = retryPlaytestOperation(
    profile,
    request.operationId,
    requestHash,
  );
  if (prior) return prior;
  requirePlaytestRest(profile);
  const c = findOwnedCharacter(profile, request.characterId);
  if (c.revision !== request.expectedRevision)
    throw new PlaytestConflict("El personaje cambió; recargá su ficha");
  const owned =
    "itemId" in request
      ? c.inventory.find((i) => i.id === request.itemId)
      : undefined;
  const definition = catalog.find(
    (d) =>
      d.id === ("catalogId" in request ? request.catalogId : owned?.catalogId),
  );
  if (!definition || !isCommercialItem(definition) || definition.price === null)
    throw new RangeError("Objeto sin venta comercial habilitada");
  if (definition.version !== request.catalogVersion)
    throw new PlaytestConflict("El catálogo cambió; recargá la tienda");
  if (
    kind === "purchase" &&
    definition.requiredLevel &&
    !c.completedLevels.includes(definition.requiredLevel)
  )
    throw new RangeError(
      `Completá el nivel ${definition.requiredLevel} del Coliseo para comprar este objeto`,
    );
  const unitPrice =
      kind === "purchase" ? definition.price : Math.floor(definition.price / 2),
    total = unitPrice * request.quantity;
  if (!Number.isSafeInteger(total)) throw new RangeError("Total inválido");
  const before = c.goldTokens,
    itemIds: string[] = [];
  if (kind === "purchase") {
    if (before < total)
      throw new RangeError(`Fichas insuficientes: faltan ${total - before}`);
    const model = definition.weapon ?? definition.armor ?? definition.shield;
    const quantity = definition.kind === "consumable" ? request.quantity : 1;
    const items = Array.from(
      { length: definition.kind === "consumable" ? 1 : request.quantity },
      () =>
        playtestInventoryItem.parse({
          id: context.newId(),
          catalogId: definition.id,
          label: definition.label,
          kind: definition.kind,
          quantity,
          initialQuantity: quantity,
          source: "purchase",
          durability: model?.durability ?? null,
          durabilityMax: model?.durability ?? null,
          energy:
            definition.device?.capacity ??
            (definition.id === "diskos-off" ? 10 : null),
          energyMax:
            definition.device?.capacity ??
            (definition.id === "diskos-off" ? 10 : null),
        }),
    );
    if (
      new Set(items.map((i) => i.id)).size !== items.length ||
      items.some((i) => c.inventory.some((old) => old.id === i.id))
    )
      throw new RangeError("Identidad de inventario duplicada");
    c.inventory.push(...items);
    itemIds.push(...items.map((i) => i.id));
    c.goldTokens -= total;
  } else {
    if (
      !owned ||
      owned.kind !== definition.kind ||
      owned.quantity < request.quantity
    )
      throw new RangeError("Cantidad no poseída");
    if (Object.values(c.equipment).includes(owned.id))
      throw new RangeError("Desequipá el objeto antes de vender");
    if (!Number.isSafeInteger(before + total))
      throw new RangeError("Saldo fuera de rango");
    itemIds.push(owned.id);
    if (owned.quantity === request.quantity)
      c.inventory = c.inventory.filter((i) => i.id !== owned.id);
    else {
      owned.quantity -= request.quantity;
      owned.initialQuantity = owned.quantity;
    }
    c.goldTokens += total;
  }
  c.revision++;
  c.updatedAt = context.now;
  profile.revision++;
  const operation = playtestOperation.parse({
    id: request.operationId,
    characterId: c.id,
    kind,
    requestHash,
    seed: "commerce-v1",
    result: {
      version: "playtest-commerce-v1",
      catalogVersion: definition.version,
      catalogId: definition.id,
      label: definition.label,
      itemIds,
      quantity: request.quantity,
      unitPrice,
      total,
      before,
      after: c.goldTokens,
      characterRevision: c.revision,
    },
    createdAt: context.now,
  });
  profile.operations.push(operation);
  return operation;
}
