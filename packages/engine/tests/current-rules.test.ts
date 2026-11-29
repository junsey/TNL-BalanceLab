import assert from "node:assert/strict";
import test from "node:test";
import {
  currentCreationSheet,
  currentHumanSheet,
  currentAttributeKeys,
  creatureAttribute,
  creatureActionTraining,
} from "../../schemas/src/current-rules.ts";
import { demoCharacterDocument } from "../../fixtures/src/combat-documents.ts";
import {
  attributeBonus,
  skillCapacity,
  capacityThresholds,
  deriveHumanReserves,
  classifyCurrent,
  resolveCurrentSkill,
  resolveCurrentAttribute,
  currentAttributeGeneration,
  evaluateCurrentAttribute,
  generateCurrentAttribute,
  validateCurrentManualAttribute,
  migrateAttributeCategory,
  migrateCurrentHuman,
  inspectCurrentMigration,
  preserveResourceDeficits,
  exportCurrentCharacter,
  importCurrentCharacter,
  seedRng,
  stateHash,
  type CurrentCategory,
  currentSimulationVersions,
  simulationVersions,
  sameReportVersions,
} from "../src/index.ts";
import { tacticalDemo } from "../../fixtures/src/tactical-demo.ts";

const attributes = (value: number) =>
  Object.fromEntries(currentAttributeKeys.map((key) => [key, value]));

test("CORE vigente: bruto14, bonus30, Capacidad55 y162 sin tope; reservas humanas", () => {
  assert.equal(attributeBonus(14), 30);
  assert.equal(skillCapacity(14, 25), 55);
  assert.equal(skillCapacity(30, 100), 162);
  assert.deepEqual(capacityThresholds(162), {
    normal: 162,
    half: 81,
    quarter: 40,
  });
  assert.deepEqual(capacityThresholds(55), {
    normal: 55,
    half: 27,
    quarter: 13,
  });
  assert.deepEqual(deriveHumanReserves(attributes(14)), {
    healthMax: 40,
    mentalHealthMax: 40,
    vigorMax: 7,
  });
  assert.equal(deriveHumanReserves(attributes(30)).vigorMax, 10);
  assert.throws(() => skillCapacity(31, 0));
  assert.throws(() => skillCapacity(30, 101));
  assert.throws(() => skillCapacity(25, 0, "creation"));
  assert.throws(() => skillCapacity(24, 51, "creation"));
  assert.equal(skillCapacity(24, 50, "creation"), 100);
  assert.equal(skillCapacity(70, 50, "creature"), 192);
  assert.equal(creatureAttribute.parse(70), 70);
  assert.throws(() => creatureActionTraining.parse(51));
  for (const value of [NaN, Infinity, -1, 1.5, Number.MAX_SAFE_INTEGER])
    assert.throws(() => attributeBonus(value));
});

test("CORE vigente: 01/100 naturales predominan y grados usan Capacidad completa", () => {
  assert.equal(classifyCurrent(1, 2, 10001), "critical");
  assert.equal(classifyCurrent(100, 162), "fumble");
  assert.equal(classifyCurrent(40, 162), "quarter");
  assert.equal(classifyCurrent(41, 162), "half");
  assert.equal(classifyCurrent(81, 162), "half");
  assert.equal(classifyCurrent(82, 162), "normal");
  assert.equal(classifyCurrent(30, 55, 56), "miss");
  assert.equal(classifyCurrent(10, 55, 20), "half");
  for (const roll of [0, 101, 2.5])
    assert.throws(() => classifyCurrent(roll, 55));
  assert.throws(() => classifyCurrent(20, 55, 19));
  const base = { attribute: 14, training: 0, trained: false, natural: 20 };
  assert.equal(resolveCurrentSkill(base).capacity, 30);
  assert.throws(() => resolveCurrentSkill({ ...base, trained: true }));
  assert.throws(() =>
    resolveCurrentSkill({ ...base, training: 10, seerOnly: true }),
  );
  assert.equal(
    resolveCurrentSkill({ ...base, training: 10, seerOnly: true, isSeer: true })
      .capacity,
    40,
  );
  assert.throws(() => resolveCurrentAttribute(14, 20, true));
  assert.equal(resolveCurrentAttribute(14, 20, false).capacity, 30);
});

test("CORE vigente: cinco categorías, extremos exactos, trazas reproducibles y entrada manual", () => {
  const expected = {
    very_favored: [10, 24],
    favored: [6, 24],
    normal: [3, 24],
    harmed: [3, 18],
    very_harmed: [2, 16],
  };
  for (const category of Object.keys(
    currentAttributeGeneration,
  ) as CurrentCategory[]) {
    const spec = currentAttributeGeneration[category];
    assert.equal(
      evaluateCurrentAttribute(category, Array(spec.count).fill(1)).value,
      expected[category][0],
    );
    assert.equal(
      evaluateCurrentAttribute(category, Array(spec.count).fill(spec.sides))
        .value,
      expected[category][1],
    );
    for (let index = 0; index < 200; index++) {
      const rng = seedRng(`current-attributes-${category}-${index}`),
        before = stateHash(rng);
      const roll = generateCurrentAttribute(category, rng);
      assert.deepEqual(generateCurrentAttribute(category, rng), roll);
      assert.equal(stateHash(rng), before);
      assert.equal(roll.drawsAfter - roll.drawsBefore, spec.count);
      assert.equal(
        roll.value,
        roll.faces.reduce((sum, face) => sum + face, spec.modifier),
      );
      assert.ok(roll.value >= spec.min && roll.value <= spec.max);
    }
    assert.throws(() => evaluateCurrentAttribute(category, [0]));
    assert.equal(
      validateCurrentManualAttribute(category, spec.min + 1),
      spec.min + 1,
    );
    assert.throws(() => validateCurrentManualAttribute(category, spec.max + 1));
  }
  assert.equal(migrateAttributeCategory("slightly_favored"), "normal");
  assert.equal(migrateAttributeCategory("slightly_harmed"), "harmed");
  assert.throws(() => migrateAttributeCategory("inventada"));
});

test("CORE vigente: migración explícita conserva original, déficits, entrenamiento, equipo e idempotencia", () => {
  const old = structuredClone(demoCharacterDocument);
  old.attributes.strength = 25;
  old.attributes.will = 26;
  const originalHash = stateHash(old);
  const resources = {
    health: 30,
    healthMax: 37,
    mentalHealth: 34,
    mentalHealthMax: 38,
    vigor: 4,
    vigorMax: 6,
  };
  const migrated = migrateCurrentHuman(old, resources);
  assert.equal(migrated.status, "migrated");
  assert.deepEqual(migrated.original, { document: old, resources });
  assert.equal(stateHash(old), originalHash);
  const card = migrated.document!;
  assert.equal(card.attributes.strength, 12); // 11.5 rounds upward.
  assert.equal(card.attributes.will, 12);
  assert.deepEqual(card.training, old.training);
  assert.deepEqual(card.mastery, old.mastery);
  assert.equal(card.weaponId, old.weaponId);
  assert.equal(card.armorId, old.armorId);
  assert.equal(card.shieldId, old.shieldId);
  assert.equal(card.catalogVersion, old.catalogVersion);
  assert.equal(card.naturalResistance, old.naturalResistance);
  assert.equal(migrated.resources!.healthMax - migrated.resources!.health, 7);
  assert.equal(
    migrated.resources!.mentalHealthMax - migrated.resources!.mentalHealth,
    4,
  );
  assert.equal(migrated.resources!.vigorMax - migrated.resources!.vigor, 2);
  assert.deepEqual(
    migrateCurrentHuman(JSON.parse(JSON.stringify(migrated))),
    migrated,
  );
  assert.equal(migrateCurrentHuman(card).status, "current");
  const corrupt = structuredClone(migrated);
  corrupt.document!.attributes.strength++;
  assert.throws(() => inspectCurrentMigration(corrupt));
  const payload = { ...corrupt };
  delete (payload as Partial<typeof payload>).resultHash;
  corrupt.resultHash = stateHash(payload);
  assert.throws(() => inspectCurrentMigration(corrupt));
});

test("CORE vigente: metadatos nuevos no se agregan con informes históricos", () => {
  const current = currentSimulationVersions("core-fixtures-v3");
  const old = simulationVersions(tacticalDemo("version-compatibility"));
  assert.equal(current.engineVersion, "0.15.0-current-core");
  assert.equal(current.naturalOnePolicy, "CORE:alwaysCritical");
  assert.equal(sameReportVersions(current, old), false);
  assert.equal(
    sameReportVersions(current, currentSimulationVersions("other-catalog")),
    false,
  );
});

test("CORE vigente: escala desconocida o inválida se preserva para revisión, jamás se infiere ni recorta", () => {
  for (const document of [
    { ...demoCharacterDocument, rulesVersion: "unknown" },
    {
      ...demoCharacterDocument,
      attributes: { ...demoCharacterDocument.attributes, strength: 101 },
    },
    { schemaVersion: 1, attributes: attributes(14) },
  ]) {
    const result = migrateCurrentHuman(document);
    assert.equal(result.status, "review");
    assert.equal(result.document, null);
    assert.deepEqual(result.original.document, document);
    assert.deepEqual(migrateCurrentHuman(result), result);
  }
  const withoutResistance = structuredClone(demoCharacterDocument);
  delete withoutResistance.naturalResistance;
  assert.equal(
    migrateCurrentHuman(withoutResistance).document!.naturalResistance,
    null,
  );
  const overDeficit = {
    health: -10,
    healthMax: 37,
    mentalHealth: 1,
    mentalHealthMax: 38,
    vigor: 0,
    vigorMax: 200,
  };
  assert.equal(
    migrateCurrentHuman(demoCharacterDocument, overDeficit).status,
    "review",
  );
  assert.throws(() =>
    preserveResourceDeficits(overDeficit, {
      healthMax: 38,
      mentalHealthMax: 38,
      vigorMax: 6,
    }),
  );
});

test("CORE vigente: JSON nativo integra revisión, distingue creación y rechaza corrupción", () => {
  const migration = migrateCurrentHuman(demoCharacterDocument);
  const card = migration.document!;
  const text = exportCurrentCharacter(card, null, migration);
  const restored = importCurrentCharacter(text);
  assert.equal(
    exportCurrentCharacter(
      restored.document,
      restored.resources,
      restored.migration,
    ),
    text,
  );
  const body = JSON.parse(text);
  body.document.attributes.strength++;
  assert.throws(() => importCurrentCharacter(JSON.stringify(body)));
  const max = {
    ...card,
    attributes: attributes(30),
    training: { athletics: 100 },
  };
  assert.ok(currentHumanSheet.safeParse(max).success);
  assert.ok(!currentCreationSheet.safeParse(max).success);
  assert.ok(
    currentCreationSheet.safeParse({
      ...card,
      attributes: attributes(24),
      training: { athletics: 50 },
    }).success,
  );
  assert.ok(
    !currentHumanSheet.safeParse({
      ...card,
      naturalResistance: 4,
      resistanceSource: null,
    }).success,
  );
  assert.ok(
    !currentHumanSheet.safeParse({ ...card, attributes: attributes(31) })
      .success,
  );
  const maxima = deriveHumanReserves(card.attributes);
  const resources = {
    ...maxima,
    health: maxima.healthMax,
    mentalHealth: maxima.mentalHealthMax,
    vigor: maxima.vigorMax,
  };
  assert.equal(
    importCurrentCharacter(exportCurrentCharacter(card, resources)).resources!
      .health,
    maxima.healthMax,
  );
  const corruptReserves = { ...resources, healthMax: maxima.healthMax + 1 };
  assert.throws(() => exportCurrentCharacter(card, corruptReserves));
  assert.equal(migrateCurrentHuman(card, corruptReserves).status, "review");
});
