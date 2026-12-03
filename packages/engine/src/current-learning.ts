import { z } from "zod";
import type { CreationCatalog } from "./creation-catalog.ts";
import {
  progressionCharacter,
  progressionSkill,
  experienceCrystalSizes,
  experienceCrystalSides,
  type ProgressionCharacter,
} from "./current-progression.ts";
import { experienceCrystals } from "../../schemas/src/current-rules.ts";
import { skillCapacity } from "./current-rules.ts";
import { rollDie, type Rng } from "./rng.ts";

export const learningVersion = "playtest-learning-v2";
export const minimumLearningTotal = 10;
/** Completed attempts keep their original threshold when reopened. */
export function learningResultMinimum(result: {
  learningVersion?: string;
  minimumTraining?: number;
}) {
  return (
    result.minimumTraining ??
    (result.learningVersion === learningVersion ? minimumLearningTotal : 20)
  );
}
export const learningSelection = z.strictObject({
  catalogId: z.string().min(1).max(160),
  specialization: z.string().max(80).optional(),
  crystals: experienceCrystals,
});
export function normalizedSpecialization(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}
export function catalogProgression(
  raw: ProgressionCharacter,
  catalog: CreationCatalog,
) {
  const character = progressionCharacter.parse(raw);
  for (const d of catalog.skills) {
    if (
      (!d.specialized || d.seer) &&
      (!d.seer || character.isSeer) &&
      !character.skills.some((s) => s.catalogId === d.id)
    )
      character.skills.push(
        progressionSkill.parse({
          id: d.id,
          catalogId: d.id,
          label: d.label,
          attribute: d.attribute,
          training: 0,
          trained: d.trained,
          specialized: d.specialized,
          seer: d.seer,
        }),
      );
  }
  return character;
}
export function learningPreview(
  raw: ProgressionCharacter,
  input: z.input<typeof learningSelection>,
  catalog: CreationCatalog,
) {
  const character = progressionCharacter.parse(raw),
    selection = learningSelection.parse(input),
    definition = catalog.skills.find((d) => d.id === selection.catalogId);
  if (!definition || !definition.trained)
    throw new RangeError("Habilidad Entrenada desconocida");
  if (definition.seer && !character.isSeer)
    throw new RangeError("Requiere condición Seer");
  const name = selection.specialization?.trim().replace(/\s+/g, " ") ?? "";
  const specialized = definition.specialized && !definition.seer;
  if (specialized && (!name || !normalizedSpecialization(name)))
    throw new RangeError("Indicá una especialización válida");
  if (!specialized && name)
    throw new RangeError("Esta habilidad no tiene especializaciones");
  const id =
    definition.id + (specialized ? ":" + normalizedSpecialization(name) : "");
  const existing = character.skills.find((s) =>
    specialized
      ? s.id === id ||
        (s.catalogId === definition.id &&
          normalizedSpecialization(s.label.match(/\((.+)\)/)?.[1] ?? "") ===
            normalizedSpecialization(name))
      : s.catalogId === definition.id,
  );
  if (existing && existing.training > 0)
    throw new RangeError("Habilidad ya aprendida; usá Mejorar");
  const skill =
    existing ??
    progressionSkill.parse({
      id,
      catalogId: definition.id,
      label: definition.label + (specialized ? " (" + name + ")" : ""),
      attribute: definition.attribute,
      training: 0,
      trained: true,
      specialized: definition.specialized,
      seer: definition.seer,
    });
  const minimum = experienceCrystalSizes.reduce(
      (n, s) => n + selection.crystals[s],
      0,
    ),
    maximum = experienceCrystalSizes.reduce(
      (n, s) => n + selection.crystals[s] * experienceCrystalSides[s],
      0,
    );
  const reason =
    minimum > 1000
      ? "Demasiados cristales"
      : experienceCrystalSizes.some(
            (s) => selection.crystals[s] > character.crystals[s],
          )
        ? "Cristales insuficientes"
        : maximum < minimumLearningTotal
          ? `La suma máxima debe alcanzar ${minimumLearningTotal}`
          : "";
  return {
    character,
    selection,
    skill,
    minimum,
    maximum,
    reason,
    canConfirm: !reason,
  };
}
export function learnCurrentSkill(
  raw: ProgressionCharacter,
  selection: z.input<typeof learningSelection>,
  catalog: CreationCatalog,
  rng: Rng,
) {
  const p = learningPreview(raw, selection, catalog);
  if (p.reason) throw new RangeError(p.reason);
  const rolls: {
    size: (typeof experienceCrystalSizes)[number];
    sides: number;
    result: number;
  }[] = [];
  for (const size of experienceCrystalSizes) {
    p.character.crystals[size] -= p.selection.crystals[size];
    for (let i = 0; i < p.selection.crystals[size]; i++) {
      const [result, next] = rollDie(rng, experienceCrystalSides[size]);
      rng = next;
      rolls.push({ size, sides: experienceCrystalSides[size], result });
    }
  }
  const total = rolls.reduce((n, d) => n + d.result, 0),
    success = total >= minimumLearningTotal,
    after = success ? Math.min(100, total) : 0;
  p.skill.training = after;
  const index = p.character.skills.findIndex((s) => s.id === p.skill.id);
  if (index < 0) p.character.skills.push(p.skill);
  else p.character.skills[index] = p.skill;
  return {
    learningVersion,
    minimumTraining: minimumLearningTotal,
    selection: p.selection,
    character: p.character,
    skill: p.skill,
    rolls,
    total,
    success,
    before: 0,
    after,
    capacity: skillCapacity(p.character.attributes[p.skill.attribute], after),
    rng,
  };
}
