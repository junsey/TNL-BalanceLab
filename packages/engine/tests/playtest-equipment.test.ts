import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import { playtestEquipmentCatalog as catalog } from "../../fixtures/src/playtest-equipment.ts";
import {
  equipPlaytestCharacter,
  recognizePlaytestPossessions,
  validatePlaytestEquipment,
  previewPlaytestEquipment,
  futurePurchaseContract,
} from "../src/playtest-equipment.ts";
import { playtestCombatCharacter } from "../src/playtest-combat-character.ts";
import { playtestProfile } from "../src/playtest-profile.ts";
import { weapons, armors } from "../../fixtures/src/index.ts";
import { attackWeapon, operateWeapon } from "../src/attack.ts";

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
  assert.equal(attackWeapon(fighter)!.id, diskos.catalogId);
  assert.equal(
    attackWeapon(fighter)!.damage,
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
  const dagger = {
    ...c.inventory.find((i) => i.catalogId === "diskos-off")!,
    id: randomUUID(),
    catalogId: "daga",
    label: "Daga de fixture",
    energy: null,
    energyMax: null,
  };
  c.inventory.push(dagger);
  const before = structuredClone(c);
  assert.throws(
    () =>
      equipPlaytestCharacter(
        p,
        {
          ...request,
          operationId: randomUUID(),
          expectedRevision: c.revision,
          slot: "offHand",
          itemId: dagger.id,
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
  c.equipment = { mainHand: dagger.id, offHand: dagger.id, armor: null };
  assert.throws(() => validatePlaytestEquipment(c, catalog), /instancia/);
});
test("Diskos: dos manos en ambos modos, vista previa pura y perfiles previos sin perder equipo", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    diskos = c.inventory.find((i) => i.catalogId === "diskos-off")!;
  assert.ok(
    catalog
      .find((d) => d.id === "diskos-off")!
      .weaponModes.every((w) => w.twoHanded),
  );
  assert.equal(c.equipment.mainHand, diskos.id);
  assert.equal(c.equipment.offHand, diskos.id);
  const before = structuredClone(c);
  const next = previewPlaytestEquipment(
    c,
    { slot: "offHand", itemId: null },
    catalog,
  );
  assert.deepEqual(next, { mainHand: null, offHand: null, armor: null });
  assert.deepEqual(c, before);
  c.equipment.offHand = null;
  recognizePlaytestPossessions(p, catalog, now);
  assert.equal(c.equipment.offHand, diskos.id);
  const normalized = structuredClone(p);
  recognizePlaytestPossessions(p, catalog, now);
  assert.deepEqual(p, normalized);
  const shield = {
    ...diskos,
    id: randomUUID(),
    catalogId: "shield-light",
    label: "Escudo ligero",
    kind: "shield" as const,
    energy: null,
    energyMax: null,
  };
  c.inventory.push(shield);
  c.equipment.offHand = shield.id;
  const legacy = structuredClone(c.equipment);
  recognizePlaytestPossessions(p, catalog, now);
  assert.deepEqual(c.equipment, legacy);
  const fixed = previewPlaytestEquipment(
    c,
    { slot: "offHand", itemId: null },
    catalog,
  );
  assert.deepEqual(fixed, {
    mainHand: diskos.id,
    offHand: diskos.id,
    armor: null,
  });
  assert.deepEqual(c.equipment, legacy);
});
test("Tienda: precios comerciales explícitos, modelos únicos y contrato de importes", () => {
  assert.equal(new Set(catalog.map((i) => i.id)).size, catalog.length);
  assert.ok(
    catalog.every(
      (i) =>
        i.currency === "goldTokens" &&
        (i.commercial ? i.price !== null : i.price === null),
    ),
  );
  for (const w of weapons.filter((w) => w.id !== "diskos-on"))
    assert.deepEqual(catalog.find((i) => i.id === w.id)!.weapon, w);
  assert.equal(catalog.filter((i) => i.label === "Diskos").length, 1);
  assert.equal(
    catalog.find((i) => i.id === "diskos-on"),
    undefined,
  );
  assert.deepEqual(
    catalog.find((i) => i.id === "diskos-off")!.weaponModes.map((w) => w.id),
    ["diskos-off", "diskos-on"],
  );
  for (const a of armors)
    assert.deepEqual(catalog.find((i) => i.id === a.id)!.armor, a);
  assert.ok(
    catalog
      .filter((i) => i.kind === "shield")
      .every(
        (i) =>
          i.commercial && i.shield !== null && i.shield.absorption === null,
      ),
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

test("Diskos: una instancia, diez Energía y controles de la misma arma; normalización histórica idempotente", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    diskos = c.inventory.find((i) => i.catalogId === "diskos-off")!;
  assert.equal(diskos.energyMax, 10);
  assert.equal(diskos.energy, 10);
  const f = playtestCombatCharacter(c, { weapons, armors, shields: [] }, 4);
  assert.equal(attackWeapon(f)!.id, "diskos-off");
  const on = operateWeapon(f, "powerOn").fighter;
  assert.equal(attackWeapon(on)!.id, "diskos-on");
  assert.equal(on.energy!.remaining, 10);
  const extended = operateWeapon(on, "extend").fighter;
  assert.equal(attackWeapon(extended)!.reach, "long");
  const off = operateWeapon(extended, "powerOff").fighter;
  assert.equal(attackWeapon(off)!.id, "diskos-off");
  diskos.catalogId = "diskos-on";
  diskos.label = "Diskos encendido";
  diskos.energyMax = 20;
  diskos.energy = 4;
  const id = diskos.id,
    quantity = diskos.quantity;
  recognizePlaytestPossessions(p, catalog, now);
  assert.equal(diskos.catalogId, "diskos-off");
  assert.equal(diskos.label, "Diskos");
  assert.equal(diskos.id, id);
  assert.equal(diskos.quantity, quantity);
  assert.equal(diskos.energy, 4);
  assert.equal(diskos.energyMax, 10);
  const saved = structuredClone(p);
  recognizePlaytestPossessions(p, catalog, now);
  assert.deepEqual(p, saved);
});
