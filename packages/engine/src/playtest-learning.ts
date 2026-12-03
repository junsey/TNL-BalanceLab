import { z } from "zod";
import { learningSelection, learnCurrentSkill } from "./current-learning.ts";
import type { CreationCatalog } from "./creation-catalog.ts";
import {
  findOwnedCharacter,
  requirePlaytestRest,
  retryPlaytestOperation,
  PlaytestConflict,
  playtestOperation,
  type PlaytestProfile,
} from "./playtest-profile.ts";
import { stateHash } from "./state.ts";
import { seedRng } from "./rng.ts";
export const learningRequest = learningSelection.extend({
  operationId: z.uuid(),
  characterId: z.uuid(),
  expectedRevision: z.number().int().positive().safe(),
});
export function learnPlaytestSkill(
  profile: PlaytestProfile,
  raw: z.input<typeof learningRequest>,
  catalog: CreationCatalog,
  context: { seed: string; now: string },
) {
  const request = learningRequest.parse(raw),
    requestHash = stateHash({ operationKind: "learning", ...request });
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
  const result = learnCurrentSkill(
    character.progression,
    {
      catalogId: request.catalogId,
      specialization: request.specialization,
      crystals: request.crystals,
    },
    catalog,
    seedRng(context.seed),
  );
  character.progression = result.character;
  character.revision++;
  character.updatedAt = context.now;
  profile.revision++;
  const operation = playtestOperation.parse({
    id: request.operationId,
    characterId: character.id,
    kind: "learning",
    requestHash,
    seed: context.seed,
    result: JSON.parse(JSON.stringify(result)),
    createdAt: context.now,
  });
  profile.operations.push(operation);
  return operation;
}
