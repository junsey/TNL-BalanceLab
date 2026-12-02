import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { currentCreationCatalogData as catalog } from "../../fixtures/src/current-creation-catalog.ts";
import { currentCreationSource as source } from "../../fixtures/src/current-creation-source.ts";
import { creationCatalogData as historical } from "../../fixtures/src/creation-catalog.ts";
import { currentAttributeCategory } from "../../schemas/src/current-rules.ts";
import {
  generateCurrentCharacter,
  currentCreationInputSchema,
  exportCurrentCreation,
  importCurrentCreation,
  currentAttributeGeneration,
  parseDice,
  stateHash,
  generateCharacter,
  type CurrentCreationInput,
} from "../src/index.ts";

function complete(raw: CurrentCreationInput) {
  let input = currentCreationInputSchema.parse(raw);
  for (let attempt = 0; attempt < 12; attempt++) {
    const result = generateCurrentCharacter(input, catalog);
    if (result.status !== "needs_decisions") return result;
    const choices = structuredClone(input.choices);
    for (const request of result.requests) {
      if (
        request.key.startsWith("archetype:") ||
        request.key.startsWith("additional:")
      )
        choices.specializations[request.key] =
          "Disciplina de ensayo " +
          (Object.keys(choices.specializations).length + 1);
      else if (
        request.key === "originFaculties" ||
        request.key === "archetypeFaculties"
      ) {
        const used = [
          ...choices.originFaculties,
          ...choices.archetypeFaculties,
        ];
        choices[request.key] = request.options
          .filter((id) => !used.includes(id))
          .slice(0, request.count);
        break;
      } else if (request.key === "additionalSkills")
        choices.additionalSkills = request.options.slice(0, request.count);
      else
        throw new Error(
          "Solicitud inesperada en creación vigente: " + request.key,
        );
    }
    input = { ...input, choices };
  }
  throw new Error("No se resolvieron las decisiones de ensayo");
}

test("Creación vigente:52 habilidades exactas,23 Arquetipos y categorías actuales sin alterar histórico", () => {
  const before = JSON.stringify(historical);
  assert.equal(catalog.skills.length, 52);
  assert.equal(catalog.archetypes.length, 23);
  for (const skill of catalog.skills) {
    const native = source.skills.find((s) => s.id === skill.id)!;
    assert.equal(skill.description, native.description);
    assert.equal(skill.trained, native.trained);
    assert.equal(skill.memory, native.memory);
    assert.equal(skill.attribute, native.attribute);
    assert.equal(skill.sourceRevision, source.revisions.skills);
  }
  for (const old of [
    "fuerza_bruta",
    "coordinacion",
    "sentidos",
    "raciocinio",
    "impresion",
  ])
    assert.ok(!catalog.skills.some((s) => s.id === old));
  assert.equal(
    catalog.skills.find((s) => s.id === "dominio_de_armas_arrojadizas")!
      .attribute,
    "perception",
  );
  for (const origin of catalog.socialOrigins)
    for (const category of Object.values(origin.attributeCategories))
      assert.ok(currentAttributeCategory.safeParse(category).success);
  assert.equal(JSON.stringify(historical), before);
  assert.equal(historical.skills.length, 57);
  assert.throws(() =>
    generateCharacter(
      { seed: "foreign-catalog", mode: "assisted", cityId: "augyre_siege" },
      catalog,
    ),
  );
});

test("Creación vigente: rangos analíticos de todas las concesiones y variantes sin recortar50", () => {
  for (const archetype of catalog.archetypes) {
    for (const grant of archetype.training) {
      const dice = parseDice(grant.formula);
      assert.ok(dice.count >= 2);
      assert.ok(dice.count + dice.modifier >= 1);
      assert.ok(
        dice.count * dice.sides + dice.modifier <= 50,
        archetype.id + ": " + grant.skillLabel,
      );
      const base = grant.skillLabel.startsWith("Sapiencia")
        ? "Sapiencia"
        : grant.skillLabel.startsWith("Artesanía")
          ? "Artesanía"
          : grant.skillLabel;
      assert.ok(
        catalog.skills.some((skill) => skill.label === base),
        base,
      );
    }
    if (archetype.additionalSkills) {
      const dice = parseDice(archetype.additionalSkills.formula);
      assert.ok(
        dice.count >= 2 && dice.count * dice.sides + dice.modifier <= 50,
      );
    }
    const table = catalog.archetypeTables.find((table) =>
      table.rows.some((row) => row.id === archetype.id),
    );
    if (!table) {
      assert.equal(archetype.id, "rogue");
      assert.throws(() =>
        generateCurrentCharacter(
          {
            mode: "manual",
            cityId: "augyre_siege",
            socialOriginId: "augyre_siege_habitante_comun",
            archetypeId: "rogue",
            seed: "no-invented-route",
          },
          catalog,
        ),
      );
      continue;
    }
    const origin = catalog.socialOrigins.find(
      (origin) => origin.archetypeTableId === table.id,
    )!;
    const result = complete({
      mode: "manual",
      cityId: origin.cityId,
      socialOriginId: origin.id,
      sex: origin.sex ?? undefined,
      archetypeId: archetype.id,
      seed: "manual-contract-" + archetype.id,
      name: "Fixture de contrato",
    });
    assert.equal(result.status, "complete");
    assert.equal(
      result.initialGoldTokens,
      source.archetypes.find((a) => a.id === archetype.id)!.initialGoldTokens,
    );
    assert.deepEqual(result.startingCrystals, {
      small: 10,
      medium: 0,
      large: 0,
    });
  }
  const watchman = catalog.archetypes.find(
    (archetype) => archetype.id === "watchman",
  )!;
  for (const [label, expected] of [
    ["Alerta", 46],
    ["Temple", 41],
    ["Defensa Psíquica", 35],
  ] as const) {
    const dice = parseDice(
      watchman.training.find((grant) => grant.skillLabel === label)!.formula,
    );
    assert.equal(dice.count * dice.sides + dice.modifier + 6, expected);
  }
  for (const origin of catalog.socialOrigins) {
    const table = catalog.archetypeTables.find(
      (table) => table.id === origin.archetypeTableId,
    )!;
    for (const row of table.rows) {
      const result = complete({
        mode: "manual",
        cityId: origin.cityId,
        sex: origin.sex ?? undefined,
        socialOriginId: origin.id,
        archetypeId: row.id,
        seed: "all-routes-" + origin.id + "-" + row.id,
        name: "Ruta de ensayo",
      });
      assert.equal(result.status, "complete");
      assert.equal(result.route.socialOriginId, origin.id);
      assert.equal(result.route.archetypeId, row.id);
      assert.equal(
        new Set(result.skills.map((skill) => skill.id)).size,
        result.skills.length,
      );
    }
  }
});

test("Creación vigente:600 rutas reproducibles, reservas con Bonificación y sin puntos libres", () => {
  const origins = new Set<string>(),
    traits = new Set<string>();
  for (let index = 0; index < 600; index++) {
    const result = complete({
      seed: "current-creation-audit-" + index,
      mode: "assisted",
      cityId: catalog.coverage.completeCityIds[index % 3],
      sex: index % 2 ? "female" : "male",
      name: "Ensayo",
    });
    assert.equal(result.status, "complete");
    assert.equal(
      stateHash(generateCurrentCharacter(result.input, catalog)),
      stateHash(result),
    );
    assert.equal(result.schemaVersion, 3);
    assert.ok(!("freePoints" in result.input.choices));
    assert.ok(!result.requests.some((request) => request.key === "freePoints"));
    assert.ok(
      !result.skills.some((skill) => skill.origins.includes("free_points")),
    );
    assert.deepEqual(result.startingCrystals, {
      small: 10,
      medium: 0,
      large: 0,
    });
    const origin = catalog.socialOrigins.find(
      (o) => o.id === result.route.socialOriginId,
    )!;
    for (const [key, value] of Object.entries(result.attributes)) {
      const category = (origin.attributeCategories[
        key as keyof typeof result.attributes
      ] ?? "normal") as keyof typeof currentAttributeGeneration;
      const range = currentAttributeGeneration[category];
      assert.ok(value! >= range.min && value! <= range.max);
    }
    for (const skill of result.skills) {
      assert.ok(skill.training >= 0 && skill.training <= 50);
      assert.equal(
        skill.normal,
        2 * result.attributes[skill.attribute]! + 2 + skill.training,
      );
    }
    assert.equal(result.reserves!.healthMax, 26 + result.attributes.strength!);
    assert.equal(
      result.reserves!.mentalHealthMax,
      26 + result.attributes.will!,
    );
    const faculty = result.skills.filter(
      (skill) => catalog.skills.find((s) => s.id === skill.catalogId)!.seer,
    );
    assert.equal(
      faculty.length,
      new Set(faculty.map((skill) => skill.id)).size,
    );
    const additional = result.skills.filter((skill) =>
      skill.origins.includes("additional"),
    );
    assert.ok(
      additional.every(
        (skill) => !catalog.skills.find((s) => s.id === skill.catalogId)!.seer,
      ),
    );
    origins.add(result.route.socialOriginId!);
    result.traits.forEach((trait) => traits.add(trait));
  }
  assert.equal(origins.size, 10);
  assert.ok(traits.has("seer") && traits.has("ceguera_congenita"));
});

test("Creación vigente: Foreteller reserva Facultades, veterano solo maximiza concesiones de Arquetipo", () => {
  for (const socialOriginId of [
    "augyre_siege_seer_en_servicio",
    "augyre_siege_seer_veterano",
    "augyre_siege_veterano",
  ]) {
    const result = complete({
      mode: "manual",
      cityId: "augyre_siege",
      socialOriginId,
      archetypeId:
        socialOriginId === "augyre_siege_veterano"
          ? "monstruwacan"
          : "foreteller",
      seed: "current-faculties-" + socialOriginId,
      name: "Seer de ensayo",
    });
    if (socialOriginId !== "augyre_siege_veterano")
      assert.ok(result.traits.includes("seer"));
    const grants = result.skills.filter(
      (skill) => catalog.skills.find((s) => s.id === skill.catalogId)!.seer,
    );
    assert.equal(
      grants.length,
      new Set(grants.map((skill) => skill.catalogId)).size,
    );
    if (socialOriginId !== "augyre_siege_veterano")
      assert.ok(grants.some((skill) => skill.catalogId === "foretelling"));
    for (const roll of result.timeline.filter((roll) =>
      roll.key.startsWith("training:"),
    )) {
      if (roll.key.startsWith("training:social:"))
        assert.equal(roll.fixedMaximum, false);
      else if (socialOriginId !== "augyre_siege_seer_en_servicio") {
        assert.equal(roll.fixedMaximum, true);
        assert.equal(roll.faces[0], parseDice(roll.formula).sides);
      }
    }
  }
});

test("Creación vigente: Ficino no duplica Lectura táctil y permite Dominios adicionales", () => {
  const result = complete({
    mode: "manual",
    cityId: "ficino_city_982",
    socialOriginId: "ficino_city_982_poblacion_comun",
    archetypeId: "scholar",
    seed: "current-ficino-scholar",
    name: "Scholar",
  });
  assert.equal(
    result.skills.filter((skill) => skill.id === "sapiencia:lectura_tactil")
      .length,
    1,
  );
  const duplicate = structuredClone(result.input);
  duplicate.choices.specializations["archetype:Sapiencia principal"] =
    "Lectura táctil";
  assert.throws(() => generateCurrentCharacter(duplicate, catalog));
  const trained = structuredClone(result.input);
  trained.choices.additionalSkills[0] = "dominio_de_dagas";
  assert.ok(
    generateCurrentCharacter(trained, catalog).skills.some(
      (s) => s.catalogId === "dominio_de_dagas",
    ),
  );
  assert.throws(() =>
    generateCurrentCharacter(trained, catalog, "core02-creation-v3"),
  );
  assert.throws(() =>
    currentCreationInputSchema.parse({
      ...result.input,
      choices: { ...result.input.choices, freePoints: {} },
    }),
  );
});

test("Creación vigente: Fichas líquidas no son valor del negocio, archivo exacto y rutas pendientes", () => {
  const result = complete({
    mode: "manual",
    cityId: "augyre_siege",
    socialOriginId: "augyre_siege_habitante_comun",
    archetypeId: "artisan",
    seed: "current-artisan",
    name: "Artisan de ensayo",
  });
  assert.equal(result.initialGoldTokens, 300);
  assert.ok(
    result.possessions.some((possession) =>
      possession.rolls.some((roll) => roll.multiplier === 1000),
    ),
  );
  const text = exportCurrentCreation(result, catalog);
  assert.equal(
    exportCurrentCreation(importCurrentCreation(text, catalog), catalog),
    text,
  );
  const corrupt = JSON.parse(text);
  corrupt.creation.attributes.strength++;
  assert.throws(() => importCurrentCreation(JSON.stringify(corrupt), catalog));
  const pending = generateCurrentCharacter(
    { mode: "assisted", areaId: "base", seed: "current-pending" },
    catalog,
  );
  assert.equal(pending.status, "pending_route");
  assert.equal(pending.startingCrystals, null);
  assert.equal(pending.reserves, null);
  const highAerie = generateCurrentCharacter(
    { mode: "assisted", cityId: "high_aerie", seed: "current-no-sex" },
    catalog,
  );
  assert.equal(highAerie.status, "pending_route");
});

test("Creación vigente: subvariantes y Foreteller sin Seer de origen conservan las tiradas de fuente", () => {
  for (const [archetypeId, socialOriginId, trait] of [
    ["watchman", "augyre_siege_veterano", "praetorian_watchman"],
    ["censor", "augyre_siege_habitante_comun", "investigator_judge"],
    ["chaperone", "augyre_siege_habitante_comun", "chaperone_de_seers"],
  ]) {
    let found = false;
    for (let index = 0; index < 200; index++) {
      const result = complete({
        mode: "manual",
        cityId: "augyre_siege",
        socialOriginId,
        archetypeId,
        seed: "variant-current-" + archetypeId + index,
        name: "Variante de ensayo",
      });
      if (!result.traits.includes(trait!)) continue;
      if (archetypeId === "watchman")
        for (const [id, maximum] of [
          ["alerta", 46],
          ["temple", 41],
          ["defensa_psiquica", 35],
        ] as const)
          assert.ok(
            result.skills.find((skill) => skill.id === id)!.training <= maximum,
          );
      if (archetypeId === "chaperone")
        assert.ok(
          result.skills.some((skill) => skill.id === "defensa_psiquica"),
        );
      if (archetypeId === "censor")
        assert.ok(
          result.possessions.some((possession) =>
            /guantes/.test(possession.text),
          ),
        );
      found = true;
      break;
    }
    assert.ok(found, "Falta variante: " + trait);
  }
  let foreteller = false;
  for (let index = 0; index < 50; index++) {
    const result = complete({
      mode: "manual",
      cityId: "high_aerie",
      socialOriginId: "high_aerie_daughters_of_the_great",
      sex: "female",
      archetypeId: "foreteller",
      seed: "foreteller-grant-" + index,
      name: "Foreteller",
    });
    const originRoll = result.timeline.find(
      (roll) => roll.key === "high_aerie_seer",
    )!;
    if (originRoll.total <= 10) continue;
    assert.ok(result.traits.includes("seer"));
    assert.equal(
      result.timeline.filter((roll) => roll.key === "high_aerie_seer").length,
      1,
    );
    foreteller = true;
    break;
  }
  assert.ok(foreteller);
});

test("Creación vigente: tres referencias congeladas conservan resultado y archivo nativo", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("./fixtures/current-creation-v3.json", import.meta.url),
      "utf8",
    ),
  ) as {
    catalogHash: string;
    vectors: {
      input: CurrentCreationInput;
      resultHash: string;
      nativeHash: string;
    }[];
  };
  assert.equal(fixture.catalogHash, stateHash(catalog));
  for (const vector of fixture.vectors) {
    const result = generateCurrentCharacter(
      vector.input,
      catalog,
      "core02-creation-v3",
    );
    assert.equal(stateHash(result), vector.resultHash);
    assert.equal(
      stateHash(JSON.parse(exportCurrentCreation(result, catalog))),
      vector.nativeHash,
    );
  }
});

test("Creación v4: Scholar/Medic eligen Dominios y Entrenadas inferiores a20; duplicados y Facultades no genéricas", () => {
  for (const [archetypeId, domain] of [
    ["scholar", "dominio_de_dagas"],
    ["medic", "dominio_de_espadas"],
  ]) {
    const initial = complete({
      mode: "manual",
      cityId: "ficino_city_982",
      socialOriginId: "ficino_city_982_poblacion_comun",
      archetypeId,
      seed: "trained-" + archetypeId,
      name: archetypeId,
    });
    const input = structuredClone(initial.input);
    assert.ok(input.choices.additionalSkills.length);
    input.choices.additionalSkills[0] = domain!;
    const result = generateCurrentCharacter(input, catalog),
      skill = result.skills.find((s) => s.catalogId === domain)!;
    assert.ok(skill && skill.training > 0 && skill.training < 20);
    assert.equal(result.creationVersion, "core02-creation-v4");
    assert.equal(result.startingCrystals!.small, 10);
    const duplicate = structuredClone(input);
    duplicate.choices.additionalSkills[1] = domain!;
    assert.throws(() => generateCurrentCharacter(duplicate, catalog));
    const faculty = structuredClone(input);
    faculty.choices.additionalSkills[0] = catalog.skills.find(
      (s) => s.seer,
    )!.id;
    assert.throws(() => generateCurrentCharacter(faculty, catalog));
    assert.deepEqual(
      importCurrentCreation(exportCurrentCreation(result, catalog), catalog),
      result,
    );
  }
});

test("Creación v4: especialización explícita, normalización y duplicado de origen rechazado", () => {
  const initial = complete({
    mode: "manual",
    cityId: "ficino_city_982",
    socialOriginId: "ficino_city_982_poblacion_comun",
    archetypeId: "scholar",
    seed: "new-specialization",
    name: "Scholar",
  });
  const input = structuredClone(initial.input);
  input.choices.additionalSkills[0] = "sapiencia";
  input.choices.specializations["additional:sapiencia"] =
    "  Historia   Militar  ";
  const result = generateCurrentCharacter(input, catalog);
  assert.ok(
    result.skills.some(
      (s) =>
        s.id === "sapiencia:historia_militar" &&
        s.label === "Sapiencia (Historia Militar)",
    ),
  );
  input.choices.specializations["additional:sapiencia"] = " lectura   TÁCTIL ";
  assert.throws(() => generateCurrentCharacter(input, catalog), /duplicada/);
  input.choices.specializations["additional:sapiencia"] = "...";
  assert.throws(() => generateCurrentCharacter(input, catalog), /inválida/);
});

test("Creación v4: referencias nuevas reproducibles sin modificar el archivo v3", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("./fixtures/current-creation-v4.json", import.meta.url),
      "utf8",
    ),
  );
  for (const vector of fixture.vectors) {
    const result = generateCurrentCharacter(vector.input, catalog);
    assert.equal(stateHash(result), vector.resultHash);
    assert.equal(
      stateHash(JSON.parse(exportCurrentCreation(result, catalog))),
      vector.nativeHash,
    );
  }
});
