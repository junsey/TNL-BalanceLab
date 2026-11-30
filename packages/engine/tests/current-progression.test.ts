import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  improveCurrentCharacter,
  currentImprovementTarget,
  currentImprovementSelectionView,
  currentImprovementResultView,
  type ProgressionCharacter,
  type ImprovementSelection,
} from "../src/current-progression.ts";
import { seedRng, rollDie } from "../src/rng.ts";
import {
  emptyPlaytestProfile,
  confirmPlaytestCreation,
  improvePlaytestCharacter,
  selectPlaytestCharacter,
  selectPlaytestCharacterOperation,
  playtestProfile,
} from "../src/playtest-profile.ts";
import { generateCurrentCharacter } from "../src/current-creation.ts";

test("Level Up: vista previa valida saldo, rango efectivo, pequeños bloqueados y medianos útiles en25–29", () => {
  const c = character();
  c.skills[0]!.training = 98;
  const p = currentImprovementSelectionView(c, "skill", "general", {
    small: 2,
    medium: 0,
    large: 0,
  });
  assert.ok(p.canConfirm);
  assert.equal(p.rawMaximum, 8);
  assert.equal(p.effectiveMinimum, 2);
  assert.equal(p.effectiveMaximum, 2);
  assert.ok(p.overflowPossible);
  const attr = currentImprovementSelectionView(c, "attribute", "strength", {
    small: 0,
    medium: 2,
    large: 1,
  });
  assert.ok(attr.canConfirm);
  assert.equal(attr.canAdd.small, false);
  assert.ok(attr.mayCross25);
  assert.equal(attr.target.threshold, 5);
  c.attributes.strength = 29;
  const last = currentImprovementSelectionView(c, "attribute", "strength", {
    small: 0,
    medium: 1,
    large: 0,
  });
  assert.ok(last.canConfirm);
  assert.equal(last.target.threshold, 8);
  assert.equal(last.canAdd.medium, false);
  assert.equal(last.canAdd.large, false);
  c.attributes.strength = 30;
  assert.ok(currentImprovementTarget(c, "attribute", "strength").reason);
  assert.equal(
    currentImprovementSelectionView(c, "skill", "general", {
      small: 11,
      medium: 0,
      large: 0,
    }).canConfirm,
    false,
  );
  c.skills[0]!.training = 0;
  c.skills[0]!.trained = true;
  assert.match(
    currentImprovementTarget(c, "skill", "general").reason,
    /Aprendizaje pendiente/,
  );
});
test("Level Up: resultado reconstruye antes/después, excedente y cambios de reservas sin otra tirada", () => {
  const c = character();
  c.skills[0]!.training = 98;
  const r = currentImprovementResultView(
    improveCurrentCharacter(
      c,
      {
        kind: "skill",
        targetId: "general",
        crystals: { small: 2, medium: 0, large: 0 },
      },
      exactSeed([4, 4], [1, 4]),
    ),
  );
  assert.equal(r.total, 5);
  assert.equal(r.applied, 2);
  assert.equal(r.excess, 3);
  assert.equal(r.targetBefore.capacity, 148);
  assert.equal(r.targetAfter.capacity, 150);
  assert.deepEqual(r.reservesChanged, []);
  const a = currentImprovementResultView(
    improveCurrentCharacter(
      c,
      {
        kind: "attribute",
        targetId: "strength",
        crystals: { small: 0, medium: 2, large: 1 },
      },
      exactSeed([8, 8, 12], [5, 7, 8]),
    ),
  );
  assert.deepEqual(
    a.rolls.map((d) => d.increment),
    [1, 0, 1],
  );
  assert.equal(a.targetBefore.bonus, 50);
  assert.equal(a.targetAfter.bonus, 54);
  assert.deepEqual(a.reservesChanged, [
    { key: "healthMax", before: 50, after: 52 },
  ]);
  assert.equal(a.skillsChanged[0]!.before, 148);
  assert.equal(a.skillsChanged[0]!.after, 152);
  assert.throws(() =>
    currentImprovementResultView({ ...r, progressionVersion: "unknown" }),
  );
  assert.throws(() =>
    currentImprovementResultView({
      ...r,
      rolls: [{ ...r.rolls[0], result: 12 }, r.rolls[1]],
    }),
  );
});
import { currentCreationCatalogData as catalog } from "../../fixtures/src/current-creation-catalog.ts";

function character(): ProgressionCharacter {
  return {
    attributes: {
      strength: 24,
      dexterity: 14,
      perception: 14,
      will: 14,
      knowledge: 14,
      presence: 14,
    },
    skills: [
      {
        id: "general",
        catalogId: "general",
        label: "General",
        attribute: "strength",
        training: 0,
        trained: false,
        seer: false,
        specialized: false,
      },
    ],
    isSeer: false,
    crystals: { small: 10, medium: 10, large: 10 },
  };
}
function exactSeed(sides: number[], values: number[]) {
  for (let i = 0; i < 100000; i++) {
    const seed = "progression-proof-" + i;
    let rng = seedRng(seed);
    const rolls = sides.map((s) => {
      const [v, next] = rollDie(rng, s);
      rng = next;
      return v;
    });
    if (rolls.every((r, j) => r === values[j])) return seedRng(seed);
  }
  throw new Error("Vector no encontrado");
}
test("Cristales: 2d4 suma cinco, no modifica original y conserva orden/auditoría", () => {
  const c = character(),
    before = structuredClone(c);
  const r = improveCurrentCharacter(
    c,
    {
      kind: "skill",
      targetId: "general",
      crystals: { small: 2, medium: 0, large: 0 },
    },
    exactSeed([4, 4], [1, 4]),
  );
  assert.deepEqual(c, before);
  assert.equal(r.after, 5);
  assert.deepEqual(
    r.rolls.map((r) => r.result),
    [1, 4],
  );
  assert.equal(r.character.crystals.small, 8);
  assert.equal(r.derived.skills[0]!.normal, 55);
  c.skills[0]!.training = 98;
  const capped = improveCurrentCharacter(
    c,
    {
      kind: "skill",
      targetId: "general",
      crystals: { small: 2, medium: 0, large: 0 },
    },
    exactSeed([4, 4], [1, 4]),
  );
  assert.equal(capped.after, 100);
  assert.equal(capped.excess, 3);
});
test("Atributos: 24→25 cambia umbral inmediatamente; fallos consumen y 29→30 es válido", () => {
  const c = character();
  const r = improveCurrentCharacter(
    c,
    {
      kind: "attribute",
      targetId: "strength",
      crystals: { small: 0, medium: 2, large: 1 },
    },
    exactSeed([8, 8, 12], [5, 7, 8]),
  );
  assert.equal(r.after, 26);
  assert.deepEqual(
    r.rolls.map((r) => r.threshold),
    [5, 8, 8],
  );
  assert.deepEqual(
    r.rolls.map((r) => r.success),
    [true, false, true],
  );
  assert.equal(r.character.crystals.medium, 8);
  assert.equal(r.derived.reserves.healthMax, 52);
  c.attributes.strength = 29;
  assert.equal(
    improveCurrentCharacter(
      c,
      {
        kind: "attribute",
        targetId: "strength",
        crystals: { small: 0, medium: 1, large: 0 },
      },
      exactSeed([8], [8]),
    ).after,
    30,
  );
});
test("Cristales: rechaza saldo, aprendizaje, Facultad, máximos y cantidades sin consumir", () => {
  const c = character();
  const original = structuredClone(c);
  const invalid: ImprovementSelection[] = [
    {
      kind: "skill",
      targetId: "unknown",
      crystals: { small: 1, medium: 0, large: 0 },
    },
    {
      kind: "attribute",
      targetId: "strength",
      crystals: { small: 1, medium: 0, large: 0 },
    },
    {
      kind: "attribute",
      targetId: "strength",
      crystals: { small: 0, medium: 7, large: 0 },
    },
    {
      kind: "skill",
      targetId: "general",
      crystals: { small: 11, medium: 0, large: 0 },
    },
    {
      kind: "skill",
      targetId: "general",
      crystals: { small: 0, medium: 0, large: 0 },
    },
  ];
  for (const selection of invalid)
    assert.throws(() =>
      improveCurrentCharacter(c, selection, seedRng("failure")),
    );
  assert.deepEqual(c, original);
  c.skills[0]!.trained = true;
  assert.throws(
    () =>
      improveCurrentCharacter(
        c,
        {
          kind: "skill",
          targetId: "general",
          crystals: { small: 1, medium: 0, large: 0 },
        },
        seedRng("f"),
      ),
    /Aprendizaje pendiente/,
  );
  c.skills[0]!.trained = false;
  c.skills[0]!.seer = true;
  assert.throws(
    () =>
      improveCurrentCharacter(
        c,
        {
          kind: "skill",
          targetId: "general",
          crystals: { small: 1, medium: 0, large: 0 },
        },
        seedRng("f"),
      ),
    /no elegible/,
  );
  c.attributes.strength = 30;
  assert.throws(() =>
    improveCurrentCharacter(
      c,
      {
        kind: "attribute",
        targetId: "strength",
        crystals: { small: 0, medium: 1, large: 0 },
      },
      seedRng("f"),
    ),
  );
  c.skills[0]!.seer = false;
  c.skills[0]!.training = 100;
  assert.throws(() =>
    improveCurrentCharacter(
      c,
      {
        kind: "skill",
        targetId: "general",
        crystals: { small: 1, medium: 0, large: 0 },
      },
      seedRng("f"),
    ),
  );
});
test("Perfil privado: concesión inicial única, mejoras idempotentes, revisiones y personajes independientes", () => {
  const vectors = JSON.parse(
    readFileSync(
      new URL("./fixtures/current-creation-v3.json", import.meta.url),
      "utf8",
    ),
  );
  const result = generateCurrentCharacter(vectors.vectors[0].input, catalog);
  const p = emptyPlaytestProfile(randomUUID()),
    now = "2026-11-29T12:00:00.000Z";
  const context = {
    operationId: randomUUID(),
    characterId: randomUUID(),
    itemIds: result.possessions.map(() => randomUUID()),
    now,
    seed: "creation-server",
  };
  const first = confirmPlaytestCreation(p, result, catalog, context);
  assert.deepEqual(
    confirmPlaytestCreation(p, result, catalog, {
      ...context,
      seed: "new-random",
    }),
    first,
  );
  assert.equal(p.characters.length, 1);
  assert.deepEqual(p.characters[0]!.progression.crystals, {
    small: 10,
    medium: 0,
    large: 0,
  });
  const secondId = randomUUID();
  confirmPlaytestCreation(p, result, catalog, {
    ...context,
    operationId: randomUUID(),
    characterId: secondId,
    itemIds: result.possessions.map(() => randomUUID()),
  });
  const untouched = structuredClone(p.characters[1]);
  const target = p.characters[0]!.progression.skills.find(
    (s) => !s.trained && !s.seer,
  )!;
  const request = {
    operationId: randomUUID(),
    characterId: context.characterId,
    expectedRevision: 1,
    kind: "skill" as const,
    targetId: target.id,
    crystals: { small: 2, medium: 0, large: 0 },
  };
  const improved = improvePlaytestCharacter(p, request, {
    now,
    seed: "server-controlled",
  });
  assert.deepEqual(
    improvePlaytestCharacter(p, request, { now, seed: "not-used-on-retry" }),
    improved,
  );
  assert.equal(p.characters[0]!.progression.crystals.small, 8);
  assert.throws(
    () =>
      improvePlaytestCharacter(
        p,
        { ...request, crystals: { small: 1, medium: 0, large: 0 } },
        { now, seed: "x" },
      ),
    /otra solicitud/,
  );
  assert.throws(
    () =>
      improvePlaytestCharacter(
        p,
        { ...request, operationId: randomUUID() },
        { now, seed: "x" },
      ),
    /personaje cambió/,
  );
  assert.deepEqual(p.characters[1], untouched);
  selectPlaytestCharacter(p, context.characterId, p.revision);
  assert.equal(p.activeCharacterId, context.characterId);
  const selection = {
    operationId: randomUUID(),
    characterId: secondId,
    expectedRevision: p.revision,
  };
  const selected = selectPlaytestCharacterOperation(p, selection, now);
  assert.deepEqual(
    selectPlaytestCharacterOperation(p, selection, now),
    selected,
  );
  assert.equal(p.activeCharacterId, secondId);
  const restored = playtestProfile.parse(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(restored, p);
  p.activeEncounterId = randomUUID();
  const locked = structuredClone(p);
  assert.throws(
    () => selectPlaytestCharacter(p, secondId, p.revision),
    /encuentro activo/,
  );
  assert.throws(
    () =>
      improvePlaytestCharacter(
        p,
        { ...request, expectedRevision: 2, operationId: randomUUID() },
        { now, seed: "blocked" },
      ),
    /encuentro activo/,
  );
  assert.throws(
    () =>
      confirmPlaytestCreation(p, result, catalog, {
        ...context,
        operationId: randomUUID(),
      }),
    /encuentro activo/,
  );
  assert.deepEqual(p, locked);
  p.activeEncounterId = null;
  assert.throws(
    () => selectPlaytestCharacter(p, randomUUID(), p.revision),
    /no encontrado/,
  );
  p.characters[0]!.ownerId = randomUUID();
  assert.equal(playtestProfile.safeParse(p).success, false);
});
