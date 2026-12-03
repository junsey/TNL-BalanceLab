import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import {
  playtestEquipmentCatalog as catalog,
  playtestShields,
} from "../../fixtures/src/playtest-equipment.ts";
import { isCommercialItem, tradePlaytest } from "../src/playtest-commerce.ts";
import { equipPlaytestCharacter } from "../src/playtest-equipment.ts";
import { playtestEncounterProvider } from "../../fixtures/src/playtest-encounters.ts";
import { playtestProfile } from "../src/playtest-profile.ts";
const now = "2026-12-02T12:00:00.000Z",
  context = { now, newId: randomUUID };
function fixture() {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!;
  c.goldTokens = 115;
  c.equipment = { mainHand: null, offHand: null, armor: null };
  c.progression.skills = [];
  return { p, c };
}
test("Comercio: tabla aprobada, compra exacta115 sin Dominio/autoequipar, escudo y combate", () => {
  const { p, c } = fixture();
  for (const [id, price] of Object.entries({
    daga: 15,
    "espada-corta": 30,
    lanza: 35,
    hacha: 45,
    espadon: 70,
    "diskos-off": 100,
    ligera: 35,
    media: 60,
    avanzada: 100,
    "shield-light": 25,
    "shield-heavy": 45,
    "medical-injection": 10,
    "stamina-injection": 8,
  }))
    assert.equal(catalog.find((d) => d.id === id)?.price, price);
  assert.equal(
    isCommercialItem(catalog.find((d) => d.id === "espada-ancha")!),
    false,
  );
  for (const id of ["espada-corta", "media", "shield-light"]) {
    const definition = catalog.find((d) => d.id === id)!;
    const req = {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      catalogId: id,
      catalogVersion: definition.version,
      quantity: 1,
    };
    const before = c.goldTokens,
      result = tradePlaytest(p, "purchase", req, catalog, context);
    assert.deepEqual(
      tradePlaytest(p, "purchase", req, catalog, context),
      result,
    );
    assert.equal(c.goldTokens, before - definition.price!);
  }
  assert.equal(c.goldTokens, 0);
  assert.deepEqual(c.equipment, { mainHand: null, offHand: null, armor: null });
  assert.equal(c.progression.skills.length, 0);
  for (const [slot, id] of [
    ["mainHand", "espada-corta"],
    ["offHand", "shield-light"],
    ["armor", "media"],
  ] as const)
    equipPlaytestCharacter(
      p,
      {
        operationId: randomUUID(),
        characterId: c.id,
        expectedRevision: c.revision,
        slot,
        itemId: c.inventory.find((i) => i.catalogId === id)!.id,
      },
      catalog,
      now,
    );
  const setup = playtestEncounterProvider.createSetup(
    c,
    "random",
    null,
    "commerce-battle",
  );
  assert.equal(setup.participants[0]!.fighter.shield?.model.resistanceBonus, 3);
  assert.equal(playtestShields[1]!.durability, 12);
  assert.deepEqual(playtestProfile.parse(JSON.parse(JSON.stringify(p))), p);
});
test("Comercio: rechazos no mutan, venta por unidad15→7, equipado bloqueado, parcial y reintento", () => {
  const { p, c } = fixture(),
    d = catalog.find((d) => d.id === "daga")!;
  const req = {
    operationId: randomUUID(),
    characterId: c.id,
    expectedRevision: c.revision,
    catalogId: d.id,
    catalogVersion: d.version,
    quantity: 1,
  };
  for (const bad of [
    { ...req, quantity: 0 },
    { ...req, quantity: -1 },
    { ...req, quantity: 1.5 },
    { ...req, quantity: 1000 },
    { ...req, unitPrice: 0 },
    { ...req, catalogId: catalog.find((d) => d.kind === "possession")!.id },
    { ...req, catalogVersion: "stale" },
  ]) {
    const before = structuredClone(p);
    assert.throws(() => tradePlaytest(p, "purchase", bad, catalog, context));
    assert.deepEqual(p, before);
  }
  tradePlaytest(p, "purchase", { ...req, quantity: 2 }, catalog, context);
  const items = c.inventory.filter((i) => i.source === "purchase");
  assert.equal(new Set(items.map((i) => i.id)).size, 2);
  assert.equal(c.goldTokens, 85);
  const item = items[0]!,
    sale = {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      itemId: item.id,
      catalogVersion: d.version,
      quantity: 1,
    };
  c.equipment.mainHand = item.id;
  assert.throws(
    () => tradePlaytest(p, "sale", sale, catalog, context),
    /Desequip/,
  );
  c.equipment.mainHand = null;
  const result = tradePlaytest(p, "sale", sale, catalog, context);
  assert.equal(c.goldTokens, 92);
  assert.deepEqual(tradePlaytest(p, "sale", sale, catalog, context), result);
  assert.equal(c.goldTokens, 92);
  const med = catalog.find((d) => d.id === "medical-injection")!;
  tradePlaytest(
    p,
    "purchase",
    {
      ...req,
      operationId: randomUUID(),
      expectedRevision: c.revision,
      catalogId: med.id,
      quantity: 3,
    },
    catalog,
    context,
  );
  const stack = c.inventory.find((i) => i.catalogId === med.id)!;
  tradePlaytest(
    p,
    "sale",
    {
      ...sale,
      operationId: randomUUID(),
      expectedRevision: c.revision,
      itemId: stack.id,
      quantity: 2,
    },
    catalog,
    context,
  );
  assert.equal(stack.quantity, 1);
  assert.equal(stack.initialQuantity, 1);
});
test("Comercio: Diskos único con10Energía, propiedad, revisiones y combate activo", () => {
  const { p, c } = fixture(),
    d = catalog.find((d) => d.id === "diskos-off")!,
    req = {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      catalogId: d.id,
      catalogVersion: d.version,
      quantity: 1,
    };
  tradePlaytest(p, "purchase", req, catalog, context);
  const item = c.inventory.find((i) => i.source === "purchase")!;
  assert.equal(item.energy, 10);
  assert.equal(item.energyMax, 10);
  assert.equal(c.goldTokens, 15);
  const snapshot = structuredClone(p);
  assert.throws(
    () =>
      tradePlaytest(
        p,
        "purchase",
        { ...req, operationId: randomUUID() },
        catalog,
        context,
      ),
    /cambió/,
  );
  assert.throws(() =>
    tradePlaytest(
      p,
      "purchase",
      { ...req, operationId: randomUUID(), characterId: randomUUID() },
      catalog,
      context,
    ),
  );
  assert.deepEqual(p, snapshot);
  p.activeEncounterId = randomUUID();
  assert.throws(() =>
    tradePlaytest(
      p,
      "purchase",
      { ...req, operationId: randomUUID(), expectedRevision: c.revision },
      catalog,
      context,
    ),
  );
});
