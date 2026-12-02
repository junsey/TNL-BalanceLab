import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  newBasicCreationDraft,
  updateBasicCreationDraft,
  changeBasicCreationRoute,
  basicCreationPreview,
  restoreBasicCreationDraft,
  basicCreationCanContinue,
} from "../lib/playtest-creation-wizard.ts";
import { currentCreationCatalogData as catalog } from "../../../packages/fixtures/src/current-creation-catalog.ts";
import { stateHash } from "../../../packages/engine/src/state.ts";

test("Wizard Playtest: atributos y tiradas estables al navegar, recargar y cambiar nombre, sin puntos libres", () => {
  let d = newBasicCreationDraft(randomUUID(), randomUUID(), "basic-stable");
  d = changeBasicCreationRoute(d, { cityId: "augyre_siege" });
  const first = basicCreationPreview(d).result;
  d = updateBasicCreationDraft(d, { revealed: [0, 1, 2, 3], step: 3 });
  assert.ok(basicCreationCanContinue(d));
  for (const step of [2, 1, 0, 1, 2, 3])
    d = updateBasicCreationDraft(d, { step });
  d = restoreBasicCreationDraft(JSON.stringify(d), d.ownerId);
  assert.equal(stateHash(basicCreationPreview(d).result), stateHash(first));
  d = updateBasicCreationDraft(d, { input: { name: "Mi guardia" } });
  assert.deepEqual(basicCreationPreview(d).result.timeline, first.timeline);
  assert.deepEqual(basicCreationPreview(d).result.attributes, first.attributes);
  assert.equal("freePoints" in basicCreationPreview(d).input.choices, false);
  assert.throws(() =>
    restoreBasicCreationDraft(
      JSON.stringify({
        ...d,
        input: { ...d.input, attributes: { strength: 24 } },
      }),
      d.ownerId,
    ),
  );
  assert.throws(() =>
    restoreBasicCreationDraft(
      JSON.stringify({ ...d, input: { ...d.input, mode: "manual" } }),
      d.ownerId,
    ),
  );
  assert.throws(() =>
    restoreBasicCreationDraft(
      JSON.stringify({ ...d, creationHash: "0".repeat(64) }),
      d.ownerId,
    ),
  );
  assert.throws(() =>
    restoreBasicCreationDraft(JSON.stringify(d), randomUUID()),
  );
});
test("Wizard Playtest:600 rutas, decisiones parciales, especializaciones y Facultades sin duplicados", () => {
  const archetypes = new Set<string>(),
    origins = new Set<string>();
  let faculties = 0,
    specializations = 0;
  for (let i = 0; i < 600; i++) {
    let d = newBasicCreationDraft(
      randomUUID(),
      randomUUID(),
      "basic-route-" + i,
    );
    d = changeBasicCreationRoute(d, {
      cityId: catalog.coverage.completeCityIds[i % 3]!,
      sex: i % 2 ? "female" : "male",
    });
    let p = basicCreationPreview(d);
    for (
      let attempt = 0;
      attempt < 12 && p.result.status !== "complete";
      attempt++
    ) {
      const decision = structuredClone(d.decisions);
      for (const group of p.groups) {
        if (
          group.key.startsWith("archetype:") ||
          group.key.startsWith("additional:")
        ) {
          decision.specializations[group.key] =
            "Disciplina " +
            Object.keys(decision.specializations).indexOf(group.key) +
            " de ensayo " +
            group.key;
          specializations++;
        } else {
          const key = group.key as
            "originFaculties" | "archetypeFaculties" | "additionalSkills";
          if (decision[key].length === group.count) continue;
          const used =
            key === "originFaculties"
              ? decision.archetypeFaculties
              : key === "archetypeFaculties"
                ? decision.originFaculties
                : [];
          const options = group.options.filter((id) => !used.includes(id));
          if (group.count > 1) {
            const partial = updateBasicCreationDraft(d, {
              decisions: { ...decision, [key]: options.slice(0, 1) },
              step: 4,
              revealed: [0, 1, 2, 3, 4],
            });
            assert.equal(basicCreationCanContinue(partial), false);
          }
          decision[key] = options.slice(0, group.count);
          if (key !== "additionalSkills") faculties++;
        }
      }
      d = updateBasicCreationDraft(d, { decisions: decision });
      p = basicCreationPreview(d);
    }
    assert.equal(
      p.result.status,
      "complete",
      JSON.stringify({
        route: p.result.route,
        groups: p.groups,
        problems: p.problems,
        decisions: d.decisions,
      }),
    );
    assert.deepEqual(p.problems, []);
    d = updateBasicCreationDraft(d, {
      step: 6,
      revealed: [0, 1, 2, 3, 4, 5],
      input: { name: "Ensayo" },
    });
    assert.ok(basicCreationCanContinue(d));
    assert.deepEqual(p.result.startingCrystals, {
      small: 10,
      medium: 0,
      large: 0,
    });
    assert.equal(
      new Set(p.result.skills.map((s) => s.id)).size,
      p.result.skills.length,
    );
    assert.deepEqual(
      restoreBasicCreationDraft(JSON.stringify(d), d.ownerId),
      d,
    );
    archetypes.add(p.result.route.archetypeId!);
    origins.add(p.result.route.socialOriginId!);
  }
  assert.ok(archetypes.size >= 20);
  assert.equal(origins.size, 10);
  assert.ok(faculties > 0 && specializations > 0);
});
test("Wizard Playtest: cambio de ruta invalida dependencias con la misma tirada; mundial pendiente no crea ficha", () => {
  let d = newBasicCreationDraft(randomUUID(), randomUUID(), "world-pending");
  d = changeBasicCreationRoute(d, { mode: "world" });
  d = updateBasicCreationDraft(d, { revealed: [0] });
  const world = basicCreationPreview(d);
  assert.equal(world.result.status, "pending_route");
  assert.equal(world.result.startingCrystals, null);
  assert.equal(basicCreationCanContinue(d), false);
  d = changeBasicCreationRoute(d, { mode: "assisted", cityId: "high_aerie" });
  assert.deepEqual(d.revealed, []);
  assert.equal(d.input.seed, "world-pending");
  d = updateBasicCreationDraft(d, { revealed: [0], step: 1 });
  assert.equal(basicCreationCanContinue(d), false);
  d = changeBasicCreationRoute(d, { sex: "female" });
  const before = basicCreationPreview(d).result;
  d = updateBasicCreationDraft(d, { revealed: [0, 1, 2, 3, 4, 5], step: 6 });
  d = changeBasicCreationRoute(d, { sex: "male" });
  assert.deepEqual(d.revealed, [0]);
  assert.equal(d.step, 1);
  d = changeBasicCreationRoute(d, { sex: "female" });
  assert.equal(stateHash(basicCreationPreview(d).result), stateHash(before));
});

test("Wizard: actualiza borrador v3 sin repetir atributos ni decisiones de origen", () => {
  const current = newBasicCreationDraft(
      randomUUID(),
      randomUUID(),
      "legacy-draft",
    ),
    legacy = updateBasicCreationDraft(
      { ...current, creationVersion: "core02-creation-v3" },
      { revealed: [0, 1, 2, 3], step: 4 },
    );
  const before = basicCreationPreview(legacy).result;
  const restored = restoreBasicCreationDraft(
    JSON.stringify(legacy),
    legacy.ownerId,
  );
  assert.equal(restored.creationVersion, "core02-creation-v4");
  assert.deepEqual(restored.decisions, legacy.decisions);
  assert.deepEqual(
    basicCreationPreview(restored).result.attributes,
    before.attributes,
  );
  assert.equal(restored.input.seed, legacy.input.seed);
});
