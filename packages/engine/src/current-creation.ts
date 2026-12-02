import { z } from "zod";
import {
  creationInputSchema,
  generateCreationWithRules,
  currentCreationVersion,
  type CreationResult,
} from "./creation.ts";
import { parseCreationCatalog } from "./creation-catalog.ts";
import {
  currentRulesVersion,
  capacityThresholds,
  skillCapacity,
} from "./current-rules.ts";
import { startingExperienceCrystals } from "../../schemas/src/current-rules.ts";
import { stateHash, canonicalJson } from "./state.ts";
export const playtestCreationVersion = "core02-creation-v4";
export type CurrentCreationVersion =
  typeof currentCreationVersion | typeof playtestCreationVersion;
/** A commercial valuation is presentation of source dice, never liquid money. */
export function currentCreationPossessionView(
  result: Pick<CurrentCreationResult, "possessions">,
) {
  return result.possessions.map((p) => ({
    ...p,
    rolls: p.rolls.map((r) => {
      const value = r.total * r.multiplier;
      if (!Number.isSafeInteger(value))
        throw new RangeError("Valor de posesión inválido");
      return { ...r, value };
    }),
  }));
}

const currentChoices = creationInputSchema.shape.choices
  .removeDefault()
  .omit({ freePoints: true });
export const currentCreationInputSchema = creationInputSchema.extend({
  name: z.string().trim().max(120).default(""),
  choices: currentChoices.default({
    specializations: {},
    originFaculties: [],
    archetypeFaculties: [],
    additionalSkills: [],
  }),
});
export type CurrentCreationInput = z.input<typeof currentCreationInputSchema>;
export type CurrentCreationResult = Omit<
  CreationResult,
  "schemaVersion" | "input" | "creationVersion"
> & {
  schemaVersion: 3;
  creationVersion: CurrentCreationVersion;
  input: z.infer<typeof currentCreationInputSchema>;
  startingCrystals: z.infer<typeof startingExperienceCrystals> | null;
  initialGoldTokens: number | null;
};

/** Creation describes the initial grant; only server confirmation can mint a character/inventory. */
export function generateCurrentCharacter(
  raw: CurrentCreationInput,
  catalogInput: unknown,
  version: CurrentCreationVersion = playtestCreationVersion,
): CurrentCreationResult {
  const catalog = parseCreationCatalog(catalogInput),
    input = currentCreationInputSchema.parse(raw);
  if (catalog.rulesVersion !== currentRulesVersion)
    throw new RangeError("El catálogo no corresponde al CORE vigente");
  const result = generateCreationWithRules(
    { ...input, choices: { ...input.choices, freePoints: {} } },
    catalog,
    true,
    version === playtestCreationVersion,
  );
  const skills = [...result.skills];
  if (result.reserves)
    for (const skill of catalog.skills) {
      if (
        skill.trained ||
        skill.seer ||
        skills.some((s) => s.catalogId === skill.id)
      )
        continue;
      const attribute = result.attributes[skill.attribute]!;
      skills.push({
        id: skill.id,
        catalogId: skill.id,
        label: skill.label,
        attribute: skill.attribute,
        training: 0,
        origins: [],
        specialized: false,
        ...capacityThresholds(skillCapacity(attribute, 0, "creation")),
      });
    }
  const savings = result.possessions.flatMap((possession) => {
    const match = /^Ahorros por ([\d.]+) Fichas doradas\.?$/i.exec(
      possession.text,
    );
    return match ? [Number(match[1]!.replaceAll(".", ""))] : [];
  });
  if (
    savings.length > 1 ||
    savings.some((value) => !Number.isSafeInteger(value))
  )
    throw new RangeError("Fichas iniciales ambiguas");
  return {
    ...result,
    schemaVersion: 3,
    creationVersion: version,
    input: currentCreationInputSchema.parse({
      ...result.input,
      choices: {
        specializations: result.input.choices.specializations,
        originFaculties: result.input.choices.originFaculties,
        archetypeFaculties: result.input.choices.archetypeFaculties,
        additionalSkills: result.input.choices.additionalSkills,
      },
    }),
    skills,
    startingCrystals:
      result.status === "complete" ? { small: 10, medium: 0, large: 0 } : null,
    initialGoldTokens: savings[0] ?? null,
  };
}

const native = z.strictObject({
  format: z.literal("tnl-current-creation"),
  schemaVersion: z.literal(3),
  catalogHash: z.string().regex(/^[a-f0-9]{64}$/),
  creation: z.json(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export function exportCurrentCreation(
  result: CurrentCreationResult,
  catalogInput: unknown,
) {
  const catalog = parseCreationCatalog(catalogInput);
  if (result.status !== "complete" || !result.input.name)
    throw new RangeError("Completá y nombrá el personaje antes de guardarlo");
  if (
    stateHash(
      generateCurrentCharacter(result.input, catalog, result.creationVersion),
    ) !== stateHash(result)
  )
    throw new RangeError("Ficha no reproducible desde sus decisiones");
  const payload = {
    format: "tnl-current-creation" as const,
    schemaVersion: 3 as const,
    catalogHash: stateHash(catalog),
    creation: result,
  };
  return canonicalJson({ ...payload, sha256: stateHash(payload) });
}
export function importCurrentCreation(text: string, catalogInput: unknown) {
  const record = native.parse(JSON.parse(text)),
    { sha256, ...payload } = record;
  const catalog = parseCreationCatalog(catalogInput);
  if (
    stateHash(payload) !== sha256 ||
    stateHash(catalog) !== record.catalogHash
  )
    throw new RangeError("Hash de ficha o catálogo incompatible");
  const stored = z
    .object({
      schemaVersion: z.literal(3),
      creationVersion: z.enum([
        currentCreationVersion,
        playtestCreationVersion,
      ]),
      rulesVersion: z.literal(currentRulesVersion),
      input: currentCreationInputSchema,
    })
    .parse(record.creation);
  const result = generateCurrentCharacter(
    stored.input,
    catalog,
    stored.creationVersion,
  );
  if (
    result.status !== "complete" ||
    !result.input.name ||
    stateHash(result) !== stateHash(record.creation)
  )
    throw new RangeError(
      "La ficha no coincide con semilla, decisiones y versión",
    );
  return result;
}
