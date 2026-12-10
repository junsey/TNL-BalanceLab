import { z } from "zod";
import {
  playtestRewardReceipt,
  playtestRewardVersion,
} from "./playtest-rewards.ts";
import {
  progressionCharacter,
  improvementSelection,
  improveCurrentCharacter,
} from "./current-progression.ts";
import {
  currentRulesVersion,
  currentCalculationVersion,
  currentEngineVersion,
  deriveHumanReserves,
  attributeBonus,
  skillCapacity,
  capacityThresholds,
} from "./current-rules.ts";
import {
  exportCurrentCreation,
  type CurrentCreationResult,
} from "./current-creation.ts";
import type { CreationCatalog } from "./creation-catalog.ts";
import { catalogProgression } from "./current-learning.ts";
import { seedRng } from "./rng.ts";
import { stateHash } from "./state.ts";
import { coliseumAttempt } from "./coliseum-waves.ts";

const id = z.uuid();
const revision = z.number().int().positive().safe();
const count = z.number().int().nonnegative().safe();
export const playtestInventoryItem = z.strictObject({
  id,
  catalogId: z.string().nullable(),
  label: z.string().min(1),
  kind: z.enum([
    "possession",
    "weapon",
    "armor",
    "shield",
    "consumable",
    "device",
    "accessory",
  ]),
  quantity: count.min(1),
  source: z.enum(["origin", "bench", "purchase"]),
  durability: count.nullable(),
  durabilityMax: count.nullable(),
  energy: count.nullable(),
  energyMax: count.nullable(),
  initialQuantity: count.min(1),
});
export const playtestEquipment = z.strictObject({
  device: id.nullable().optional(),
  accessory: id.nullable().optional(),
  mainHand: id.nullable(),
  offHand: id.nullable(),
  armor: id.nullable(),
});
export const ownedPlaytestCharacter = z.strictObject({
  id,
  ownerId: id,
  revision,
  name: z.string().min(1).max(120),
  creationOperationId: id,
  creationHash: z.string().length(64),
  nativeCreation: z.string().min(1),
  source: z.strictObject({
    cityId: z.string(),
    socialOriginId: z.string(),
    archetypeId: z.string(),
    traits: z.array(z.string()),
  }),
  schemaVersion: z.literal(1),
  rulesVersion: z.literal(currentRulesVersion),
  calculationVersion: z.literal(currentCalculationVersion),
  catalogVersion: z.string().min(1),
  engineVersion: z.literal(currentEngineVersion),
  progression: progressionCharacter,
  goldTokens: count,
  inventory: z.array(playtestInventoryItem),
  equipment: playtestEquipment,
  completedLevels: z
    .array(z.number().int().min(1).max(5))
    .max(5)
    .refine((v) => new Set(v).size === v.length),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type OwnedPlaytestCharacter = z.infer<typeof ownedPlaytestCharacter>;
export const improvementRequest = improvementSelection.extend({
  characterId: id,
  expectedRevision: revision,
  operationId: id,
});
export const playtestOperation = z.strictObject({
  id,
  characterId: id,
  kind: z.enum([
    "creation",
    "improvement",
    "encounter",
    "equipment",
    "selection",
    "learning",
    "purchase",
    "sale",
  ]),
  requestHash: z.string().length(64),
  seed: z.string().min(1),
  result: z.json(),
  createdAt: z.iso.datetime(),
});
export const playtestEncounter = z.strictObject({
  waves: coliseumAttempt.optional(),
  rewardPolicy: z.literal(playtestRewardVersion).optional(),
  reward: playtestRewardReceipt.optional(),
  id,
  ownerId: id,
  characterId: id,
  kind: z.enum(["random", "coliseum"]),
  level: z.number().int().min(1).max(5).nullable(),
  initialSnapshot: z.json(),
  versions: z.json(),
  seed: z.string().min(1),
  state: z.json(),
  revision,
  events: z.array(z.json()),
  outcome: z.string().nullable(),
  finalSnapshot: z.json().nullable(),
  finalizedAt: z.iso.datetime().nullable(),
  restoredAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export const playtestProfile = z
  .strictObject({
    schemaVersion: z.literal(1),
    id,
    revision,
    activeCharacterId: id.nullable(),
    activeEncounterId: id.nullable(),
    characters: z.array(ownedPlaytestCharacter).max(50),
    operations: z.array(playtestOperation),
    encounters: z.array(playtestEncounter),
  })
  .superRefine((p, ctx) => {
    if (
      new Set(p.characters.map((c) => c.id)).size !== p.characters.length ||
      new Set(p.operations.map((o) => o.id)).size !== p.operations.length ||
      new Set(p.encounters.map((e) => e.id)).size !== p.encounters.length
    )
      ctx.addIssue({ code: "custom", message: "Identificadores duplicados" });
    if (
      p.characters.some((c) => c.ownerId !== p.id) ||
      p.operations.some(
        (o) => !p.characters.some((c) => c.id === o.characterId),
      ) ||
      p.encounters.some(
        (e) =>
          e.ownerId !== p.id ||
          !p.characters.some((c) => c.id === e.characterId),
      )
    )
      ctx.addIssue({ code: "custom", message: "Propiedad inválida" });
    for (const c of p.characters) {
      if (
        new Set(c.inventory.map((i) => i.id)).size !== c.inventory.length ||
        new Set(c.progression.skills.map((s) => s.id)).size !==
          c.progression.skills.length
      )
        ctx.addIssue({
          code: "custom",
          message: "Instancias o habilidades duplicadas",
        });
      for (const equipped of Object.values(c.equipment))
        if (equipped && !c.inventory.some((i) => i.id === equipped))
          ctx.addIssue({ code: "custom", message: "Equipo no poseído" });
      for (const item of c.inventory)
        if (
          (item.durability !== null &&
            (item.durabilityMax === null ||
              item.durability > item.durabilityMax)) ||
          (item.energy !== null &&
            (item.energyMax === null || item.energy > item.energyMax))
        )
          ctx.addIssue({
            code: "custom",
            message: "Reserva de objeto inválida",
          });
    }
    if (
      p.activeCharacterId &&
      !p.characters.some((c) => c.id === p.activeCharacterId)
    )
      ctx.addIssue({ code: "custom", message: "Personaje activo inexistente" });
    const active = p.encounters.filter((e) => e.finalizedAt === null);
    if (
      active.length > 1 ||
      (active[0]?.id ?? null) !== p.activeEncounterId ||
      (active[0] && active[0].characterId !== p.activeCharacterId)
    )
      ctx.addIssue({
        code: "custom",
        message: "Encuentro activo inconsistente",
      });
  });
export type PlaytestProfile = z.infer<typeof playtestProfile>;
export function emptyPlaytestProfile(ownerId: string): PlaytestProfile {
  return playtestProfile.parse({
    schemaVersion: 1,
    id: ownerId,
    revision: 1,
    activeCharacterId: null,
    activeEncounterId: null,
    characters: [],
    operations: [],
    encounters: [],
  });
}
export class PlaytestConflict extends Error {}
export function requirePlaytestRest(profile: PlaytestProfile) {
  if (profile.activeEncounterId)
    throw new PlaytestConflict("Reanudá o abandoná el encuentro activo");
}
export function findOwnedCharacter(
  profile: PlaytestProfile,
  characterId: string,
) {
  const character = profile.characters.find(
    (c) => c.id === characterId && c.ownerId === profile.id,
  );
  if (!character) throw new RangeError("Personaje no encontrado");
  return character;
}
export function retryPlaytestOperation(
  profile: PlaytestProfile,
  operationId: string,
  requestHash: string,
) {
  const previous = profile.operations.find((o) => o.id === operationId);
  if (previous && previous.requestHash !== requestHash)
    throw new PlaytestConflict(
      "El ID de operación ya corresponde a otra solicitud",
    );
  return previous;
}
/** IDs/time/seed come exclusively from the server transaction. No reward is granted by a draft. */
export function confirmPlaytestCreation(
  profile: PlaytestProfile,
  result: CurrentCreationResult,
  catalog: CreationCatalog,
  context: {
    operationId: string;
    characterId: string;
    itemIds: string[];
    now: string;
    seed: string;
  },
) {
  const requestHash = stateHash({
    kind: "creation",
    input: result.input,
    catalogVersion: catalog.catalogVersion,
  });
  const prior = retryPlaytestOperation(
    profile,
    context.operationId,
    requestHash,
  );
  if (prior) return prior;
  requirePlaytestRest(profile);
  if (profile.characters.length >= 50)
    throw new RangeError("Límite de personajes alcanzado");
  const nativeCreation = exportCurrentCreation(result, catalog);
  const attrs = result.attributes;
  const character = ownedPlaytestCharacter.parse({
    id: context.characterId,
    ownerId: profile.id,
    revision: 1,
    name: result.input.name,
    creationOperationId: context.operationId,
    creationHash: stateHash(result),
    nativeCreation,
    source: {
      cityId: result.route.cityId,
      socialOriginId: result.route.socialOriginId,
      archetypeId: result.route.archetypeId,
      traits: result.traits,
    },
    schemaVersion: 1,
    rulesVersion: currentRulesVersion,
    calculationVersion: currentCalculationVersion,
    engineVersion: currentEngineVersion,
    catalogVersion: catalog.catalogVersion,
    progression: {
      attributes: attrs,
      isSeer: result.traits.includes("seer"),
      crystals: result.startingCrystals,
      skills: result.skills.map((s) => {
        const definition = catalog.skills.find((d) => d.id === s.catalogId);
        if (!definition) throw new RangeError("Habilidad sin catálogo");
        return {
          id: s.id,
          catalogId: s.catalogId,
          label: s.label,
          attribute: s.attribute,
          training: s.training,
          trained: definition.trained,
          seer: definition.seer,
          specialized: s.specialized,
        };
      }),
    },
    goldTokens: result.initialGoldTokens ?? 0,
    inventory: result.possessions
      .filter((p) => !/^Ahorros por /i.test(p.text))
      .map((p, index) => ({
        id: context.itemIds[index],
        catalogId: null,
        label: p.text,
        kind: "possession",
        quantity: 1,
        initialQuantity: 1,
        source: "origin",
        durability: null,
        durabilityMax: null,
        energy: null,
        energyMax: null,
      })),
    equipment: { mainHand: null, offHand: null, armor: null },
    completedLevels: [],
    createdAt: context.now,
    updatedAt: context.now,
  });
  profile.characters.push(character);
  profile.activeCharacterId = character.id;
  profile.revision++;
  const operation = playtestOperation.parse({
    id: context.operationId,
    characterId: character.id,
    kind: "creation",
    requestHash,
    seed: context.seed,
    result: {
      characterId: character.id,
      grantedCrystals: character.progression.crystals,
    },
    createdAt: context.now,
  });
  profile.operations.push(operation);
  return operation;
}
export function improvePlaytestCharacter(
  profile: PlaytestProfile,
  raw: z.input<typeof improvementRequest>,
  context: { seed: string; now: string },
  catalog?: CreationCatalog,
) {
  const request = improvementRequest.parse(raw),
    requestHash = stateHash({ operationKind: "improvement", ...request });
  const previous = retryPlaytestOperation(
    profile,
    request.operationId,
    requestHash,
  );
  if (previous) return previous;
  requirePlaytestRest(profile);
  const character = findOwnedCharacter(profile, request.characterId);
  if (character.revision !== request.expectedRevision)
    throw new PlaytestConflict("El personaje cambió; recargá su ficha");
  const result = improveCurrentCharacter(
    catalog
      ? catalogProgression(character.progression, catalog)
      : character.progression,
    {
      kind: request.kind,
      targetId: request.targetId,
      crystals: request.crystals,
    },
    seedRng(context.seed),
  );
  character.progression = result.character;
  character.revision++;
  character.updatedAt = context.now;
  profile.revision++;
  const operation = playtestOperation.parse({
    id: request.operationId,
    characterId: character.id,
    kind: "improvement",
    requestHash,
    seed: context.seed,
    result: JSON.parse(
      JSON.stringify({ ...result, characterRevision: character.revision }),
    ),
    createdAt: context.now,
  });
  profile.operations.push(operation);
  return operation;
}
export function selectPlaytestCharacter(
  profile: PlaytestProfile,
  characterId: string,
  expectedRevision: number,
) {
  requirePlaytestRest(profile);
  findOwnedCharacter(profile, characterId);
  if (profile.revision !== expectedRevision)
    throw new PlaytestConflict("El perfil cambió; recargalo");
  profile.activeCharacterId = characterId;
  profile.revision++;
}
export function playtestCatalogCharacterView(
  raw: OwnedPlaytestCharacter,
  catalog: CreationCatalog,
) {
  return playtestCharacterView({
    ...raw,
    progression: catalogProgression(raw.progression, catalog),
  });
}
export function playtestCharacterView(character: OwnedPlaytestCharacter) {
  const max = deriveHumanReserves(character.progression.attributes);
  return {
    ...character,
    bonuses: Object.fromEntries(
      Object.entries(character.progression.attributes).map(([key, value]) => [
        key,
        attributeBonus(value),
      ]),
    ),
    skills: character.progression.skills.map((skill) => ({
      ...skill,
      ...capacityThresholds(
        skillCapacity(
          character.progression.attributes[skill.attribute],
          skill.training,
        ),
      ),
    })),
    resources: {
      health: max.healthMax,
      mentalHealth: max.mentalHealthMax,
      vigor: max.vigorMax,
      ...max,
    },
  };
}
export function selectPlaytestCharacterOperation(
  profile: PlaytestProfile,
  request: {
    operationId: string;
    characterId: string;
    expectedRevision: number;
  },
  now: string,
) {
  const parsed = z
      .strictObject({
        operationId: id,
        characterId: id,
        expectedRevision: revision,
      })
      .parse(request),
    hash = stateHash({ operationKind: "select", ...parsed });
  const prior = retryPlaytestOperation(profile, parsed.operationId, hash);
  if (prior) return prior;
  selectPlaytestCharacter(profile, parsed.characterId, parsed.expectedRevision);
  const operation = playtestOperation.parse({
    id: parsed.operationId,
    characterId: parsed.characterId,
    kind: "selection",
    requestHash: hash,
    seed: "no-rng",
    createdAt: now,
    result: {
      activeCharacterId: profile.activeCharacterId,
      revision: profile.revision,
    },
  });
  profile.operations.push(operation);
  return operation;
}
