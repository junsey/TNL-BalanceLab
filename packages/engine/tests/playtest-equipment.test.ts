import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import { playtestEquipmentCatalog as catalog } from "../../fixtures/src/playtest-equipment.ts";
import {
  equipPlaytestCharacter,
  recognizePlaytestPossessions,
  validatePlaytestEquipment,
  futurePurchaseContract,
} from "../src/playtest-equipment.ts";
import { playtestCombatCharacter } from "../src/playtest-combat-character.ts";
import { playtestProfile } from "../src/playtest-profile.ts";
import { weapons, armors } from "../../fixtures/src/index.ts";

const now = "2026-11-29T15:00:00.000Z";
test("Equipo: reconoce posesión existente una vez; conserva nightsuit narrativa, Fichas y catálogo", () => {
  const p = watchmanPlaytestFixture(),
    before = structuredClone(p),
    original = structuredClone(catalog);
  recognizePlaytestPossessions(p, catalog, now);
  assert.deepEqual(p, before);
  const c = p.characters[0]!,
    diskos = c.inventory.find((i) => i.catalogId === "diskos-off")!;
  assert.ok(diskos);
  assert.equal(
    c.inventory.find((i) => i.label.includes("nightsuit"))!.kind,
    "possession",
  );
  const fighter = playtestCombatCharacter(
    c,
    { weapons, armors, shields: [] },
    4,
  );
  assert.equal(fighter.weapon.model.id, diskos.catalogId);
  assert.equal(
    fighter.weapon.model.damage,
    catalog.find((i) => i.id === diskos.catalogId)!.weapon!.damage,
  );
  assert.equal(
    fighter.sheet!.mastery.manualTechnology,
    c.progression.skills.find(
      (s) => s.catalogId === "dominio_de_armas_tecnologicas_manuales",
    )!.training,
  );
  assert.deepEqual(catalog, original);
  assert.deepEqual(playtestProfile.parse(JSON.parse(JSON.stringify(p))), p);
});
test("Equipo: equipar/desequipar idempotente sin gastar, propiedad y objetos narrativos rechazados", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    before = structuredClone(c),
    request = {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      slot: "mainHand" as const,
      itemId: null,
    };
  const first = equipPlaytestCharacter(p, request, catalog, now);
  assert.deepEqual(equipPlaytestCharacter(p, request, catalog, now), first);
  assert.equal(c.equipment.mainHand, null);
  assert.equal(c.goldTokens, before.goldTokens);
  assert.deepEqual(c.progression, before.progression);
  assert.deepEqual(c.inventory, before.inventory);
  for (const itemId of [
    randomUUID(),
    c.inventory.find((i) => i.kind === "possession")!.id,
  ])
    assert.throws(() =>
      equipPlaytestCharacter(
        p,
        {
          ...request,
          operationId: randomUUID(),
          expectedRevision: c.revision,
          itemId,
        },
        catalog,
        now,
      ),
    );
  assert.throws(
    () =>
      equipPlaytestCharacter(
        p,
        { ...request, operationId: randomUUID(), characterId: randomUUID() },
        catalog,
        now,
      ),
    /no encontrado/,
  );
  p.activeEncounterId = randomUUID();
  assert.throws(
    () =>
      equipPlaytestCharacter(
        p,
        { ...request, operationId: randomUUID(), expectedRevision: c.revision },
        catalog,
        now,
      ),
    /encuentro activo/,
  );
});
test("Equipo: dos manos comparten instancia; incompatible, duplicados y ranuras incorrectas no mutan", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    id = randomUUID();
  c.inventory.push({
    id,
    catalogId: "espadon",
    label: "Espadón de fixture",
    kind: "weapon",
    source: "bench",
    quantity: 1,
    initialQuantity: 1,
    durability: null,
    durabilityMax: null,
    energy: null,
    energyMax: null,
  });
  const request = {
    operationId: randomUUID(),
    characterId: c.id,
    expectedRevision: c.revision,
    slot: "mainHand" as const,
    itemId: id,
  };
  equipPlaytestCharacter(p, request, catalog, now);
  assert.equal(c.equipment.mainHand, id);
  assert.equal(c.equipment.offHand, id);
  const before = structuredClone(c),
    diskos = c.inventory.find((i) => i.catalogId === "diskos-off")!;
  assert.throws(
    () =>
      equipPlaytestCharacter(
        p,
        {
          ...request,
          operationId: randomUUID(),
          expectedRevision: c.revision,
          slot: "offHand",
          itemId: diskos.id,
        },
        catalog,
        now,
      ),
    /dos manos/,
  );
  assert.deepEqual(c, before);
  assert.throws(
    () =>
      equipPlaytestCharacter(
        p,
        {
          ...request,
          operationId: randomUUID(),
          expectedRevision: c.revision,
          slot: "armor",
        },
        catalog,
        now,
      ),
    /armadura/,
  );
  equipPlaytestCharacter(
    p,
    {
      ...request,
      operationId: randomUUID(),
      expectedRevision: c.revision,
      itemId: null,
    },
    catalog,
    now,
  );
  assert.deepEqual(c.equipment, { mainHand: null, offHand: null, armor: null });
  c.equipment = { mainHand: diskos.id, offHand: diskos.id, armor: null };
  assert.throws(() => validatePlaytestEquipment(c, catalog), /ambas manos/);
});
test("Tienda: precios null, modelos únicos compartidos y futuro contrato sin habilitar compra", () => {
  assert.equal(new Set(catalog.map((i) => i.id)).size, catalog.length);
  assert.ok(
    catalog.every((i) => i.price === null && i.currency === "goldTokens"),
  );
  for (const w of weapons)
    assert.deepEqual(catalog.find((i) => i.id === w.id)!.weapon, w);
  for (const a of armors)
    assert.deepEqual(catalog.find((i) => i.id === a.id)!.armor, a);
  assert.ok(
    catalog
      .filter((i) => i.kind === "shield")
      .every((i) => i.availability === "pending" && i.shield === null),
  );
  const quote = {
    transactionId: randomUUID(),
    buyerProfileId: randomUUID(),
    characterId: randomUUID(),
    catalogId: "daga",
    quantity: 2,
    unitPrice: 10,
    total: 20,
    currency: "goldTokens",
    at: now,
    expectedRevision: 1,
  };
  assert.ok(futurePurchaseContract.safeParse(quote).success);
  assert.equal(
    futurePurchaseContract.safeParse({ ...quote, total: 0 }).success,
    false,
  );
});
