import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import {
  generateCurrentCharacter,
  currentCreationInputSchema,
  exportCurrentCreation,
  stateHash,
  currentCreationVersion,
  playtestCreationVersion,
  rngVersion,
  type CurrentCreationInput,
} from "../packages/engine/src/index.ts";

const samples = Number(process.argv.find((arg) => /^\d+$/.test(arg)) ?? 1000);
const auditVersion = process.argv.includes("--legacy-v3")
  ? currentCreationVersion
  : playtestCreationVersion;
assert.ok(Number.isSafeInteger(samples) && samples >= 3 && samples <= 10000);
const counts: Record<string, number> = {},
  traits: Record<string, number> = {};
function complete(raw: CurrentCreationInput) {
  let input = currentCreationInputSchema.parse(raw);
  for (let step = 0; step < 12; step++) {
    const result = generateCurrentCharacter(input, catalog, auditVersion);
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
      else if (request.key === "additionalSkills")
        choices.additionalSkills = request.options.slice(0, request.count);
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
      } else
        throw new Error("Solicitud fuera del CORE vigente: " + request.key);
    }
    input = { ...input, choices };
  }
  throw new Error("Decisiones sin resolver");
}
const vectors = [];
let firstHash = "",
  lastHash = "",
  pendingWorld = 0,
  implementedWorld = 0;
for (let index = 0; index < samples; index++) {
  const result = complete({
    seed: "current-creation-audit-" + index,
    mode: "assisted",
    cityId: catalog.coverage.completeCityIds[index % 3],
    sex: index % 2 ? "female" : "male",
    name: "Ensayo",
  });
  assert.equal(result.status, "complete");
  assert.equal(
    stateHash(generateCurrentCharacter(result.input, catalog, auditVersion)),
    stateHash(result),
  );
  assert.deepEqual(result.startingCrystals, { small: 10, medium: 0, large: 0 });
  assert.ok(!("freePoints" in result.input.choices));
  const hash = stateHash(result),
    route = [
      result.route.cityId,
      result.route.socialOriginId,
      result.route.archetypeId,
    ].join("/");
  counts[route] = (counts[route] ?? 0) + 1;
  result.traits.forEach((trait) => {
    traits[trait] = (traits[trait] ?? 0) + 1;
  });
  if (index === 0) firstHash = hash;
  if (index === samples - 1) lastHash = hash;
  if (index < 3)
    vectors.push({
      input: result.input,
      resultHash: hash,
      nativeHash: stateHash(JSON.parse(exportCurrentCreation(result, catalog))),
    });
  const world = complete({
    seed: "current-world-audit-" + index,
    mode: "world",
    sex: index % 2 ? "female" : "male",
    name: "Ensayo mundial",
  });
  if (world.status === "pending_route") {
    assert.equal(world.reserves, null);
    assert.equal(world.startingCrystals, null);
    pendingWorld++;
  } else {
    assert.equal(world.status, "complete");
    implementedWorld++;
  }
}
const suffix = auditVersion === currentCreationVersion ? "v3" : "v4";
const frozen =
  "packages/engine/tests/fixtures/current-creation-" + suffix + ".json";
const fixture = {
  creationVersion: auditVersion,
  catalogVersion: catalog.catalogVersion,
  catalogHash: stateHash(catalog),
  vectors,
};
if (process.argv.includes("--freeze")) {
  assert.ok(
    !existsSync(frozen),
    "La referencia ya existe; no se sobrescribe una versión congelada",
  );
  writeFileSync(frozen, JSON.stringify(fixture, null, 2) + "\n");
} else
  assert.deepEqual(
    fixture,
    JSON.parse(readFileSync(frozen, "utf8")),
    "Cambió la referencia vigente; no sobrescribir sin nueva versión y justificación",
  );
writeFileSync(
  "reports/current-creation-audit-" + suffix + ".json",
  JSON.stringify(
    {
      schemaVersion: 3,
      creationVersion: auditVersion,
      rulesVersion: catalog.rulesVersion,
      catalogVersion: catalog.catalogVersion,
      catalogHash: stateHash(catalog),
      rngVersion,
      seedNamespace: currentCreationVersion,
      samples,
      firstHash,
      lastHash,
      counts,
      traits,
      world: { samples, pendingWorld, implementedWorld },
      errors: 0,
      protocol:
        "Semillas current-creation-audit-{i}; localidad i%3; sexo declarado i%2, no regla de sorteo; decisiones de ensayo explícitas. Semillas mundiales current-world-audit-{i}; se conservan rutas pendientes.",
      scope:
        "Consistencia y cobertura de generación, no balance ni nuevas probabilidades; borradores no acuñan inventario ni cristales en un perfil real.",
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `${samples} creaciones vigentes y ${samples} rutas mundiales verificadas; tres referencias congeladas.`,
);
