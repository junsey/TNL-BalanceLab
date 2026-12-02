import { z } from "zod";
import {
  currentCreationInputSchema,
  generateCurrentCharacter,
  type CurrentCreationResult,
  playtestCreationVersion,
} from "../../../packages/engine/src/current-creation.ts";
import {
  currentCreationCatalogData as catalog,
  currentCreationCatalogVersion,
} from "../../../packages/fixtures/src/current-creation-catalog.ts";
import { currentCreationVersion } from "../../../packages/engine/src/creation.ts";
import { stateHash } from "../../../packages/engine/src/state.ts";
import type { CreationRequest } from "../../../packages/engine/src/creation.ts";

export const basicCreationSteps = [
  "Procedencia",
  "Origen social",
  "Arquetipo",
  "Atributos",
  "Habilidades",
  "Posesiones",
  "Revisión",
] as const;
const baseInput = currentCreationInputSchema
  .omit({
    choices: true,
    attributes: true,
    areaId: true,
    socialOriginId: true,
    archetypeId: true,
  })
  .extend({
    mode: z.enum(["world", "assisted"]),
    name: z.string().max(120).default(""),
  });
const decisions = z.strictObject({
  specializations: z.record(z.string(), z.string().max(120)),
  originFaculties: z.array(z.string()).max(52),
  archetypeFaculties: z.array(z.string()).max(52),
  additionalSkills: z.array(z.string()).max(52),
});
export const basicCreationDraftSchema = z
  .strictObject({
    version: z.literal(1),
    catalogVersion: z.literal(currentCreationCatalogVersion),
    creationVersion: z.enum([currentCreationVersion, playtestCreationVersion]),
    ownerId: z.uuid(),
    operationId: z.uuid(),
    step: z.number().int().min(0).max(6),
    input: baseInput,
    decisions,
    revealed: z.array(z.number().int().min(0).max(5)).max(6),
    creationHash: z.string().length(64),
  })
  .refine(
    (d) => new Set(d.revealed).size === d.revealed.length,
    "Pasos duplicados",
  );
export type BasicCreationDraft = z.infer<typeof basicCreationDraftSchema>;
export function basicChoiceGroupLabel(group: CreationRequest) {
  return (
    (
      {
        originFaculties: "Facultades de tu origen social",
        archetypeFaculties: "Facultades de tu Arquetipo",
        additionalSkills: "Habilidades adicionales",
      } as Record<string, string>
    )[group.key] ?? group.label
  );
}
type DraftContent = Omit<BasicCreationDraft, "creationHash">;
export function basicCreationPreview(draft: DraftContent) {
  const problems: string[] = [],
    groups = new Map<string, CreationRequest>();
  const choices = {
    specializations: {} as Record<string, string>,
    originFaculties: [] as string[],
    archetypeFaculties: [] as string[],
    additionalSkills: [] as string[],
  };
  let result = generateCurrentCharacter(
    { ...draft.input, choices },
    catalog,
    draft.creationVersion,
  );
  for (const r of result.requests)
    if (r.key.startsWith("archetype:")) groups.set(r.key, r);
  for (const id of draft.decisions.additionalSkills) {
    const skill = catalog.skills.find((s) => s.id === id);
    if (skill?.specialized && !skill.seer)
      groups.set("additional:" + id, {
        key: "additional:" + id,
        label: "Elegí especialización adicional: " + skill.label,
        count: 1,
        options: [],
      });
  }
  for (const [key, value] of Object.entries(draft.decisions.specializations))
    if (value.trim()) {
      const extra =
        key.startsWith("additional:") &&
        draft.decisions.additionalSkills.includes(
          key.slice("additional:".length),
        ) &&
        catalog.skills.some(
          (s) =>
            s.id === key.slice("additional:".length) &&
            s.specialized &&
            !s.seer,
        );
      if (!groups.has(key) && !extra) {
        problems.push("Especialización ajena al Arquetipo");
        continue;
      }
      choices.specializations[key] = value.trim();
    }
  try {
    result = generateCurrentCharacter(
      { ...draft.input, choices },
      catalog,
      draft.creationVersion,
    );
  } catch (e) {
    problems.push(e instanceof Error ? e.message : "Especialización inválida");
    return {
      result,
      groups: [...groups.values()],
      problems,
      input: result.input,
    };
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const r of result.requests) groups.set(r.key, r);
    let applied = false;
    for (const r of result.requests) {
      if (
        r.key !== "originFaculties" &&
        r.key !== "archetypeFaculties" &&
        r.key !== "additionalSkills"
      )
        continue;
      const selected = draft.decisions[r.key];
      if (
        new Set(selected).size !== selected.length ||
        selected.some((id) => !r.options.includes(id))
      ) {
        problems.push("Elegí opciones distintas y permitidas para " + r.label);
        continue;
      }
      if (selected.length !== r.count) continue;
      choices[r.key] = [...selected];
      applied = true;
      break;
    }
    if (!applied) break;
    try {
      result = generateCurrentCharacter(
        { ...draft.input, choices },
        catalog,
        draft.creationVersion,
      );
    } catch (e) {
      problems.push(
        e instanceof Error ? e.message : "Especialización inválida",
      );
      break;
    }
  }
  for (const key of [
    "originFaculties",
    "archetypeFaculties",
    "additionalSkills",
  ] as const)
    if (!groups.has(key) && draft.decisions[key].length)
      problems.push("Esta ruta no concede esa elección");
  return {
    result,
    groups: [...groups.values()],
    problems,
    input: result.input,
  };
}
function seal(draft: DraftContent): BasicCreationDraft {
  return basicCreationDraftSchema.parse({
    ...draft,
    creationHash: stateHash(basicCreationPreview(draft).result),
  });
}
export function newBasicCreationDraft(
  ownerId: string,
  operationId: string,
  seed: string,
): BasicCreationDraft {
  return seal({
    version: 1,
    catalogVersion: currentCreationCatalogVersion,
    creationVersion: playtestCreationVersion,
    ownerId,
    operationId,
    step: 0,
    input: baseInput.parse({ mode: "assisted", seed, name: "" }),
    decisions: {
      specializations: {},
      originFaculties: [],
      archetypeFaculties: [],
      additionalSkills: [],
    },
    revealed: [],
  });
}
export function restoreBasicCreationDraft(raw: string, ownerId: string) {
  const d = basicCreationDraftSchema.parse(JSON.parse(raw));
  if (
    d.ownerId !== ownerId ||
    stateHash(basicCreationPreview(d).result) !== d.creationHash
  )
    throw new RangeError(
      "El borrador no coincide con su perfil, catálogo o decisiones",
    );
  return d.creationVersion === playtestCreationVersion
    ? d
    : seal({ ...d, creationVersion: playtestCreationVersion });
}
export function updateBasicCreationDraft(
  draft: BasicCreationDraft,
  patch: Partial<
    Pick<BasicCreationDraft, "step" | "decisions" | "revealed">
  > & { input?: Partial<BasicCreationDraft["input"]> },
) {
  return seal({
    ...draft,
    ...patch,
    input: baseInput.parse({ ...draft.input, ...patch.input }),
  });
}
export function changeBasicCreationRoute(
  draft: BasicCreationDraft,
  patch: Partial<Pick<BasicCreationDraft["input"], "mode" | "cityId" | "sex">>,
) {
  const input = { ...draft.input, ...patch };
  if (input.mode === "world") delete input.cityId;
  const downstream =
    patch.mode !== undefined || patch.cityId !== undefined ? 0 : 1;
  return seal({
    ...draft,
    input,
    step: downstream,
    revealed: draft.revealed.filter((s) => s < downstream),
    decisions: {
      specializations: {},
      originFaculties: [],
      archetypeFaculties: [],
      additionalSkills: [],
    },
  });
}
export function basicCreationCanContinue(
  draft: BasicCreationDraft,
  preview = basicCreationPreview(draft),
) {
  const { result, problems } = preview;
  if (draft.step === 0)
    return (
      draft.revealed.includes(0) &&
      !!result.route.cityId &&
      catalog.coverage.completeCityIds.includes(result.route.cityId)
    );
  if (draft.step === 1)
    return draft.revealed.includes(1) && !!result.route.socialOriginId;
  if (draft.step === 2)
    return draft.revealed.includes(2) && !!result.route.archetypeId;
  if (draft.step === 3) return draft.revealed.includes(3) && !!result.reserves;
  if (draft.step === 4)
    return (
      draft.revealed.includes(4) &&
      result.status === "complete" &&
      problems.length === 0
    );
  if (draft.step === 5)
    return (
      draft.revealed.includes(5) &&
      result.status === "complete" &&
      problems.length === 0
    );
  return (
    result.status === "complete" &&
    !!draft.input.name.trim() &&
    problems.length === 0
  );
}
export function basicCreationAttributeRoll(
  result: CurrentCreationResult,
  key: string,
) {
  return result.timeline.find((r) => r.key === "attribute:" + key);
}
