import { z } from "zod";
import { characterV2 } from "../../schemas/src/index.ts";
import {
  currentHumanSheet,
  currentResources,
  currentAttributeKeys,
  humanAttribute,
  type CurrentResources,
} from "../../schemas/src/current-rules.ts";
import {
  currentRulesVersion,
  currentCalculationVersion,
  deriveHumanReserves,
  currentEngineVersion,
} from "./current-rules.ts";
import { rngVersion } from "./rng.ts";
import { stateHash, canonicalJson } from "./state.ts";

const originalSchema = z.strictObject({
  document: z.json(),
  resources: currentResources.nullable(),
});
const reportSchema = z.strictObject({
  format: z.literal("tnl-current-attribute-migration"),
  version: z.literal(1),
  status: z.enum(["migrated", "review", "current"]),
  original: originalSchema,
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  document: currentHumanSheet.nullable(),
  resources: currentResources.nullable(),
  changes: z.array(
    z.strictObject({
      attribute: z.enum(currentAttributeKeys),
      before: z.number(),
      after: z.number(),
    }),
  ),
  issues: z.array(z.string()),
  resultHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export type CurrentMigration = z.infer<typeof reportSchema>;

function validateCurrentReserves(
  document: z.infer<typeof currentHumanSheet>,
  resources: CurrentResources | null,
) {
  if (resources === null) return null;
  const result = currentResources.parse(resources),
    maxima = deriveHumanReserves(document.attributes);
  if (
    result.healthMax !== maxima.healthMax ||
    result.mentalHealthMax !== maxima.mentalHealthMax ||
    result.vigorMax !== maxima.vigorMax
  )
    throw new RangeError(
      "Las reservas no corresponden a los Atributos de la ficha",
    );
  return result;
}

/** Preserve lost points, including negative Health; never silently heal on conversion. */
export function preserveResourceDeficits(
  previous: CurrentResources,
  maximum: Pick<CurrentResources, "healthMax" | "mentalHealthMax" | "vigorMax">,
): CurrentResources {
  const r = currentResources.parse(previous);
  return currentResources.parse({
    ...maximum,
    health: maximum.healthMax - (r.healthMax - r.health),
    mentalHealth:
      maximum.mentalHealthMax - (r.mentalHealthMax - r.mentalHealth),
    vigor: maximum.vigorMax - (r.vigorMax - r.vigor),
  });
}
export function inspectCurrentMigration(input: unknown) {
  const report = reportSchema.parse(input);
  const { resultHash, ...payload } = report;
  if (
    stateHash(report.original) !== report.sourceHash ||
    stateHash(payload) !== resultHash
  )
    throw new RangeError("Integridad de migración inválida");
  if (
    (report.status === "review") !== (report.document === null) ||
    (report.status === "review") !== report.issues.length > 0
  )
    throw new RangeError("Estado de migración incoherente");
  const expected = buildCurrentMigration(
    report.original.document,
    report.original.resources,
  );
  if (expected.resultHash !== report.resultHash)
    throw new RangeError("La conversión no coincide con el documento original");
  return report;
}

/** Only schema2/core03-sheet-v1 proves the old percentage scale. Magnitude never does. */
export function migrateCurrentHuman(
  input: unknown,
  resources: CurrentResources | null = null,
): CurrentMigration {
  if (
    typeof input === "object" &&
    input !== null &&
    "format" in input &&
    input.format === "tnl-current-attribute-migration"
  ) {
    if (resources !== null)
      throw new RangeError("La migración ya incluye sus reservas originales");
    return inspectCurrentMigration(input);
  }
  return buildCurrentMigration(input, resources);
}
function buildCurrentMigration(
  input: unknown,
  resources: CurrentResources | null,
): CurrentMigration {
  const original = originalSchema.parse({ document: input, resources });
  const current = currentHumanSheet.safeParse(input);
  const previous = characterV2.safeParse(input);
  let document: z.infer<typeof currentHumanSheet> | null = null;
  let nextResources: CurrentResources | null = null;
  const changes: CurrentMigration["changes"] = [],
    issues: string[] = [];
  let status: CurrentMigration["status"] = "review";
  if (current.success) {
    try {
      nextResources = validateCurrentReserves(current.data, original.resources);
      document = current.data;
      status = "current";
    } catch {
      issues.push(
        "Reservas de ficha actual incompatibles con sus Atributos; revisión manual",
      );
    }
  } else if (!previous.success) {
    issues.push(
      "Versión/escala desconocida o documento inválido: requiere revisión manual",
    );
  } else {
    const old = previous.data,
      attributes = { ...old.attributes };
    for (const attribute of currentAttributeKeys) {
      const converted = Math.floor((old.attributes[attribute] - 2) / 2 + 0.5);
      if (!humanAttribute.safeParse(converted).success)
        issues.push("Conversión fuera del rango humano: " + attribute);
      attributes[attribute] = converted;
      changes.push({
        attribute,
        before: old.attributes[attribute],
        after: converted,
      });
    }
    if (!issues.length) {
      const proposed = currentHumanSheet.safeParse({
        schemaVersion: 3,
        rulesVersion: currentRulesVersion,
        calculationVersion: currentCalculationVersion,
        catalogVersion: old.catalogVersion,
        id: old.id,
        revision: old.revision,
        name: old.name,
        attributes,
        training: old.training,
        mastery: old.mastery,
        weaponId: old.weaponId,
        armorId: old.armorId,
        shieldId: old.shieldId,
        source: old.source,
        naturalResistance: old.naturalResistance ?? null,
        resistanceSource:
          old.naturalResistance === undefined ? null : old.source,
      });
      if (!proposed.success)
        issues.push(
          "Ficha convertida requiere revisar procedencia de Resistencia o validación",
        );
      else {
        try {
          nextResources = original.resources
            ? preserveResourceDeficits(
                original.resources,
                deriveHumanReserves(attributes),
              )
            : null;
          document = proposed.data;
          status = "migrated";
        } catch {
          issues.push(
            "Déficit de reservas incompatible con los máximos nuevos; revisión sin recortar ni curar",
          );
        }
      }
    }
  }
  const payload = {
    format: "tnl-current-attribute-migration" as const,
    version: 1 as const,
    status,
    original,
    sourceHash: stateHash(original),
    document,
    resources: nextResources,
    changes,
    issues,
  };
  return reportSchema.parse({
    ...payload,
    resultHash: stateHash(payload),
  });
}

const nativeSchema = z.strictObject({
  format: z.literal("tnl-current-character"),
  version: z.literal(1),
  engineVersion: z.literal(currentEngineVersion),
  rngVersion: z.literal(rngVersion),
  document: currentHumanSheet,
  resources: currentResources.nullable(),
  migration: reportSchema.nullable(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export function exportCurrentCharacter(
  document: unknown,
  resources: CurrentResources | null = null,
  migration: CurrentMigration | null = null,
) {
  const card = currentHumanSheet.parse(document);
  const report = migration ? inspectCurrentMigration(migration) : null;
  if (
    report &&
    (!report.document || stateHash(report.document) !== stateHash(card))
  )
    throw new RangeError("El informe no pertenece a esta ficha");
  const payload = {
    format: "tnl-current-character" as const,
    version: 1 as const,
    engineVersion: currentEngineVersion,
    rngVersion,
    document: card,
    resources: validateCurrentReserves(card, resources),
    migration: report,
  };
  return canonicalJson({ ...payload, sha256: stateHash(payload) });
}
export function importCurrentCharacter(text: string) {
  const record = nativeSchema.parse(JSON.parse(text)),
    { sha256, ...payload } = record;
  if (stateHash(payload) !== sha256)
    throw new RangeError("Hash de ficha inválido");
  validateCurrentReserves(record.document, record.resources);
  if (record.migration) {
    const migration = inspectCurrentMigration(record.migration);
    if (
      !migration.document ||
      stateHash(migration.document) !== stateHash(record.document)
    )
      throw new RangeError("Migración ajena a la ficha");
  }
  return record;
}
