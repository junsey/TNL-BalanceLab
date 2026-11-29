import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { creationCatalogData } from "../packages/fixtures/src/creation-catalog.ts";

// Offline transcription from native Docs extracts already reviewed in this task.
// It never reads/writes a Google document or executes its contents.
const folder = process.argv[2];
assert.ok(folder, "Indicá la carpeta de extracciones nativas verificadas");
const extract = (key: string) => {
  const file = JSON.parse(readFileSync(join(folder, key + ".json"), "utf8"));
  assert.ok(file.document.revisionId && file.content);
  return {
    revision: file.document.revisionId as string,
    lines: (file.content as string)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  };
};
const skillSource = extract("skills"),
  originSource = extract("origins");
const obsolete = new Set([
  "fuerza_bruta",
  "coordinacion",
  "sentidos",
  "raciocinio",
  "impresion",
]);
const originalSkills = creationCatalogData.skills.filter(
  (skill) => !obsolete.has(skill.id),
);
const attributes = {
  Fuerza: "strength",
  Destreza: "dexterity",
  Percepción: "perception",
  Voluntad: "will",
  Conocimiento: "knowledge",
  Presencia: "presence",
} as const;
const skills: {
  id: string;
  label: string;
  attribute: string;
  trained: boolean;
  memory: boolean;
  specialized: boolean;
  seer: boolean;
  description: string;
  sourceSection: string;
}[] = [];
let attribute = "",
  faculties = false,
  selected: (typeof skills)[number] | null = null;
assert.ok(
  skillSource.lines.includes("Todas las Facultades son Entrenadas y Memoria."),
);
for (const line of skillSource.lines.slice(
  skillSource.lines.indexOf("Lista de Habilidades") + 1,
)) {
  if (line in attributes) {
    attribute = attributes[line as keyof typeof attributes];
    selected = null;
    continue;
  }
  if (line === "Facultades del Seer") {
    faculties = true;
    selected = null;
    continue;
  }
  const label = line.replace(/ \([^)]*\)$/, "");
  const original = originalSkills.find((skill) => skill.label === label);
  if (original) {
    assert.equal(original.seer, faculties, "Cabecera de Facultad inesperada");
    const facultyAttribute = line.match(/\((Percepción|Voluntad)\)$/)?.[1];
    const associated: string = faculties
      ? attributes[facultyAttribute as keyof typeof attributes]
      : attribute;
    assert.ok(associated, "Atributo de fuente ausente: " + label);
    selected = {
      id: original.id,
      label,
      attribute: associated,
      trained: faculties || /\(Entrenada(?:,|\))/.test(line),
      memory: faculties || /\([^)]*Memoria\)/.test(line),
      specialized: original.specialized,
      seer: faculties,
      description: "",
      sourceSection: "Lista de Habilidades / " + line,
    };
    skills.push(selected);
  } else if (selected)
    selected.description += (selected.description ? "\n" : "") + line;
}
assert.equal(skills.length, 52);
assert.equal(new Set(skills.map((skill) => skill.id)).size, 52);
assert.ok(skills.every((skill) => skill.description.length > 10));

const lines = originSource.lines;
const positions = creationCatalogData.archetypes
  .map((archetype) => ({
    id: archetype.id,
    label: archetype.label,
    index: lines.lastIndexOf(archetype.label),
  }))
  .sort((a, b) => a.index - b.index);
assert.ok(positions.every((position) => position.index >= 0));
const counts: Record<string, number> = { dos: 2, tres: 3, cuatro: 4 };
const archetypes = positions.map((position, index) => {
  const body = lines.slice(
    position.index + 1,
    positions[index + 1]?.index ?? lines.length,
  );
  const possessionsIndex = body.indexOf("Posesiones preciadas");
  assert.ok(possessionsIndex > 0, position.label + ": faltan posesiones");
  const rules = body.slice(0, possessionsIndex),
    possessions = body
      .slice(possessionsIndex + 1)
      .filter(
        (line) => !line.startsWith("Comienzas con las siguientes posesiones"),
      );
  const training = rules.flatMap((line) => {
    const match = /^(.+?):\s*(\d+d\d+(?:\s*\+\s*\d+)?)\.?\s*$/i.exec(line);
    if (!match) return [];
    const label = match[1]!.replace(
      / \(especialización distinta de[^)]*\)/,
      "",
    );
    return [
      {
        skillLabel: label,
        formula: match[2]!.replaceAll(/\s/g, "").toLowerCase(),
      },
    ];
  });
  assert.ok(training.length >= 4, position.label + ": faltan concesiones");
  const extra =
    /Elige (dos|tres|cuatro|\d+) habilidades adicionales y obtén (\d+d\d+(?:\+\d+)?)/i.exec(
      rules.join("\n"),
    );
  const cash = /^Ahorros por ([\d.]+) Fichas doradas\.?$/i.exec(
    possessions.find((line) => line.startsWith("Ahorros por ")) ?? "",
  );
  assert.ok(
    cash,
    position.label + ": Fichas líquidas sin transcripción inequívoca",
  );
  return {
    id: position.id,
    label: position.label,
    training,
    additionalSkills: extra
      ? {
          count: counts[extra[1]!.toLowerCase()] ?? Number(extra[1]),
          formula: extra[2]!.toLowerCase(),
        }
      : null,
    rulesText: rules.join("\n"),
    possessionsText: possessions
      .map((line) => (line.startsWith("Si eres ") ? line : "* " + line))
      .join("\n"),
    initialGoldTokens: Number(cash[1]!.replaceAll(".", "")),
  };
});
assert.equal(archetypes.length, 23);
const socialOrigins = creationCatalogData.socialOrigins.map((origin) => {
  const paragraph = lines.find((line) =>
    new RegExp(
      `^0?${origin.min}[–-]${origin.max}: ${origin.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.`,
    ).test(line),
  );
  assert.ok(paragraph, "Origen social sin párrafo exacto: " + origin.id);
  return {
    id: origin.id,
    description: paragraph,
    attributeCategories: Object.fromEntries(
      Object.entries(origin.attributeCategories).map(([key, category]) => [
        key,
        category === "slightly_favored"
          ? "normal"
          : category === "slightly_harmed"
            ? "harmed"
            : category,
      ]),
    ),
  };
});
const cities = creationCatalogData.cities
  .filter((city) =>
    creationCatalogData.coverage.completeCityIds.includes(city.id),
  )
  .map((city) => {
    const heading = lines.findIndex((line) =>
      line.includes(" | " + city.label),
    );
    assert.ok(heading >= 0, "Ciudad no encontrada: " + city.label);
    const end = lines.indexOf("Origen Social", heading);
    assert.ok(end > heading);
    return {
      id: city.id,
      description: lines.slice(heading + 1, end).join("\n"),
    };
  });
const data = {
  revisions: { skills: skillSource.revision, origins: originSource.revision },
  skills,
  archetypes,
  socialOrigins,
  cities,
};
writeFileSync(
  "packages/fixtures/src/current-creation-source.ts",
  "// Native Docs transcription; see docs/playtest-v2-progress.md. No generated lore.\nexport const currentCreationSource = " +
    JSON.stringify(data, null, 2) +
    " as const;\n",
);
console.log(
  "Transcripción:52 habilidades,23 Arquetipos,10 orígenes y3 ciudades. Revisar antes de publicar.",
);
