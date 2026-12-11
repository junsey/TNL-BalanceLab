import { randomBytes, randomUUID } from "node:crypto";
import {
  purchaseRequest,
  saleRequest,
  tradePlaytest,
} from "../../../../../packages/engine/src/playtest-commerce.ts";
import {
  learningRequest,
  learnPlaytestSkill,
} from "../../../../../packages/engine/src/playtest-learning.ts";
import { z } from "zod";
import {
  currentSession,
  developmentAccess,
  sameOrigin,
} from "../../../lib/session";
import { transactPlaytest } from "../../../lib/playtest-store";
import {
  playtestStorageFailure,
  playtestStorageDiagnostic,
} from "../../../lib/playtest-storage-failure";
import { currentCreationCatalogData } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import { playtestEquipmentCatalog } from "../../../../../packages/fixtures/src/playtest-equipment.ts";
import {
  equipPlaytestRequest,
  equipPlaytestCharacter,
  recognizePlaytestPossessions,
} from "../../../../../packages/engine/src/playtest-equipment.ts";
import {
  coliseumWavesProvider as playtestEncounterProvider,
  waveLevelCatalog as playtestLevelCatalog,
} from "../../../../../packages/fixtures/src/coliseum-wave-provider.ts";
import {
  startPlaytestRequest,
  playtestActionRequest,
  abandonPlaytestRequest,
  startPlaytestEncounter,
  actPlaytestEncounter,
  abandonPlaytestEncounter,
  continueWaveRequest,
  continuePlaytestWave,
} from "../../../../../packages/engine/src/playtest-encounters.ts";
import { restoreTacticalEncounter } from "../../../../../packages/engine/src/tactical.ts";
import {
  currentCreationInputSchema,
  generateCurrentCharacter,
} from "../../../../../packages/engine/src/current-creation.ts";
import {
  confirmPlaytestCreation,
  improvePlaytestCharacter,
  improvementRequest,
  selectPlaytestCharacter,
  PlaytestConflict,
  playtestCatalogCharacterView,
  selectPlaytestCharacterOperation,
} from "../../../../../packages/engine/src/playtest-profile.ts";

const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("continue-wave"),
    request: continueWaveRequest,
  }),
  z.strictObject({ action: z.literal("purchase"), request: purchaseRequest }),
  z.strictObject({ action: z.literal("sale"), request: saleRequest }),
  z.strictObject({
    action: z.literal("create"),
    operationId: z.uuid(),
    input: currentCreationInputSchema,
  }),
  z.strictObject({ action: z.literal("improve"), request: improvementRequest }),
  z.strictObject({ action: z.literal("learn"), request: learningRequest }),
  z.strictObject({ action: z.literal("equip"), request: equipPlaytestRequest }),
  z.strictObject({ action: z.literal("start"), request: startPlaytestRequest }),
  z.strictObject({ action: z.literal("act"), request: playtestActionRequest }),
  z.strictObject({
    action: z.literal("abandon"),
    request: abandonPlaytestRequest,
  }),
  z.strictObject({
    action: z.literal("select"),
    operationId: z.uuid().optional(),
    characterId: z.uuid(),
    expectedRevision: z.number().int().positive().safe(),
  }),
]);
function failure(error: unknown, writing: boolean) {
  if (writing && error instanceof PlaytestConflict)
    return Response.json({ error: error.message }, { status: 409 });
  if (writing && (error instanceof z.ZodError || error instanceof RangeError))
    return Response.json(
      {
        error:
          error instanceof RangeError ? error.message : "Solicitud inválida",
      },
      { status: 400 },
    );
  console.error(
    "Playtest storage unavailable",
    playtestStorageDiagnostic(error),
  );
  return Response.json(playtestStorageFailure(error, writing), { status: 503 });
}
export async function GET() {
  const session = await currentSession();
  if (!session?.profileId)
    return Response.json(
      { error: "Ingresá nuevamente para habilitar tu perfil privado" },
      { status: 401 },
    );
  try {
    const profile = await transactPlaytest(session.profileId, (p) => {
      recognizePlaytestPossessions(
        p,
        playtestEquipmentCatalog,
        new Date().toISOString(),
      );
      return structuredClone(p);
    });
    return Response.json(
      {
        profile,
        characters: profile.characters.map((c) => {
          const view = playtestCatalogCharacterView(
            c,
            currentCreationCatalogData,
          );
          const active = profile.encounters.find(
            (e) => e.id === profile.activeEncounterId && e.characterId === c.id,
          );
          if (active) {
            const f = restoreTacticalEncounter(active.state).actors.find(
              (a) => a.fighter.id === c.id,
            )!.fighter;
            view.resources = {
              health: f.health,
              healthMax: f.healthMax,
              mentalHealth: f.mentalHealth!,
              mentalHealthMax: f.mentalHealthMax!,
              vigor: f.vigor,
              vigorMax: f.vigorMax,
            };
          }
          return view;
        }),
        levels: playtestLevelCatalog,
        catalog: playtestEquipmentCatalog,
        storage: developmentAccess()
          ? "development-memory-bench"
          : "postgresql",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error, false);
  }
}
export async function POST(request: Request) {
  const session = await currentSession();
  if (!session?.profileId)
    return Response.json(
      { error: "Ingresá nuevamente para habilitar tu perfil privado" },
      { status: 401 },
    );
  if (!sameOrigin(request))
    return new Response("Origen no permitido", { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response("Formato inválido", { status: 415 });
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > 65536)
    return new Response("Solicitud inválida", { status: 413 });
  try {
    const action = command.parse(await request.json());
    const now = new Date().toISOString(),
      seed = randomBytes(32).toString("hex");
    const result = await transactPlaytest(session.profileId, (profile) => {
      if (action.action === "purchase" || action.action === "sale")
        return tradePlaytest(
          profile,
          action.action,
          action.request,
          playtestEquipmentCatalog,
          { now, newId: randomUUID },
        );
      if (action.action === "create") {
        const created = generateCurrentCharacter(
          action.input,
          currentCreationCatalogData,
        );
        const confirmation = confirmPlaytestCreation(
          profile,
          created,
          currentCreationCatalogData,
          {
            operationId: action.operationId,
            characterId: randomUUID(),
            itemIds: created.possessions.map(() => randomUUID()),
            now,
            seed,
          },
        );
        recognizePlaytestPossessions(profile, playtestEquipmentCatalog, now);
        return confirmation;
      }
      if (action.action === "improve")
        return improvePlaytestCharacter(
          profile,
          action.request,
          { now, seed },
          currentCreationCatalogData,
        );
      if (action.action === "learn")
        return learnPlaytestSkill(
          profile,
          action.request,
          currentCreationCatalogData,
          { now, seed },
        );
      if (action.action === "equip")
        return equipPlaytestCharacter(
          profile,
          action.request,
          playtestEquipmentCatalog,
          now,
        );
      if (action.action === "start")
        return startPlaytestEncounter(
          profile,
          action.request,
          playtestEncounterProvider,
          { id: randomUUID(), seed, now },
        );
      if (action.action === "act")
        return actPlaytestEncounter(profile, action.request, now);
      if (action.action === "abandon")
        return abandonPlaytestEncounter(profile, action.request, now);
      if (action.action === "continue-wave")
        return continuePlaytestWave(profile, action.request, now);
      if (action.operationId)
        return selectPlaytestCharacterOperation(
          profile,
          {
            operationId: action.operationId,
            characterId: action.characterId,
            expectedRevision: action.expectedRevision,
          },
          now,
        );
      selectPlaytestCharacter(
        profile,
        action.characterId,
        action.expectedRevision,
      );
      return {
        activeCharacterId: profile.activeCharacterId,
        revision: profile.revision,
      };
    });
    return Response.json(
      { result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error, true);
  }
}
