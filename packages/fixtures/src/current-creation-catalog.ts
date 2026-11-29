import { creationCatalogData } from "./creation-catalog.ts";
import { currentCreationSource } from "./current-creation-source.ts";
import { parseCreationCatalog } from "../../engine/src/creation-catalog.ts";
import { currentRulesVersion } from "../../engine/src/current-rules.ts";

export const currentCreationCatalogVersion = "creation-catalog-2026-11-24-v3";
const source = currentCreationSource;
const data = parseCreationCatalog(creationCatalogData);
data.catalogVersion = currentCreationCatalogVersion;
data.rulesVersion = currentRulesVersion;
for (const collection of [
  data.areas,
  data.cities,
  data.socialOrigins,
  data.archetypeTables,
])
  for (const row of collection) row.sourceRevision = source.revisions.origins;
for (const table of data.archetypeTables)
  for (const row of table.rows) row.sourceRevision = source.revisions.origins;
for (const city of data.cities) {
  const native = source.cities.find((row) => row.id === city.id);
  if (native) city.description = native.description;
}
for (const origin of data.socialOrigins) {
  const native = source.socialOrigins.find((row) => row.id === origin.id);
  if (!native)
    throw new Error("Origen sin transcripción vigente: " + origin.id);
  origin.description = native.description;
  origin.attributeCategories = native.attributeCategories;
}
data.skills = source.skills.map((skill) => ({
  ...skill,
  sourceDoc:
    "https://docs.google.com/document/d/1MADQVhqkQG7G-IEky58MYu-04b_HW1MtijLxDOIC3W0/edit",
  sourceRevision: source.revisions.skills,
  status: "CORE_DEFINIDO",
  schemaVersion: 1,
}));
data.archetypes = source.archetypes.map((archetype) => {
  const metadata = {
    sourceDoc:
      "https://docs.google.com/document/d/155OKRQ0wxXLh55RTZHDPq9fF_prjEnZ381QCQHEWjtU/edit",
    sourceSection: "Arquetipos / " + archetype.label,
    sourceRevision: source.revisions.origins,
    status: "CORE_DEFINIDO" as const,
    schemaVersion: 1 as const,
  };
  return {
    id: archetype.id,
    label: archetype.label,
    training: archetype.training.map((training) => ({
      ...training,
      ...metadata,
    })),
    additionalSkills: archetype.additionalSkills,
    rulesText: archetype.rulesText,
    possessionsText: archetype.possessionsText,
    ...metadata,
  };
});
data.notes = [
  "Resistencia natural: generación y progresión pendientes; cualquier valor de ensayo debe identificarse expresamente.",
  "Cada personaje recibe diez Cristales de Experiencia pequeños al finalizar la creación; no se reparten puntos libres.",
  "Las localidades sin desarrollo permanecen pendientes, sin redistribuir probabilidades.",
];
export const currentCreationCatalogData = parseCreationCatalog(data);
