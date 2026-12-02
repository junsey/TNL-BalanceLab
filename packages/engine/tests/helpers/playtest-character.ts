import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { currentCreationCatalogData as catalog } from "../../../fixtures/src/current-creation-catalog.ts";
import {
  generateCurrentCharacter,
  currentCreationInputSchema,
} from "../../src/current-creation.ts";
import { currentAttributeGeneration } from "../../src/current-rules.ts";
import {
  emptyPlaytestProfile,
  confirmPlaytestCreation,
} from "../../src/playtest-profile.ts";
import {
  recognizePlaytestPossessions,
  equipPlaytestCharacter,
} from "../../src/playtest-equipment.ts";
import { playtestEquipmentCatalog } from "../../../fixtures/src/playtest-equipment.ts";
const now = "2026-11-29T14:00:00.000Z";
export function watchmanPlaytestFixture(name = "Watchman de ensayo") {
  const origin = catalog.socialOrigins.find(
    (o) =>
      o.archetypeTableId === "augyre_siege_arquetipos_de_veteranos_de_la_tower",
  )!;
  let input = currentCreationInputSchema.parse({
    seed: "playtest-watchman-fixture",
    name,
    mode: "manual",
    sex: "male",
    cityId: origin.cityId,
    socialOriginId: origin.id,
    archetypeId: "watchman",
    attributes: Object.fromEntries(
      Object.entries(origin.attributeCategories).map(([key, value]) => [
        key,
        currentAttributeGeneration[
          value as keyof typeof currentAttributeGeneration
        ].min,
      ]),
    ),
  });
  let created = generateCurrentCharacter(input, catalog);
  for (let i = 0; i < 12 && created.status === "needs_decisions"; i++) {
    const choices = structuredClone(input.choices);
    for (const request of created.requests) {
      if (request.key === "additionalSkills")
        choices.additionalSkills = request.options.slice(0, request.count);
      else if (
        request.key === "originFaculties" ||
        request.key === "archetypeFaculties"
      )
        choices[request.key] = request.options
          .filter(
            (id) =>
              ![
                ...choices.originFaculties,
                ...choices.archetypeFaculties,
              ].includes(id),
          )
          .slice(0, request.count);
      else if (
        request.key.startsWith("archetype:") ||
        request.key.startsWith("additional:")
      )
        choices.specializations[request.key] = "Disciplina de ensayo";
      else throw new Error(request.key);
    }
    input = { ...input, choices };
    created = generateCurrentCharacter(input, catalog);
  }
  assert.equal(created.status, "complete");
  const profile = emptyPlaytestProfile(randomUUID());
  confirmPlaytestCreation(profile, created, catalog, {
    operationId: randomUUID(),
    characterId: randomUUID(),
    itemIds: created.possessions.map(() => randomUUID()),
    now,
    seed: "creation",
  });
  const c = profile.characters[0]!,
    diskos = c.inventory.find((i) => i.label.includes("Diskos de servicio"))!;
  recognizePlaytestPossessions(profile, playtestEquipmentCatalog, now);
  equipPlaytestCharacter(
    profile,
    {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      slot: "mainHand",
      itemId: diskos.id,
    },
    playtestEquipmentCatalog,
    now,
  );
  return profile;
}
