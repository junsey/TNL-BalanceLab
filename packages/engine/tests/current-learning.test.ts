import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { currentCreationCatalogData as catalog } from "../../fixtures/src/current-creation-catalog.ts";
import {
  learnCurrentSkill,
  learningPreview,
  catalogProgression,
  learningResultMinimum,
} from "../src/current-learning.ts";
import { learnPlaytestSkill } from "../src/playtest-learning.ts";
import { improvePlaytestCharacter } from "../src/playtest-profile.ts";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import { seedRng, rollDie } from "../src/rng.ts";
const now = "2026-12-02T12:00:00.000Z";
function fixture() {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!;
  c.progression.skills = [];
  c.progression.crystals = { small: 100, medium: 100, large: 100 };
  return { p, c };
}
function seedFor(total: number, sides: number[]) {
  for (let i = 0; i < 100000; i++) {
    const seed = "learn-" + i;
    let r = seedRng(seed),
      sum = 0;
    for (const s of sides) {
      const [face, next] = rollDie(r, s);
      sum += face;
      r = next;
    }
    if (sum === total) return seed;
  }
  throw new Error("seed");
}
test("Aprendizaje v2:9 consume sin acumular;10/11/12 aprenden; mezcla y tope100", () => {
  const { c } = fixture(),
    d = catalog.skills.find((s) => s.trained && !s.specialized && !s.seer)!;
  for (const total of [9, 10, 11, 12]) {
    const r = learnCurrentSkill(
      c.progression,
      { catalogId: d.id, crystals: { small: 3, medium: 0, large: 0 } },
      catalog,
      seedRng(seedFor(total, [4, 4, 4])),
    );
    assert.equal(r.total, total);
    assert.equal(r.after, total < 10 ? 0 : total);
    assert.equal(r.character.crystals.small, 97);
    assert.equal(r.minimumTraining, 10);
    assert.equal(r.learningVersion, "playtest-learning-v2");
    assert.equal(r.character.skills[0]!.training, r.after);
    assert.equal(c.progression.skills.length, 0);
  }
  const r = learnCurrentSkill(
    c.progression,
    { catalogId: d.id, crystals: { small: 1, medium: 1, large: 100 } },
    catalog,
    seedRng("over100"),
  );
  assert.equal(r.after, 100);
  assert.equal(r.character.crystals.small, 99);
  assert.equal(r.character.crystals.medium, 99);
  assert.equal(
    learningPreview(
      c.progression,
      { catalogId: d.id, crystals: { small: 2, medium: 0, large: 0 } },
      catalog,
    ).canConfirm,
    false,
  );
});
test("Aprendizaje: resultados guardados v1 mantienen mínimo20; v2 usa10", () => {
  assert.equal(
    learningResultMinimum({ learningVersion: "playtest-learning-v1" }),
    20,
  );
  assert.equal(learningResultMinimum({}), 20);
  assert.equal(
    learningResultMinimum({ learningVersion: "playtest-learning-v2" }),
    10,
  );
  assert.equal(
    learningResultMinimum({
      learningVersion: "playtest-learning-v1",
      minimumTraining: 20,
    }),
    20,
  );
});
test("Aprendizaje: catálogo, Seer, especializaciones normalizadas, saldo e idempotencia", () => {
  const { p, c } = fixture(),
    d = catalog.skills.find((s) => s.trained && !s.specialized && !s.seer)!,
    faculty = catalog.skills.find((s) => s.seer)!,
    spec = catalog.skills.find((s) => s.specialized && !s.seer)!;
  const req = {
    operationId: randomUUID(),
    characterId: c.id,
    expectedRevision: c.revision,
    catalogId: d.id,
    crystals: { small: 0, medium: 0, large: 2 },
  };
  const result = learnPlaytestSkill(p, req, catalog, {
    seed: seedFor(24, [12, 12]),
    now,
  });
  assert.deepEqual(
    learnPlaytestSkill(p, req, catalog, { seed: "other", now }),
    result,
  );
  assert.equal(c.progression.crystals.large, 98);
  assert.throws(
    () =>
      learnCurrentSkill(
        c.progression,
        { catalogId: faculty.id, crystals: req.crystals },
        catalog,
        seedRng("seer"),
      ),
    /Seer/,
  );
  c.progression.isSeer = true;
  assert.ok(
    learnCurrentSkill(
      c.progression,
      { catalogId: faculty.id, crystals: req.crystals },
      catalog,
      seedRng("seer"),
    ).rolls.length,
  );
  const learned = learnCurrentSkill(
    c.progression,
    {
      catalogId: spec.id,
      specialization: "  Historia Ántigua ",
      crystals: req.crystals,
    },
    catalog,
    seedRng(seedFor(24, [12, 12])),
  );
  assert.throws(
    () =>
      learnCurrentSkill(
        learned.character,
        {
          catalogId: spec.id,
          specialization: "historia antigua",
          crystals: req.crystals,
        },
        catalog,
        seedRng("dup"),
      ),
    /ya aprendida/,
  );
  assert.ok(
    learningPreview(
      learned.character,
      {
        catalogId: spec.id,
        specialization: "Medicina",
        crystals: req.crystals,
      },
      catalog,
    ).canConfirm,
  );
  assert.throws(
    () =>
      learnCurrentSkill(
        c.progression,
        { catalogId: "inventada", crystals: req.crystals },
        catalog,
        seedRng("x"),
      ),
    /desconocida/,
  );
  assert.throws(
    () =>
      learnCurrentSkill(
        c.progression,
        {
          catalogId: spec.id,
          specialization: "Otra",
          crystals: { small: 101, medium: 0, large: 0 },
        },
        catalog,
        seedRng("x"),
      ),
    /insuficientes/,
  );
  const general = catalog.skills.find(
    (s) => !s.trained && !s.specialized && !s.seer,
  )!;
  assert.ok(
    catalogProgression(c.progression, catalog).skills.some(
      (s) => s.catalogId === general.id && s.training === 0,
    ),
  );
  improvePlaytestCharacter(
    p,
    {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      kind: "skill",
      targetId: general.id,
      crystals: { small: 1, medium: 0, large: 0 },
    },
    { seed: "general", now },
    catalog,
  );
  assert.ok(
    c.progression.skills.find((s) => s.catalogId === general.id)!.training > 0,
  );
  improvePlaytestCharacter(
    p,
    {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      kind: "skill",
      targetId: d.id,
      crystals: { small: 1, medium: 0, large: 0 },
    },
    { seed: "trained", now },
    catalog,
  );
  assert.ok(
    c.progression.skills.find((s) => s.catalogId === d.id)!.training > 24,
  );
});
