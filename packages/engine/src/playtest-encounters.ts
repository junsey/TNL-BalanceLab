import { z } from "zod";
import { encounterReward, playtestRewardVersion } from "./playtest-rewards.ts";
import { experienceCrystals } from "../../schemas/src/current-rules.ts";
import { action } from "../../schemas/src/index.ts";
import {
  startTacticalEncounter,
  restoreTacticalEncounter,
  resolveAction,
  getLegalActions,
  type TacticalSetup,
  type TacticalState,
} from "./tactical.ts";
import { chooseEnemyAction, standardProfile } from "./automation.ts";
import { simulationVersions } from "./versions.ts";
import { seedRng, rollDie } from "./rng.ts";
import { stateHash } from "./state.ts";
import { rollWaveReward, waveRewardsVersion } from "./coliseum-wave-rewards.ts";
import {
  coliseumAttempt,
  coliseumWavesVersion,
  carryWaveFighter,
  type WavePlan,
} from "./coliseum-waves.ts";
import {
  findOwnedCharacter,
  requirePlaytestRest,
  retryPlaytestOperation,
  PlaytestConflict,
  playtestOperation,
  type PlaytestProfile,
  type OwnedPlaytestCharacter,
} from "./playtest-profile.ts";

export const playtestEncounterVersion = "playtest-encounters-v1";
export function playtestArena() {
  const zones: { id: string; q: number; r: number }[] = [];
  for (let q = -2; q <= 2; q++)
    for (let r = -2; r <= 2; r++)
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2)
        zones.push({ id: `${q},${r}`, q, r });
  return zones;
}
export function playtestSpawnZones(seed: string, count: number) {
  if (!Number.isSafeInteger(count) || count < 1 || count > 12)
    throw new RangeError(
      "La composición de ensayo requiere entre1y12 enemigos",
    );
  const outer = playtestArena().filter(
    (z) => Math.max(Math.abs(z.q), Math.abs(z.r), Math.abs(z.q + z.r)) === 2,
  );
  let rng = seedRng(JSON.stringify([playtestEncounterVersion, "spawn", seed]));
  for (let i = outer.length - 1; i > 0; i--) {
    const [roll, next] = rollDie(rng, i + 1);
    rng = next;
    [outer[i], outer[roll - 1]] = [outer[roll - 1]!, outer[i]!];
  }
  return outer.slice(0, count).map((z) => z.id);
}
export const playtestLevel = z.strictObject({
  waveCount: z.number().int().min(3).max(7).optional(),
  id: z.number().int().min(1).max(5),
  order: z.number().int().min(1).max(5),
  label: z.string().min(1),
  pack: z.array(z.string().min(1)).max(12),
  version: z.string().min(1),
  status: z.enum(["test", "pending", "approved"]),
  source: z.string().min(1),
  notes: z.string().min(1),
});
export type PlaytestLevel = z.infer<typeof playtestLevel>;
export type PlaytestEncounterProvider = {
  createWaves?: (
    character: OwnedPlaytestCharacter,
    level: number,
    seed: string,
  ) => WavePlan[];
  version: string;
  levels: readonly PlaytestLevel[];
  createSetup: (
    character: OwnedPlaytestCharacter,
    kind: "random" | "coliseum",
    level: number | null,
    seed: string,
  ) => TacticalSetup;
};
export function playtestLevels(
  character: OwnedPlaytestCharacter,
  levels: readonly PlaytestLevel[],
) {
  return levels.map((level) => ({
    ...level,
    completed: character.completedLevels.includes(level.id),
    unlocked:
      level.id === 1 || character.completedLevels.includes(level.id - 1),
  }));
}
const revision = z.number().int().positive().safe();
export const startPlaytestRequest = z
  .strictObject({
    operationId: z.uuid(),
    expectedRevision: revision,
    kind: z.enum(["random", "coliseum"]),
    level: z.number().int().min(1).max(5).nullable(),
  })
  .superRefine((r, c) => {
    if ((r.kind === "random") !== (r.level === null))
      c.addIssue({
        code: "custom",
        message: "Nivel incompatible con el tipo de encuentro",
      });
  });
export const playtestActionRequest = z.strictObject({
  operationId: z.uuid(),
  encounterId: z.uuid(),
  expectedRevision: revision,
  action,
});
export const abandonPlaytestRequest = z.strictObject({
  operationId: z.uuid(),
  encounterId: z.uuid(),
  expectedRevision: revision,
  confirmed: z.literal(true),
});
export const continueWaveRequest = abandonPlaytestRequest.omit({
  confirmed: true,
});
type Encounter = PlaytestProfile["encounters"][number];
function json(value: unknown): z.infer<ReturnType<typeof z.json>> {
  return JSON.parse(JSON.stringify(value));
}
function encounterOwned(profile: PlaytestProfile, id: string) {
  const e = profile.encounters.find(
    (e) => e.id === id && e.ownerId === profile.id,
  );
  if (!e) throw new RangeError("Encuentro no encontrado");
  return e;
}
function recordStep(
  encounter: Encounter,
  state: TacticalState,
  input: unknown,
  ai?: unknown,
) {
  const step = resolveAction(state, input, ai);
  encounter.events.push(json(step.event));
  return step.state;
}
/** Pause at every player action/reaction; enemies use the shared legal-action AI. */
function advanceEnemies(encounter: Encounter, initial: TacticalState) {
  let state = initial;
  for (let i = 0; i < 512 && !state.outcome; i++) {
    const actor = state.actors.find((a) => a.fighter.id === state.setup.player);
    const spent =
      actor &&
      !actor.major &&
      !actor.minor &&
      getLegalActions(state, actor.fighter.id).find((a) => a.kind === "end");
    if (spent) {
      state = recordStep(encounter, state, spent);
      continue;
    }
    if (getLegalActions(state, state.setup.player).length) return state;
    const decision = chooseEnemyAction(state, standardProfile);
    if (!decision)
      throw new RangeError("El motor no ofrece una transición legal");
    state = recordStep(encounter, state, decision.action, decision.ai);
  }
  if (!state.outcome)
    throw new RangeError("El avance automático excedió el límite de seguridad");
  return state;
}
/** Final snapshot is recorded before the separate sandbox restitution; never accept a client outcome. */
export function finalizePlaytestEncounter(
  profile: PlaytestProfile,
  encounterId: string,
  now: string,
  abandoned = false,
) {
  const e = encounterOwned(profile, encounterId);
  if (e.finalizedAt) return e;
  const state = restoreTacticalEncounter(e.state);
  if (!state.outcome && !abandoned)
    throw new PlaytestConflict("El encuentro todavía está activo");
  if (
    !abandoned &&
    e.waves &&
    e.waves.current < e.waves.total &&
    state.outcome === "won_encounter"
  )
    throw new PlaytestConflict("El nivel todavía tiene oleadas pendientes");
  const c = findOwnedCharacter(profile, e.characterId);
  if (e.waves)
    e.waves.phase = abandoned
      ? "abandoned"
      : state.outcome === "won_encounter"
        ? "completed"
        : "failed";
  let reward = e.rewardPolicy
    ? encounterReward({
        policy: e.rewardPolicy,
        encounterId: e.id,
        characterId: c.id,
        seed: e.seed,
        kind: e.kind,
        level: e.level,
        outcome: abandoned ? "abandoned" : state.outcome,
        completedLevels: c.completedLevels,
        eventSequence: e.events.length,
        victoryEventHash: stateHash(e.events.at(-1) ?? state),
      })
    : undefined;
  if (e.waves) {
    e.waves.rewardsState =
      reward?.status === "awarded" ? "credited" : "discarded";
    if (reward?.status === "awarded") {
      e.waves.finalReward = structuredClone(reward);
      reward = structuredClone(reward);
      for (const lot of e.waves.rewards ?? []) {
        reward.goldTokens += lot.goldTokens;
        for (const k of ["small", "medium", "large"] as const)
          reward.crystals[k] += lot.crystals[k];
      }
    }
  }
  if (reward?.status === "awarded") {
    const gold = c.goldTokens + reward.goldTokens;
    if (!Number.isSafeInteger(gold))
      throw new RangeError("Saldo fuera de rango");
    const crystals = experienceCrystals.parse({
      small: c.progression.crystals.small + reward.crystals.small,
      medium: c.progression.crystals.medium + reward.crystals.medium,
      large: c.progression.crystals.large + reward.crystals.large,
    });
    c.goldTokens = gold;
    c.progression.crystals = crystals;
  }
  if (reward) e.reward = reward;
  e.finalSnapshot = json(state);
  e.outcome = abandoned ? "abandoned" : state.outcome;
  e.finalizedAt = now;
  if (
    e.kind === "coliseum" &&
    e.outcome === "won_encounter" &&
    e.level !== null &&
    !c.completedLevels.includes(e.level)
  )
    c.completedLevels.push(e.level);
  c.completedLevels.sort((a, b) => a - b);
  const initial = z
    .object({
      character: z.object({
        inventory: z.array(z.unknown()),
        equipment: z.unknown(),
      }),
    })
    .parse(e.initialSnapshot);
  // The live engine owns its copies. Restore only the authorized starting instances,
  // retaining final damage, temporary states and thrown weapons in finalSnapshot.
  const original = initial.character as unknown as Pick<
    OwnedPlaytestCharacter,
    "inventory" | "equipment"
  >;
  c.inventory = structuredClone(original.inventory).map((i) => ({
    ...i,
    durability: i.durabilityMax,
    energy: i.energyMax,
    quantity: i.quantity,
  }));
  c.equipment = structuredClone(original.equipment);
  c.revision++;
  c.updatedAt = now;
  e.restoredAt = now;
  e.revision++;
  profile.activeEncounterId = null;
  profile.revision++;
  return e;
}
function saveOutcome(
  profile: PlaytestProfile,
  e: Encounter,
  state: TacticalState,
  now: string,
) {
  e.state = json(state);
  if (
    e.waves &&
    state.outcome === "won_encounter" &&
    e.waves.phase === "combat"
  ) {
    if (e.waves.rewardEligible) {
      e.waves.rewards ??= [];
      if (!e.waves.rewards.some((r) => r.wave === e.waves!.current))
        e.waves.rewards.push(
          rollWaveReward({
            attemptId: e.id,
            characterId: e.characterId,
            level: e.level!,
            wave: e.waves.current,
            seed: e.waves.plans[e.waves.current - 1]!.seeds.rewards,
            victoryHash: stateHash(e.events.at(-1) ?? state),
          }),
        );
    }
    e.waves.finished.push({
      index: e.waves.current,
      initialSnapshot: structuredClone(e.initialSnapshot),
      state: json(state),
      events: structuredClone(e.events),
    });
    if (e.waves.current < e.waves.total) {
      e.waves.phase = "between_waves";
      return;
    }
  }
  if (state.outcome) finalizePlaytestEncounter(profile, e.id, now);
}
function operation(
  profile: PlaytestProfile,
  id: string,
  e: Encounter,
  requestHash: string,
  seed: string,
  now: string,
) {
  const op = playtestOperation.parse({
    id,
    characterId: e.characterId,
    kind: "encounter",
    requestHash,
    seed,
    result: { encounterId: e.id, revision: e.revision, outcome: e.outcome },
    createdAt: now,
  });
  profile.operations.push(op);
  return op;
}
export function startPlaytestEncounter(
  profile: PlaytestProfile,
  raw: z.input<typeof startPlaytestRequest>,
  provider: PlaytestEncounterProvider,
  context: { id: string; seed: string; now: string },
) {
  const request = startPlaytestRequest.parse(raw),
    hash = stateHash({ operationKind: "start", ...request });
  const prior = retryPlaytestOperation(profile, request.operationId, hash);
  if (prior) return prior;
  requirePlaytestRest(profile);
  if (profile.revision !== request.expectedRevision)
    throw new PlaytestConflict("El perfil cambió; recargalo");
  if (!profile.activeCharacterId) throw new RangeError("Elegí un personaje");
  const c = findOwnedCharacter(profile, profile.activeCharacterId);
  if (request.kind === "coliseum") {
    const level = playtestLevels(c, provider.levels).find(
      (l) => l.id === request.level,
    );
    if (!level || !level.unlocked) throw new RangeError("Nivel bloqueado");
    if (level.status === "pending" || !level.pack.length)
      throw new RangeError("Composición pendiente de diseño");
  }
  const plans =
    request.kind === "coliseum" && provider.createWaves
      ? provider.createWaves(c, request.level!, context.seed)
      : undefined;
  const setup =
    plans?.[0]?.setup ??
    provider.createSetup(c, request.kind, request.level, context.seed);
  if (
    setup.player !== c.id ||
    (setup.playerTeam &&
      (setup.playerTeam.length !== 1 || setup.playerTeam[0] !== c.id))
  )
    throw new RangeError(
      "El encuentro debe usar únicamente el personaje activo",
    );
  const initial = startTacticalEncounter(setup).state;
  const e: Encounter = {
    ...(plans && {
      waves: coliseumAttempt.parse({
        version: coliseumWavesVersion,
        catalogVersion: provider.version,
        rootSeed: context.seed,
        total: request.level! + 2,
        current: 1,
        phase: "combat",
        rewardEligible: !c.completedLevels.includes(request.level!),
        plans: json(plans),
        finished: [],
      }),
    }),
    rewardPolicy: playtestRewardVersion,
    id: context.id,
    ownerId: profile.id,
    characterId: c.id,
    kind: request.kind,
    level: request.level,
    initialSnapshot: json({ tactical: initial, character: c }),
    versions: json({
      ...simulationVersions(setup, initial.engineVersion),
      provider: provider.version,
      encounter: playtestEncounterVersion,
      rewards: plans ? waveRewardsVersion : playtestRewardVersion,
    }),
    seed: context.seed,
    state: json(initial),
    revision: 1,
    events: [],
    outcome: null,
    finalSnapshot: null,
    finalizedAt: null,
    restoredAt: null,
    createdAt: context.now,
  };
  profile.encounters.push(e);
  profile.activeEncounterId = e.id;
  profile.revision++;
  saveOutcome(profile, e, advanceEnemies(e, initial), context.now);
  return operation(
    profile,
    request.operationId,
    e,
    hash,
    context.seed,
    context.now,
  );
}
export function actPlaytestEncounter(
  profile: PlaytestProfile,
  raw: z.input<typeof playtestActionRequest>,
  now: string,
) {
  const request = playtestActionRequest.parse(raw),
    hash = stateHash({ operationKind: "act", ...request });
  const prior = retryPlaytestOperation(profile, request.operationId, hash);
  if (prior) return prior;
  const e = encounterOwned(profile, request.encounterId);
  if (
    e.revision !== request.expectedRevision ||
    e.finalizedAt ||
    profile.activeEncounterId !== e.id
  )
    throw new PlaytestConflict("El encuentro cambió; recargalo");
  const state = restoreTacticalEncounter(e.state);
  if (e.waves && e.waves.phase !== "combat")
    throw new PlaytestConflict(
      "Confirmá la siguiente oleada o abandoná el intento",
    );
  if (request.action.actor !== state.setup.player)
    throw new RangeError("Solo controlás tu personaje");
  const next = advanceEnemies(e, recordStep(e, state, request.action));
  e.revision++;
  profile.revision++;
  saveOutcome(profile, e, next, now);
  return operation(profile, request.operationId, e, hash, e.seed, now);
}
export function continuePlaytestWave(
  profile: PlaytestProfile,
  raw: z.input<typeof continueWaveRequest>,
  now: string,
) {
  const request = continueWaveRequest.parse(raw),
    hash = stateHash({ operationKind: "continue-wave", ...request });
  const prior = retryPlaytestOperation(profile, request.operationId, hash);
  if (prior) return prior;
  const e = encounterOwned(profile, request.encounterId);
  if (
    e.revision !== request.expectedRevision ||
    e.finalizedAt ||
    profile.activeEncounterId !== e.id ||
    e.waves?.phase !== "between_waves"
  )
    throw new PlaytestConflict("La transición cambió; recargá el intento");
  const previous = restoreTacticalEncounter(e.state);
  const plan = e.waves.plans[e.waves.current]!;
  const setup = structuredClone(plan.setup) as unknown as TacticalSetup;
  setup.participants = setup.participants.map((p) =>
    p.fighter.id === setup.player
      ? { fighter: carryWaveFighter(previous), zone: "0,0" }
      : p,
  );
  const initial = startTacticalEncounter(setup).state;
  const original = e.initialSnapshot as {
    character: z.infer<ReturnType<typeof z.json>>;
  };
  e.initialSnapshot = json({
    tactical: initial,
    character: original.character,
  });
  e.events = [];
  e.outcome = null;
  e.waves.current++;
  e.waves.phase = "combat";
  e.revision++;
  profile.revision++;
  saveOutcome(profile, e, advanceEnemies(e, initial), now);
  return operation(profile, request.operationId, e, hash, e.seed, now);
}
export function abandonPlaytestEncounter(
  profile: PlaytestProfile,
  raw: z.input<typeof abandonPlaytestRequest>,
  now: string,
) {
  const request = abandonPlaytestRequest.parse(raw),
    hash = stateHash({ operationKind: "abandon", ...request });
  const prior = retryPlaytestOperation(profile, request.operationId, hash);
  if (prior) return prior;
  const e = encounterOwned(profile, request.encounterId);
  if (e.revision !== request.expectedRevision || e.finalizedAt)
    throw new PlaytestConflict("El encuentro cambió; recargalo");
  finalizePlaytestEncounter(profile, e.id, now, true);
  return operation(profile, request.operationId, e, hash, e.seed, now);
}
