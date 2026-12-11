import { z } from "zod";
import {
  tacticalPreparation,
  pendingFeint,
  activePreparationVersion,
  socialCombatCapacity,
  legalFeintDefenses,
} from "./active-preparations.ts";
import { resolveOpposedTest } from "./opposed-test.ts";
import {
  action,
  attackProfileId,
  profileEngineVersion,
  preparationEngineVersion,
  type AttackProfileId,
} from "../../schemas/src/index.ts";
import {
  attackCost,
  availableDagger,
  handLoadout,
  validHands,
  equippedAttacks,
  reserveWeapon,
  attackWeapon,
  canAttack,
  usesDaggerPair,
  isAttackTrained,
  attackVigorCost,
  rechargeEnergy,
  attackRules,
  declareAttack,
  fighterState,
  legalDefenses,
  pendingImpact,
  operateWeapon,
  weaponControlCost,
  weaponOperations,
  resolveImpact,
  describeDefense,
  type Fighter,
} from "./attack.ts";
import { recoverVigor, rollInitiative } from "./combat-math.ts";
import { classify, parseDice, rollPercentile, rollDice } from "./dice.ts";
import {
  rngVersion,
  rollDie,
  combatRng,
  isolatedRngStreams,
  seedRng,
} from "./rng.ts";
import { validateAITransition } from "./ai-decision.ts";
import { canonicalJson, rngState, stateHash } from "./state.ts";
import { compareResistanceAttack } from "./resistance.ts";
import { attackSkill, bodyResistance, combatSkill } from "./skills.ts";
import { applyConsequence, tickConditions } from "./effects.ts";
import { coilEntry } from "./technology.ts";
import {
  currentCalculationVersion,
  currentEngineVersion,
  classifyCurrent,
} from "./current-rules.ts";

const id = z.string().min(1);
const count = z.number().int().nonnegative();
export const tacticalZone = z.strictObject({
  id,
  q: z.number().int().min(-10000).max(10000),
  r: z.number().int().min(-10000).max(10000),
  terrain: id.optional(),
  overlays: z.array(id).max(8).optional(),
});
const participant = z.strictObject({ fighter: fighterState, zone: id });
const legacyPreparation = z.strictObject({
  profile: attackProfileId.optional(),
  target: id,
  trigger: z.enum(["incomingAttack", "opponentLeaves"]),
  action: z.literal("breathe").optional(),
});
const preparation = z.union([
  legacyPreparation,
  z.strictObject({
    trigger: z.enum(["incomingAttack", "enemyEnters", "either"]),
    profile: attackProfileId.optional(),
    weaponId: id,
  }),
]);
const combatant = participant.extend({
  preparation: tacticalPreparation.optional(),
  major: z.boolean(),
  minor: z.boolean(),
  ended: z.boolean(),
  stabilized: z.boolean().optional(),
  prepared: preparation.nullable().optional(),
  kicked: id.optional(),
});
export const setupSchema = z.strictObject({
  migration: z
    .strictObject({
      version: z.literal("core-normalization-v1"),
      sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
      original: z.json(),
    })
    .optional(),
  schemaVersion: z.literal(1),
  seed: z.string(),
  rngStreams: z.literal(isolatedRngStreams).optional(),
  mapLabel: id.optional(),
  player: id,
  playerTeam: z.array(id).min(1).max(4).optional(),
  aggressor: z.enum(["player", "enemies"]),
  zones: z.array(tacticalZone).min(1).max(256),
  participants: z.array(participant).min(2).max(64),
  roundLimit: count.min(1).max(10000),
  light: z.enum(["sufficient", "low", "dim", "dark"]).optional(),
  stopAtIncapacitation: z.boolean(),
  rules: attackRules,
  maneuvers: z
    .strictObject({
      version: z.literal(1),
      sneakVigor: count,
      kickVigor: count,
      sweepSurcharge: count.optional(),
    })
    .optional(),
  disabled: z.strictObject({
    opportunities: z.boolean(),
    preparedActions: z.boolean(),
    stabilization: z.boolean(),
  }),
});

const tacticalVersion = "0.5.0-tactical";
const phase = z.number().int().min(0).max(2);
const outcomes = z.enum([
  "won_encounter",
  "escaped_encounter",
  "incapacitated",
  "dead",
  "lost_control",
  "censored_round_limit",
  "failed_engine",
]);
const continuation = z.strictObject({
  action: z.union([
    z.strictObject({
      kind: z.literal("attack"),
      profile: attackProfileId.optional(),
      actor: id,
      target: id,
      weaponId: id.optional(),
      actionCost: z.literal("minor").optional(),
    }),
    z.strictObject({
      kind: z.enum(["move", "run", "sneak"]),
      actor: id,
      zone: id,
    }),
  ]),
  waiting: z.array(id).max(64),
  prepared: z.array(id).max(64).optional(),
  movementFinished: z.boolean().optional(),
  reason: z.enum(["zone-entry", "zone-exit", "reach-advantage"]).optional(),
  avoidsOpportunity: z.boolean().optional(),
});
const opportunityState = z.strictObject({
  used: z.array(z.tuple([id, id])).max(126),
  continuation: continuation.nullable(),
});
const stateSchema = z.strictObject({
  feint: pendingFeint.nullable().optional(),
  aiRng: rngState.optional(),
  counter: z
    .strictObject({
      actor: id,
      target: id,
      talent: z.enum(["riposte", "agile_counterattack"]),
      weaponId: id.optional(),
    })
    .nullable()
    .optional(),
  pairedAttack: z
    .strictObject({
      profile: attackProfileId.optional(),
      actor: id,
      target: id,
      weaponId: id.optional(),
      actionCost: z.literal("minor").optional(),
    })
    .nullable()
    .optional(),
  setup: setupSchema,
  engineVersion: z.enum([
    preparationEngineVersion,
    profileEngineVersion,
    currentEngineVersion,
    "0.12.0-ai-directives",
    "0.11.0-counter-talents",
    "0.10.0-dagger-pairs",
    "0.9.0-secondary-dagger",
    "0.8.0-core03-combat",
    "0.13.0-grade-effects",
    "0.14.0-bleeding",
    "0.7.0-core03-sheet",
    "0.6.0-resistance-experimental",
    "0.1.0-tactical",
    "0.2.0-tactical",
    "0.3.0-tactical",
    "0.4.0-tactical",
    tacticalVersion,
  ]),
  rngVersion: z.literal(rngVersion),
  rng: rngState,
  round: count.min(1),
  sequence: count,
  phase,
  initiative: z
    .strictObject({
      aggression: count.min(1).max(100),
      aggressorRolls: z.array(
        z.strictObject({ id, roll: count.min(1).max(100) }),
      ),
      defenderRolls: z.array(
        z.strictObject({
          id,
          roll: count.min(1).max(100),
          anticipated: z.boolean(),
        }),
      ),
    })
    .optional(),
  groups: z.tuple([z.array(id), z.array(id), z.array(id)]),
  actors: z.array(combatant),
  pending: pendingImpact.nullable(),
  areaAttack: z
    .strictObject({
      actor: id,
      model: fighterState.shape.weapon.shape.model,
      roll: count.min(1).max(100),
      capacity: count,
      remaining: z.array(id).max(64),
      ranged: z.boolean(),
      paidCost: count.optional(),
    })
    .nullable()
    .optional(),
  opportunities: opportunityState.optional(),
  outcome: outcomes.nullable(),
});

export type TacticalSetup = z.infer<typeof setupSchema>;
type Setup = TacticalSetup;
type Zone = z.infer<typeof tacticalZone>;
type Action = z.infer<typeof action>;
type World = z.infer<typeof stateSchema>;
type Outcome = z.infer<typeof outcomes>;
type Trigger = z.infer<typeof continuation>["action"];
export type TacticalDetail = {
  kind: string;
  [key: string]: z.infer<ReturnType<typeof z.json>>;
};
type Detail = TacticalDetail;
export type TacticalState = Readonly<World>;

function byId(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function adjacent(a: Zone, b: Zone) {
  const q = a.q - b.q;
  const r = a.r - b.r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 1;
}

function zonesWithin(zones: Zone[], origin: string, limit: number) {
  const distances = new Map([[origin, 0]]);
  let frontier = zones.filter((zone) => zone.id === origin);
  for (let distance = 1; distance <= limit && frontier.length; distance++) {
    frontier = zones.filter(
      (zone) =>
        !distances.has(zone.id) &&
        frontier.some((from) => adjacent(from, zone)),
    );
    for (const zone of frontier) distances.set(zone.id, distance);
  }
  return distances;
}

export function isPlayerTeam(
  setup: { player: string; playerTeam?: string[] },
  id: string,
) {
  return setup.playerTeam ? setup.playerTeam.includes(id) : setup.player === id;
}

function alive(fighter: Fighter) {
  return fighter.health > 0;
}

function dead(fighter: Fighter) {
  return fighter.health <= -Math.ceil(fighter.healthMax / 4);
}

export function tacticalDistance(
  state: TacticalState,
  from: string,
  to: string,
) {
  if (!state.setup.zones.some((zone) => zone.id === from)) return Infinity;
  return (
    zonesWithin(state.setup.zones, from, state.setup.zones.length - 1).get(
      to,
    ) ?? Infinity
  );
}

export function canSee(state: TacticalState, from: string, to: string) {
  const light = state.setup.light;
  if (!light || light === "sufficient") return true;
  if (light === "dark") return false;
  return zonesWithin(state.setup.zones, from, light === "dim" ? 0 : 1).has(to);
}

function validateSetup(setup: Setup) {
  if (setup.rules.vigorAIVersion && !setup.rules.attackProfilesVersion)
    throw new RangeError("IA de perfiles requiere perfiles vigentes");
  if (setup.rules.preparationsVersion && !setup.rules.attackProfilesVersion)
    throw new RangeError("Preparaciones requieren perfiles vigentes");
  if (setup.rules.attackProfilesVersion) {
    if (
      setup.rules.calculationVersion !== currentCalculationVersion ||
      setup.rules.combatVersion !== "core03-combat-v2"
    )
      throw new RangeError("Perfiles requieren reglas actuales de combate");
    for (const { fighter } of setup.participants)
      if (fighter.actorType !== "creature") {
        for (const item of [fighter.weapon, reserveWeapon(fighter)])
          if (item && !item.model.attackProfiles)
            throw new RangeError("Faltan perfiles aprobados: " + item.model.id);
        if (fighter.energy?.fallback && !fighter.energy.fallback.attackProfiles)
          throw new RangeError("Faltan perfiles físicos de arma tecnológica");
      }
  }
  if (setup.rules.calculationVersion === currentCalculationVersion) {
    if (
      setup.rules.combatVersion !== "core03-combat-v2" ||
      setup.rules.gradeEffectsVersion ||
      setup.rules.statusEffectsVersion ||
      setup.rules.tables ||
      setup.rules.dodgeDisplacement
    )
      throw new RangeError(
        "El combate vigente no admite módulos experimentales ajenos al CORE",
      );
    for (const { fighter } of setup.participants)
      if (
        fighter.rulesVersion !== currentCalculationVersion ||
        fighter.schemaVersion !== 3 ||
        !fighter.catalogVersion ||
        !fighter.source ||
        fighter.naturalResistance === undefined ||
        ["HISTORICO", "PENDIENTE_DE_REGLAS"].includes(
          fighter.source?.status ?? "PENDIENTE_DE_REGLAS",
        ) ||
        !!fighter.conditions?.length ||
        !!fighter.capabilities?.gifts.length ||
        (fighter.energy?.mode === "powered" &&
          fighter.energy.remaining === null) ||
        fighter.capabilities?.talents.some(
          (talent) => talent.id !== "two_daggers",
        )
      )
        throw new RangeError(
          "Ficha, condición, Talento o Energía incompatible con el CORE vigente",
        );
  } else if (
    setup.rules.combatVersion === "core03-combat-v2" ||
    setup.participants.some((p) => p.fighter.schemaVersion === 3)
  )
    throw new RangeError("No se pueden mezclar escalas históricas y vigentes");
  if (
    setup.rules.combatVersion &&
    setup.maneuvers &&
    (setup.maneuvers.kickVigor !== 1 ||
      setup.maneuvers.sneakVigor !== 1 ||
      (setup.maneuvers.sweepSurcharge !== undefined &&
        setup.maneuvers.sweepSurcharge !== 1))
  )
    throw new RangeError("Costes de maniobras incompatibles con CORE 03");
  if (
    setup.migration &&
    stateHash(setup.migration.original) !== setup.migration.sourceHash
  )
    throw new RangeError("Integridad de la migración inválida");
  const zoneIds = new Set(setup.zones.map((zone) => zone.id));
  for (const [origin, destination] of Object.entries(
    setup.rules.dodgeRoutes ?? {},
  )) {
    if (!zoneIds.has(origin) || !zoneIds.has(destination))
      throw new RangeError(
        "La ruta experimental de Esquivar debe usar zonas del mapa",
      );
  }
  const ids = new Set(setup.participants.map((actor) => actor.fighter.id));
  const coordinates = new Set(
    setup.zones.map((zone) => JSON.stringify([zone.q, zone.r])),
  );
  if (
    zoneIds.size !== setup.zones.length ||
    coordinates.size !== setup.zones.length ||
    ids.size !== setup.participants.length ||
    !ids.has(setup.player) ||
    (setup.playerTeam &&
      (!setup.playerTeam.includes(setup.player) ||
        new Set(setup.playerTeam).size !== setup.playerTeam.length ||
        setup.playerTeam.some((id) => !ids.has(id)) ||
        setup.playerTeam.length === ids.size)) ||
    zonesWithin(setup.zones, setup.zones[0]!.id, setup.zones.length - 1)
      .size !== zoneIds.size
  ) {
    throw new RangeError("Mapa o participantes inconsistentes");
  }
  for (const { fighter, zone } of setup.participants) {
    if (!zoneIds.has(zone) || !alive(fighter) || fighter.recovery !== "none") {
      throw new RangeError("Posición o estado inicial inválido");
    }
    const model = fighter.weapon.model;
    if (model.energyPerAttack > 0 && !fighter.energy)
      throw new RangeError("El arma requiere configurar Energía");
    for (const weapon of [model, fighter.energy?.fallback]) {
      if (weapon)
        for (const dice of [
          weapon.damage,
          weapon.halfExtra,
          weapon.quarterExtra,
        ])
          parseDice(dice);
    }
    for (const item of [fighter.weapon, fighter.armor, fighter.shield]) {
      const rows = item?.model.wear;
      if (
        rows &&
        new Set(rows.map((row) => row.fromDamage)).size !== rows.length
      ) {
        throw new RangeError("Umbrales de desgaste duplicados");
      }
    }
    if (
      fighter.shield &&
      fighter.shield.model.absorption === null &&
      !setup.rules.combatVersion
    ) {
      throw new RangeError("UNRESOLVED_RULE: shield-absorption");
    }
  }
}

export function startTacticalEncounter(input: unknown) {
  const setup = setupSchema.parse(input);
  if (!setup.rules.calculationVersion || !setup.rules.combatVersion)
    throw new RangeError(
      "HISTORICO: este escenario admite consulta y replay. Para jugar, iniciá un encuentro con las reglas actuales.",
    );
  for (const { fighter } of setup.participants)
    if (!fighter.catalogVersion || !fighter.source)
      throw new RangeError(
        "Falta la procedencia o versión de la ficha de " + fighter.id,
      );
  return startHistoricalTacticalEncounter(setup);
}

/** Compatibility entry point for validation of archived starts; not offered for new simulations. */
export function startHistoricalTacticalEncounter(input: unknown) {
  const setup = setupSchema.parse(input);
  validateSetup(setup);
  if (setup.rules.calculationVersion) {
    for (const { fighter } of setup.participants) {
      if (
        fighter.source &&
        ["HISTORICO", "PENDIENTE_DE_REGLAS"].includes(fighter.source.status)
      )
        throw new RangeError("Ficha incompleta o histórica: " + fighter.id);
      bodyResistance(fighter);
      for (const item of [
        fighter.weapon,
        fighter.reserveWeapon,
        fighter.stowedDagger,
      ])
        if (item) attackSkill(fighter, item.model);
      for (const action of fighter.creatureActions ?? [])
        attackSkill(fighter, action.model);
    }
  }
  const resistance = setup.rules.resistance;
  if (resistance && !setup.rules.calculationVersion) {
    for (const { fighter } of setup.participants) {
      if (!Object.hasOwn(resistance, fighter.id))
        throw new RangeError(
          "Faltan parametros de Resistencia para " + fighter.id,
        );
    }
  }
  setup.zones.sort((a, b) => byId(a.id, b.id));
  setup.participants.sort((a, b) => byId(a.fighter.id, b.fighter.id));
  const aggressors: string[] = [];
  const defenders: { id: string; alert: number }[] = [];
  for (const { fighter } of setup.participants) {
    if (isPlayerTeam(setup, fighter.id) === (setup.aggressor === "player"))
      aggressors.push(fighter.id);
    else
      defenders.push({
        id: fighter.id,
        alert: combatSkill(fighter, "alert", !!setup.rules.calculationVersion),
      });
  }
  const { groups, rng, ...initiative } = rollInitiative(
    aggressors,
    defenders,
    combatRng(setup.seed, setup.rngStreams),
    setup.rules.calculationVersion === currentCalculationVersion,
  );
  const state: TacticalState = {
    ...(setup.rules.combatVersion && {
      aiRng: seedRng(JSON.stringify(["ai-decisions-v1", setup.seed])),
    }),
    setup,
    engineVersion: setup.rules.preparationsVersion
      ? preparationEngineVersion
      : setup.rules.attackProfilesVersion
        ? profileEngineVersion
        : setup.rules.calculationVersion === currentCalculationVersion
          ? currentEngineVersion
          : setup.rules.statusEffectsVersion
            ? "0.14.0-bleeding"
            : setup.rules.combatVersion
              ? "0.13.0-grade-effects"
              : setup.rules.calculationVersion
                ? "0.7.0-core03-sheet"
                : setup.rules.resistance
                  ? "0.6.0-resistance-experimental"
                  : tacticalVersion,
    rngVersion,
    rng,
    round: 1,
    sequence: 0,
    phase: groups[0]?.length ? 0 : 1,
    initiative,
    groups: [groups[0]!, groups[1]!, groups[2]!],
    actors: setup.participants.map((actor) => ({
      ...actor,
      ...(setup.rules.preparationsVersion && {
        preparation: {
          version: activePreparationVersion,
          turn: 1,
          guardUntil: null,
          aimTurn: null,
        },
      }),
      major: true,
      minor: true,
      ended: false,
    })),
    pending: null,
    ...(setup.rules.technologyVersion && { areaAttack: null }),
    ...(setup.rules.preparationsVersion && { feint: null }),
    opportunities: { used: [], continuation: null },
    outcome: null,
  };
  if (setup.rules.gradeEffectsVersion)
    for (const actor of state.actors) consumeStunnedMinor(actor, []);
  return {
    state:
      setup.rules.calculationVersion === currentCalculationVersion
        ? { ...state, outcome: outcomeFor(state) }
        : state,
    initiative,
  };
}

export function restoreTacticalEncounter(input: unknown): TacticalState {
  const state = stateSchema.parse(input);
  if (
    [
      "0.13.0-grade-effects",
      "0.14.0-bleeding",
      currentEngineVersion,
      profileEngineVersion,
      preparationEngineVersion,
    ].includes(state.engineVersion) &&
    !state.aiRng
  )
    throw new RangeError("Falta el flujo de azar de IA del encuentro actual");
  validateSetup(state.setup);
  if (
    [
      currentEngineVersion,
      profileEngineVersion,
      preparationEngineVersion,
    ].includes(state.engineVersion) !==
    (state.setup.rules.calculationVersion === currentCalculationVersion)
  )
    throw new RangeError("Versión de motor incompatible con el snapshot");
  if (
    [profileEngineVersion, preparationEngineVersion].includes(
      state.engineVersion,
    ) !== !!state.setup.rules.attackProfilesVersion
  )
    throw new RangeError("Versión de perfiles incompatible con el snapshot");
  if (
    (state.engineVersion === preparationEngineVersion) !==
    !!state.setup.rules.preparationsVersion
  )
    throw new RangeError("Versión de preparación incompatible con el snapshot");
  const ids = state.setup.participants.map((actor) => actor.fighter.id).sort();
  const idsMatch = (other: string[]) =>
    canonicalJson(ids) === canonicalJson(other.sort());
  const zones = new Set(state.setup.zones.map((zone) => zone.id));
  const participants = new Map(
    state.setup.participants.map((actor) => [actor.fighter.id, actor.fighter]),
  );
  const groundWeaponsInvalid = (fighter: Fighter) =>
    !!fighter.groundWeapons &&
    (new Set(fighter.groundWeapons.map((entry) => entry.slot)).size !==
      fighter.groundWeapons.length ||
      fighter.groundWeapons.some(
        (entry) =>
          !zones.has(entry.zone) ||
          (entry.slot === "reserve" && !reserveWeapon(fighter)),
      ));
  const invalidActor = state.actors.some(({ fighter, zone }) => {
    const original = participants.get(fighter.id);
    if (!original || !zones.has(zone)) return true;
    const {
      reserveWeapon: originalStorage,
      stowedDagger: originalDagger,
      technology: originalTechnology,
      ...originalStats
    } = original;
    const originalReserve = originalStorage ?? originalDagger;
    const currentReserve = reserveWeapon(fighter);
    if (
      fighter.technology &&
      (!originalTechnology ||
        fighter.technology.remaining > originalTechnology.remaining)
    )
      return true;
    const switched =
      canonicalJson(fighter.weapon.model) !==
      canonicalJson(original.weapon.model);
    if (
      (switched && (!originalReserve || original.energy)) ||
      Boolean(originalReserve) !== Boolean(currentReserve) ||
      (fighter.stowedDagger && fighter.reserveWeapon)
    )
      return true;
    if (
      groundWeaponsInvalid(fighter) ||
      (fighter.injections &&
        (!original.injections ||
          fighter.injections.stamina > original.injections.stamina ||
          fighter.injections.medical > original.injections.medical))
    )
      return true;
    const expectedWeapon = switched ? originalReserve! : original.weapon;
    const expectedReserve = switched ? original.weapon : originalReserve;
    const storageKey = fighter.reserveWeapon ? "reserveWeapon" : "stowedDagger";
    const {
      health,
      vigor,
      recovery,
      weapon,
      armor,
      shield,
      energy,
      conditions,
      hands,
      groundWeapons,
      injections,
      technology,
      ...stats
    } = fighter;
    return (
      canonicalJson({
        ...originalStats,
        ...(originalTechnology && {
          technology: {
            ...originalTechnology,
            remaining: technology?.remaining ?? 0,
            active: technology?.active ?? false,
          },
        }),
        ...(hands && { hands }),
        ...(groundWeapons && { groundWeapons }),
        ...(injections && { injections }),
        health,
        vigor,
        recovery,
        ...(conditions && { conditions }),
        weapon: { ...expectedWeapon, remaining: weapon.remaining },
        ...(expectedReserve &&
          currentReserve && {
            [storageKey]: {
              ...expectedReserve,
              remaining: currentReserve.remaining,
            },
          }),
        ...(original.energy && {
          energy: {
            ...original.energy,
            remaining: energy?.remaining ?? null,
            mode:
              energy &&
              original.energy.controls?.[
                energy.mode === "off" ? "powerOff" : "powerOn"
              ]
                ? energy.mode
                : original.energy.mode,
            ...(energy?.extended !== undefined &&
              original.energy.controls?.[
                energy.extended ? "extend" : "retract"
              ] && { extended: energy.extended }),
          },
        }),
        armor: original.armor && {
          ...original.armor,
          remaining: armor?.remaining ?? null,
        },
        shield: original.shield && {
          ...original.shield,
          remaining: shield?.remaining ?? null,
        },
      }) !==
      canonicalJson({
        ...stats,
        ...(technology && { technology }),
        ...(hands && { hands }),
        ...(groundWeapons && { groundWeapons }),
        ...(injections && { injections }),
        health,
        vigor,
        recovery,
        ...(conditions && { conditions }),
        weapon,
        ...(energy && { energy }),
        armor,
        shield,
      })
    );
  });
  const pending = state.pending;
  if (state.feint) {
    const source = state.actors.find(
      (a) => a.fighter.id === state.feint!.actor,
    );
    const target = state.actors.find(
      (a) => a.fighter.id === state.feint!.defender,
    );
    if (
      !state.setup.rules.preparationsVersion ||
      state.pending ||
      state.counter ||
      state.outcome ||
      !source ||
      !target ||
      !alive(source.fighter) ||
      !alive(target.fighter) ||
      source.zone !== target.zone ||
      isPlayerTeam(state.setup, source.fighter.id) ===
        isPlayerTeam(state.setup, target.fighter.id) ||
      !legalFeintDefenses(source.fighter, target.fighter, state.setup.rules)
        .length
    )
      throw new RangeError("Amago pendiente inconsistente");
  }
  const striker =
    pending &&
    state.actors.find((actor) => actor.fighter.id === pending.attacker);
  const target =
    pending &&
    state.actors.find((actor) => actor.fighter.id === pending.defender);
  const queued = state.opportunities?.continuation;
  const used = state.opportunities?.used ?? [];
  const opponents = (a: string, b: string) =>
    isPlayerTeam(state.setup, a) !== isPlayerTeam(state.setup, b);
  const invalidUsed =
    new Set(used.map((pair) => JSON.stringify(pair))).size !== used.length ||
    used.some(
      ([a, b]) => !ids.includes(a) || !ids.includes(b) || !opponents(a, b),
    );
  const invalidQueue =
    queued &&
    (state.outcome ||
      !ids.includes(queued.action.actor) ||
      !state.groups[state.phase]?.includes(queued.action.actor) ||
      (queued.action.kind === "attack"
        ? !ids.includes(queued.action.target) ||
          !opponents(queued.action.actor, queued.action.target)
        : !zones.has(queued.action.zone)) ||
      [...queued.waiting, ...(queued.prepared ?? [])].some(
        (id) => !ids.includes(id) || !opponents(id, queued.action.actor),
      ) ||
      new Set(queued.waiting).size !== queued.waiting.length ||
      (!pending &&
        !state.counter &&
        (!queued.waiting.length || !!queued.prepared?.length)) ||
      (pending &&
        !pending.reaction &&
        pending.defender !== queued.action.actor));
  if (
    !idsMatch(state.groups.flat()) ||
    (state.pairedAttack &&
      ((!state.pending && !state.counter) ||
        state.pending?.sweep ||
        (state.pending &&
          !state.pending.reaction &&
          (state.pending.attacker !== state.pairedAttack.actor ||
            state.pending.defender !== state.pairedAttack.target)) ||
        !state.actors.some(
          (a) =>
            a.fighter.id === state.pairedAttack?.actor &&
            !!a.fighter.capabilities?.talents.some(
              (t) => t.id === "two_daggers",
            ),
        ))) ||
    (state.counter &&
      (state.pending ||
        !ids.includes(state.counter.actor) ||
        !ids.includes(state.counter.target) ||
        !opponents(state.counter.actor, state.counter.target) ||
        !state.actors.some(
          (a) =>
            a.fighter.id === state.counter?.actor &&
            a.fighter.capabilities?.talents.some(
              (t) => t.id === state.counter?.talent,
            ),
        ))) ||
    !idsMatch(state.actors.map((actor) => actor.fighter.id)) ||
    invalidActor ||
    invalidUsed ||
    invalidQueue ||
    (state.engineVersion !== "0.1.0-tactical" && !state.opportunities) ||
    state.round > state.setup.roundLimit ||
    (pending &&
      (state.outcome ||
        pending.attacker === pending.defender ||
        !striker ||
        !target ||
        (!pending.thrown && !pending.ranged && striker.zone !== target.zone) ||
        !alive(striker.fighter) ||
        !alive(target.fighter) ||
        (!pending.reaction &&
          !state.opportunities?.continuation &&
          ((pending.actionCost === "minor" ? striker.minor : striker.major) ||
            striker.ended ||
            !state.groups[state.phase]?.includes(striker.fighter.id))) ||
        (!pending.allowFriendly &&
          isPlayerTeam(state.setup, striker.fighter.id) ===
            isPlayerTeam(state.setup, target.fighter.id)) ||
        (pending.resistance
          ? compareResistanceAttack(pending.resistance, pending.roll).initial
              .grade
          : classify(pending.roll, pending.target)) !== pending.grade ||
        state.rng.word !== pending.rng.word ||
        state.rng.draws !== pending.rng.draws))
  ) {
    throw new RangeError("Estado táctico inconsistente");
  }
  return state;
}

export function getLegalActions(state: TacticalState, id: string): Action[] {
  const actions = unprofiledLegalActions(state, id).filter(
    (a) =>
      a.kind !== "attack" ||
      !state.actors
        .find((x) => x.fighter.id === id)
        ?.fighter.creatureActions?.some(
          (c) => c.area && c.model.id === a.weaponId,
        ),
  );
  const actor = state.actors.find((a) => a.fighter.id === id);
  if (
    !state.setup.rules.attackProfilesVersion ||
    !actor ||
    actor.fighter.actorType === "creature"
  )
    return actions;
  const fighter = actor.fighter;
  return actions.flatMap((action): Action[] => {
    if (
      ![
        "attack",
        "prepareAttack",
        "prepareReactive",
        "opportunity",
        "sweep",
      ].includes(action.kind)
    )
      return [action];
    if (action.kind === "opportunity" && !action.accept) return [action];
    const weaponId =
      action.kind === "attack" || action.kind === "prepareReactive"
        ? action.weaponId
        : action.kind === "opportunity"
          ? state.counter?.weaponId
          : undefined;
    const entry = equippedAttacks(fighter).find((e) => e.weaponId === weaponId);
    if (!entry) return [];
    const preparing =
      action.kind === "prepareAttack" || action.kind === "prepareReactive";
    return (entry.item.model.attackProfiles?.profiles ?? [])
      .filter((profile) => {
        if (
          (preparing || action.kind === "opportunity") &&
          profile.id === "special"
        )
          return false;
        if (
          (action.kind === "sweep" || state.counter) &&
          profile.id !== "precise"
        )
          return false;
        return (
          preparing ||
          canAttack(
            {
              ...fighter,
              weapon: entry.item,
              hands: undefined,
              energy: weaponId ? undefined : fighter.energy,
            },
            state.setup.rules,
            false,
            false,
            profile.id,
          )
        );
      })
      .map((profile) => ({ ...action, profile: profile.id }) as Action);
  });
}

function unprofiledLegalActions(state: TacticalState, id: string): Action[] {
  if (state.outcome) return [];
  const actor = state.actors.find((actor) => actor.fighter.id === id);
  if (!actor) return [];
  const { fighter } = actor;
  if (state.feint) {
    if (state.feint.defender !== id) return [];
    const source = state.actors.find(
      (a) => a.fighter.id === state.feint!.actor,
    )!;
    return legalFeintDefenses(source.fighter, fighter, state.setup.rules).map(
      (defense) => ({ kind: "defend", actor: id, defense }),
    );
  }
  if (state.pending) {
    if (state.pending.defender !== id) return [];
    return legalDefenses(fighter, state.pending.resistance, state.setup.rules)
      .filter(
        (defense) =>
          defense !== "parry" ||
          state.pending!.alternateWeapon?.damageType !== "thermal",
      )
      .map((defense) => ({
        kind: "defend",
        actor: id,
        defense,
      }));
  }
  if (state.counter) {
    if (state.counter.actor !== id) return [];
    const target = state.actors.find(
      (a) => a.fighter.id === state.counter!.target,
    );
    const entry = equippedAttacks(fighter).find(
      (e) => e.weaponId === state.counter!.weaponId,
    );
    const available =
      target &&
      alive(target.fighter) &&
      actor.zone === target.zone &&
      canSee(state, actor.zone, target.zone) &&
      !fighter.conditions?.some((c) => c.blocksReactions) &&
      entry &&
      canAttack(
        {
          ...fighter,
          weapon: entry.item,
          hands: undefined,
          energy: entry.weaponId ? undefined : fighter.energy,
        },
        state.setup.rules,
      );
    return (available ? [true, false] : [false]).map((accept) => ({
      kind: "opportunity",
      actor: id,
      accept,
    }));
  }
  if (state.opportunities?.continuation) {
    return state.opportunities.continuation.waiting[0] === id
      ? [true, false].map((accept) => ({
          kind: "opportunity",
          actor: id,
          accept,
        }))
      : [];
  }
  if (
    actor.ended ||
    !alive(fighter) ||
    !state.groups[state.phase]?.includes(id)
  )
    return [];

  const actions: Action[] = [{ kind: "end", actor: id }];
  if (fighter.conditions?.some((condition) => condition.blocksActions))
    return actions;
  if (
    state.setup.rules.technologyVersion &&
    actor.major &&
    fighter.actorType === "creature" &&
    state.actors.some(
      (a) => a.zone === actor.zone && a.fighter.id !== id && alive(a.fighter),
    )
  )
    for (const entry of fighter.creatureActions ?? [])
      if (entry.area && fighter.vigor >= attackVigorCost(entry.model))
        actions.push({
          kind: "creatureArea",
          actor: id,
          weaponId: entry.model.id,
        });
  if (
    state.setup.rules.technologyVersion &&
    fighter.technology &&
    fighter.technology.durability !== 0 &&
    fighter.recovery === "none"
  ) {
    const device = fighter.technology;
    if (device.model.kind === "coil" && actor.minor)
      actions.push({
        kind: "technology",
        actor: id,
        target: id,
        mode: device.active ? "deactivate" : "activate",
      });
    if (
      device.model.kind === "dragon" &&
      actor.major &&
      fighter.vigor >= 2 &&
      device.remaining > 0
    ) {
      if (
        device.model.area &&
        state.actors.some(
          (a) =>
            a.fighter.id !== id && alive(a.fighter) && a.zone === actor.zone,
        )
      )
        actions.push({
          kind: "technology",
          actor: id,
          target: id,
          mode: "projection",
        });
      if (device.model.projectile)
        for (const target of state.actors)
          if (
            target.fighter.id !== id &&
            alive(target.fighter) &&
            canSee(state, actor.zone, target.zone)
          )
            actions.push({
              kind: "technology",
              actor: id,
              mode: "projectile",
              target: target.fighter.id,
            });
    }
  }
  if (actor.minor && fighter.conditions?.some((c) => c.id === "knocked_down"))
    actions.push({ kind: "standUp", actor: id });
  for (const operation of weaponOperations) {
    const cost = weaponControlCost(fighter, operation);
    if (cost && (cost.action === "none" || actor[cost.action]))
      actions.push({ kind: "weaponControl", actor: id, operation });
  }
  if (actor.minor && fighter.injections) {
    for (const item of ["stamina", "medical"] as const) {
      if (!fighter.injections[item]) continue;
      for (const ally of state.actors) {
        if (
          ally.zone !== actor.zone ||
          dead(ally.fighter) ||
          isPlayerTeam(state.setup, ally.fighter.id) !==
            isPlayerTeam(state.setup, id)
        )
          continue;
        if (item === "stamina" && !alive(ally.fighter)) continue;
        actions.push({
          kind: "inject",
          actor: id,
          target: ally.fighter.id,
          item,
        });
      }
    }
  }
  const maneuvers = state.setup.maneuvers;
  const canManeuver =
    !state.setup.rules.combatVersion || fighter.actorType !== "creature";
  if (
    canManeuver &&
    maneuvers &&
    actor.minor &&
    fighter.vigor >= maneuvers.kickVigor
  ) {
    for (const other of state.actors) {
      if (
        other.zone === actor.zone &&
        alive(other.fighter) &&
        isPlayerTeam(state.setup, other.fighter.id) !==
          isPlayerTeam(state.setup, id)
      )
        actions.push({ kind: "kick", actor: id, target: other.fighter.id });
    }
  }
  if (actor.minor && !fighter.energy && fighter.actorType !== "creature") {
    const slots = [null, "weapon", "reserve", "shield"] as const;
    const current = handLoadout(fighter);
    for (const right of slots)
      for (const left of slots)
        if (
          validHands(fighter, right, left) &&
          (right !== current.right || left !== current.left)
        )
          actions.push({ kind: "equipHands", actor: id, right, left });
  }
  const reserve = reserveWeapon(fighter);
  if (
    actor.minor &&
    !fighter.groundWeapons?.length &&
    reserve &&
    reserve.remaining !== 0 &&
    !fighter.energy &&
    reserve.model.energyPerAttack === 0 &&
    (!reserve.model.twoHanded || !fighter.shield)
  ) {
    actions.push({ kind: "swapWeapon", actor: id });
  }
  if (actor.minor) {
    const hands = handLoadout(fighter);
    for (const dropped of fighter.groundWeapons ?? []) {
      if (dropped.zone !== actor.zone) continue;
      actions.push({
        kind: "pickUpWeapon",
        actor: id,
        slot: dropped.slot,
        destination: "stowed",
      });
      const available = {
        ...fighter,
        groundWeapons: fighter.groundWeapons!.filter(
          (entry) => entry.slot !== dropped.slot,
        ),
      };
      for (const hand of ["right", "left"] as const) {
        if (hands[hand]) continue;
        const proposed = { ...hands, [hand]: dropped.slot };
        const item =
          dropped.slot === "weapon" ? fighter.weapon : reserveWeapon(fighter)!;
        if (item.model.twoHanded && !hands.right && !hands.left) {
          actions.push({
            kind: "pickUpWeapon",
            actor: id,
            slot: dropped.slot,
            destination: hand,
          });
        } else if (validHands(available, proposed.right, proposed.left))
          actions.push({
            kind: "pickUpWeapon",
            actor: id,
            slot: dropped.slot,
            destination: hand,
          });
      }
    }
  }
  const nearby = zonesWithin(state.setup.zones, actor.zone, 2);
  if (
    fighter.actorType !== "creature" &&
    !state.setup.rules.combatVersion &&
    actor.minor &&
    !state.setup.disabled.preparedActions &&
    !actor.prepared
  ) {
    for (const other of state.actors) {
      if (
        other.zone !== actor.zone ||
        !alive(other.fighter) ||
        isPlayerTeam(state.setup, other.fighter.id) ===
          isPlayerTeam(state.setup, id) ||
        !canSee(state, actor.zone, other.zone)
      )
        continue;
      for (const trigger of ["incomingAttack", "opponentLeaves"] as const) {
        actions.push({
          kind: "prepareBreathe",
          actor: id,
          target: other.fighter.id,
          trigger,
        });
      }
    }
  }
  if (
    fighter.actorType !== "creature" &&
    actor.minor &&
    fighter.vigor < fighter.vigorMax
  )
    actions.push({ kind: "breathe", actor: id });
  for (const [zone, distance] of nearby) {
    if (distance === 1 && actor.minor)
      actions.push({ kind: "move", actor: id, zone });
    if (distance > 0 && actor.major)
      actions.push({ kind: "run", actor: id, zone });
    if (
      canManeuver &&
      maneuvers &&
      distance > 0 &&
      actor.major &&
      fighter.vigor >= maneuvers.sneakVigor
    )
      actions.push({ kind: "sneak", actor: id, zone });
  }
  if (state.setup.rules.combatVersion && actor.minor) {
    const slot = handLoadout(fighter).left;
    const entry = equippedAttacks(fighter).find((e) =>
      slot === "weapon"
        ? !e.weaponId
        : slot === "reserve"
          ? !!e.weaponId
          : false,
    );
    if (
      entry &&
      ["daga", "dagger"].includes(entry.item.model.id) &&
      canAttack(
        { ...fighter, weapon: entry.item, hands: undefined, energy: undefined },
        state.setup.rules,
      )
    )
      for (const other of state.actors.filter(
        (other) =>
          isPlayerTeam(state.setup, other.fighter.id) !==
          isPlayerTeam(state.setup, id),
      ))
        if (
          other.zone === actor.zone &&
          alive(other.fighter) &&
          canSee(state, actor.zone, other.zone)
        )
          actions.push({
            kind: "attack",
            actor: id,
            target: other.fighter.id,
            ...(entry.weaponId ? { weaponId: entry.weaponId } : {}),
            actionCost: "minor",
          });
  }
  if (!actor.major) return actions;
  if (
    state.setup.rules.preparationsVersion &&
    fighter.actorType !== "creature" &&
    fighter.recovery === "none"
  ) {
    actions.push({ kind: "guard", actor: id }, { kind: "aim", actor: id });
    if (socialCombatCapacity(fighter, "deception") !== null)
      for (const target of state.actors) {
        if (
          target.zone === actor.zone &&
          alive(target.fighter) &&
          isPlayerTeam(state.setup, target.fighter.id) !==
            isPlayerTeam(state.setup, id) &&
          canSee(state, actor.zone, target.zone) &&
          socialCombatCapacity(target.fighter, "intuition") !== null
        )
          actions.push({ kind: "feint", actor: id, target: target.fighter.id });
      }
  }
  if (fighter.actorType !== "creature")
    actions.push({ kind: "recover", actor: id });
  else if (
    fighter.creatureRecovery &&
    fighter.vigor < fighter.vigorMax &&
    !state.actors.some(
      (other) =>
        other.zone === actor.zone &&
        alive(other.fighter) &&
        isPlayerTeam(state.setup, other.fighter.id) !==
          isPlayerTeam(state.setup, id),
    )
  )
    actions.push({ kind: "creatureRecover", actor: id });
  if (
    !state.setup.disabled.stabilization &&
    (state.setup.rules.combatVersion
      ? !!fighter.sheet
      : fighter.firstAid !== undefined)
  ) {
    for (const other of state.actors) {
      if (
        other.zone === actor.zone &&
        !other.stabilized &&
        !alive(other.fighter) &&
        !dead(other.fighter)
      ) {
        actions.push({
          kind: "stabilize",
          actor: id,
          target: other.fighter.id,
        });
      }
    }
  }
  if (!state.setup.disabled.preparedActions && !actor.prepared) {
    const hands = handLoadout(fighter);
    for (const { item, weaponId } of equippedAttacks(fighter)) {
      const slot = weaponId ? "reserve" : "weapon";
      if (
        item.remaining === 0 ||
        !isAttackTrained(fighter, state.setup.rules, item.model) ||
        (fighter.actorType !== "creature" &&
          hands.right !== slot &&
          hands.left !== slot)
      )
        continue;
      for (const trigger of [
        "incomingAttack",
        "enemyEnters",
        "either",
      ] as const)
        actions.push({
          kind: "prepareReactive",
          actor: id,
          trigger,
          ...(weaponId && { weaponId }),
        });
    }
  }
  const opponents = state.actors.filter(
    (other) =>
      isPlayerTeam(state.setup, other.fighter.id) !==
      isPlayerTeam(state.setup, id),
  );
  if (
    !state.setup.disabled.preparedActions &&
    !state.setup.rules.combatVersion &&
    !actor.prepared &&
    fighter.weapon.remaining !== 0
  ) {
    for (const other of opponents) {
      if (
        other.zone !== actor.zone ||
        !alive(other.fighter) ||
        !canSee(state, actor.zone, other.zone)
      )
        continue;
      for (const trigger of ["incomingAttack", "opponentLeaves"] as const) {
        actions.push({
          kind: "prepareAttack",
          actor: id,
          target: other.fighter.id,
          trigger,
        });
      }
    }
  }
  if (
    isPlayerTeam(state.setup, id) &&
    (!state.setup.playerTeam || state.setup.playerTeam.length === 1) &&
    opponents.every(
      (other) => !alive(other.fighter) || (nearby.get(other.zone) ?? 3) >= 2,
    )
  )
    actions.push({ kind: "flee", actor: id });
  if (
    (state.setup.rules.calculationVersion
      ? fighter.sheet &&
        (state.setup.rules.weaponDomainPolicy === "bonus-plus-domain-v1" ||
          (fighter.sheet.mastery.throwing ?? 0) > 0)
      : fighter.throwing) &&
    (state.setup.rules.calculationVersion || state.setup.rules.resistance) &&
    fighter.recovery === "none"
  ) {
    const hands = handLoadout(fighter);
    for (const slot of ["weapon", "reserve"] as const) {
      const item = slot === "weapon" ? fighter.weapon : reserveWeapon(fighter);
      if (
        !item?.model.throwable ||
        item.remaining === 0 ||
        item.model.energyPerAttack ||
        fighter.groundWeapons?.some((entry) => entry.slot === slot) ||
        fighter.vigor < attackVigorCost(item.model) ||
        (!(hands.right === slot || hands.left === slot) &&
          hands.right &&
          hands.left)
      )
        continue;
      for (const other of opponents) {
        const distance = nearby.get(other.zone);
        if (
          distance !== undefined &&
          (state.setup.rules.combatVersion
            ? distance <= 1
            : distance > 0 && distance <= 2) &&
          alive(other.fighter) &&
          canSee(state, actor.zone, other.zone)
        )
          actions.push({
            kind: "throwWeapon",
            actor: id,
            target: other.fighter.id,
            slot,
          });
      }
    }
  }
  const sweepWeapon = attackWeapon(fighter);
  const surcharge = maneuvers?.sweepSurcharge;
  if (
    surcharge !== undefined &&
    canManeuver &&
    sweepWeapon?.twoHanded &&
    canAttack(fighter, state.setup.rules) &&
    fighter.vigor >= attackVigorCost(sweepWeapon) + surcharge &&
    opponents.some(
      (other) => other.zone === actor.zone && alive(other.fighter),
    ) &&
    canSee(state, actor.zone, actor.zone)
  )
    actions.push({ kind: "sweep", actor: id });
  for (const other of opponents) {
    if (
      other.zone !== actor.zone ||
      !alive(other.fighter) ||
      !canSee(state, actor.zone, other.zone)
    )
      continue;
    for (const { item, weaponId } of equippedAttacks(fighter)) {
      if (
        canAttack(
          {
            ...fighter,
            weapon: item,
            hands: undefined,
            energy: weaponId ? undefined : fighter.energy,
          },
          state.setup.rules,
        )
      )
        actions.push({
          kind: "attack",
          actor: id,
          target: other.fighter.id,
          ...(weaponId && { weaponId }),
        });
    }
  }
  return actions;
}

export function actionBlockReasons(state: TacticalState, id: string) {
  if (state.outcome || state.pending || state.opportunities?.continuation)
    return [];
  const actor = state.actors.find((actor) => actor.fighter.id === id);
  if (
    !actor ||
    actor.ended ||
    !alive(actor.fighter) ||
    !state.groups[state.phase]?.includes(id)
  )
    return [];
  const { fighter } = actor;
  if (fighter.conditions?.some((condition) => condition.blocksActions))
    return [{ action: "Actuar", reason: "Condición que impide actuar" }];
  const legal = getLegalActions(state, id);
  const weapon = attackWeapon(fighter);
  const issues: { action: string; reason: string }[] = [];
  if (!legal.some((action) => action.kind === "attack"))
    issues.push({
      action: "Atacar",
      reason: !actor.major
        ? "Acción Mayor utilizada"
        : fighter.weapon.remaining === 0
          ? "Arma inutilizada"
          : !weapon
            ? "Energía insuficiente"
            : !isAttackTrained(fighter, state.setup.rules, weapon)
              ? "Dominio del arma sin entrenar"
              : (
                    state.setup.rules.attackProfilesVersion &&
                    fighter.actorType !== "creature"
                      ? !canAttack(fighter, state.setup.rules)
                      : fighter.vigor < attackCost[weapon.category]
                  )
                ? "Vigor insuficiente"
                : "Sin rival visible en la misma zona",
    });
  if (!legal.some((action) => action.kind === "breathe"))
    issues.push({
      action: "Respirar",
      reason: actor.minor ? "Vigor completo" : "Acción Menor utilizada",
    });
  if (
    isPlayerTeam(state.setup, id) &&
    (!state.setup.playerTeam || state.setup.playerTeam.length === 1) &&
    !legal.some((action) => action.kind === "flee")
  )
    issues.push({
      action: "Huir",
      reason: !actor.major
        ? "Acción Mayor utilizada"
        : "Hay un rival a distancia Cerca o Lejos",
    });
  return issues;
}

function outcomeFor(state: World): Outcome | null {
  const party = state.actors.filter(({ fighter }) =>
    isPlayerTeam(state.setup, fighter.id),
  );
  if (party.every(({ fighter }) => dead(fighter))) return "dead";
  if (
    state.setup.rules.calculationVersion === currentCalculationVersion &&
    party.some(
      ({ fighter }) =>
        fighter.mentalHealth !== undefined && fighter.mentalHealth <= 0,
    )
  )
    return "lost_control";
  if (party.every(({ fighter }) => !alive(fighter)))
    return state.setup.stopAtIncapacitation ? "incapacitated" : null;
  if (
    state.actors.every(
      ({ fighter }) => isPlayerTeam(state.setup, fighter.id) || !alive(fighter),
    )
  )
    return "won_encounter";
  return null;
}

function phaseActors(state: World) {
  return state.actors.filter((actor) =>
    state.groups[state.phase]?.includes(actor.fighter.id),
  );
}

function advance(state: World, details: Detail[]) {
  for (const actor of state.actors)
    if (
      actor.ended &&
      actor.preparation?.aimTurn === actor.preparation?.turn &&
      actor.preparation
    ) {
      actor.preparation.aimTurn = null;
      details.push({
        kind: "AIM_EXPIRED",
        actor: actor.fighter.id,
        turn: actor.preparation.turn,
      });
    }
  while (
    !state.outcome &&
    !state.counter &&
    !state.pending &&
    !state.feint &&
    phaseActors(state).every((actor) => actor.ended || !alive(actor.fighter))
  ) {
    for (const actor of phaseActors(state)) {
      const tick = tickConditions(actor.fighter, "turn");
      actor.fighter = tick.subject;
      if (tick.expired.length || tick.vigorLoss)
        details.push({
          kind: "CONDITION_TICK",
          actor: actor.fighter.id,
          expired: tick.expired,
          vigorLoss: tick.vigorLoss,
          healthLoss: 0,
        });
    }
    if (state.phase === 2) {
      for (const actor of state.actors) {
        if (dead(actor.fighter)) continue;
        const tick = tickConditions(actor.fighter, "round");
        actor.fighter = tick.subject;
        const { fighter, stabilized } = actor;
        if (tick.expired.length || tick.healthLoss) {
          details.push({
            kind: "CONDITION_TICK",
            actor: fighter.id,
            expired: tick.expired,
            healthLoss: tick.healthLoss,
          });
        }
        if (!stabilized && !alive(fighter) && !dead(fighter)) {
          const [roll, next] = rollDie(state.rng, 4);
          state.rng = next;
          fighter.health -= roll;
          details.push({ kind: "AGONY", actor: fighter.id, roll });
        }
      }
      state.outcome =
        outcomeFor(state) ??
        (state.round === state.setup.roundLimit
          ? "censored_round_limit"
          : null);
      if (state.outcome) return;
      state.round++;
      if (state.opportunities) state.opportunities.used = [];
      state.phase = 0;
      for (const actor of state.actors) {
        actor.fighter = rechargeEnergy(actor.fighter, "perRound");
        actor.major = true;
        actor.minor = true;
        consumeStunnedMinor(actor, details);
        actor.ended = false;
        delete actor.kicked;
      }
    } else {
      state.phase++;
    }
    for (const actor of phaseActors(state)) {
      const { fighter } = actor;
      if (actor.preparation) {
        actor.preparation.turn++;
        if (
          actor.preparation.guardUntil !== null &&
          actor.preparation.guardUntil <= actor.preparation.turn
        ) {
          actor.preparation.guardUntil = null;
          details.push({
            kind: "GUARD_EXPIRED",
            actor: fighter.id,
            turn: actor.preparation.turn,
          });
        }
      }
      if (actor.prepared) {
        actor.prepared = null;
        details.push({ kind: "PREPARATION_EXPIRED", actor: fighter.id });
      }
      if (!alive(fighter) || fighter.recovery === "none") continue;
      const result = recoverVigor(
        state.rng,
        combatSkill(
          fighter,
          "endurance",
          !!state.setup.rules.calculationVersion,
        ),
        fighter.recovery === "interrupted",
        state.setup.rules.calculationVersion === currentCalculationVersion,
      );
      state.rng = result.rng;
      const before = fighter.vigor;
      fighter.vigor = Math.min(fighter.vigorMax, before + result.amount);
      fighter.recovery = "none";
      details.push({
        kind: "RECOVERY",
        actor: fighter.id,
        roll: result.roll,
        amount: fighter.vigor - before,
      });
    }
  }
}

type Actor = World["actors"][number];
function consumeStunnedMinor(actor: Actor, details: Detail[]) {
  if (
    !actor.minor ||
    !actor.fighter.conditions?.some((c) => c.id === "stunned")
  )
    return;
  actor.minor = false;
  actor.fighter = {
    ...actor.fighter,
    conditions: actor.fighter.conditions.filter((c) => c.id !== "stunned"),
  };
  details.push({ kind: "STUN_CONSUMED", actor: actor.fighter.id });
}
const reach = { short: 0, medium: 1, long: 2 };

export function previewOpportunityActors(
  state: TacticalState,
  trigger: Trigger,
) {
  if (
    !getLegalActions(state, trigger.actor).some(
      (action) => canonicalJson(action) === canonicalJson(trigger),
    )
  )
    return [];
  if (
    state.setup.rules.opportunityTriggerVersion ===
      "zone-entry-opportunity-v1" &&
    trigger.kind !== "attack"
  ) {
    const preview = structuredClone(state);
    const moving = preview.actors.find((a) => a.fighter.id === trigger.actor)!;
    if (moving.zone === trigger.zone) return [];
    moving.zone = trigger.zone;
    return opportunityCandidates(preview, trigger, true);
  }
  return opportunityCandidates(state, trigger);
}

function opportunityCandidates(
  state: World,
  trigger: Trigger,
  entering = false,
) {
  if (state.setup.disabled.opportunities || !state.opportunities) return [];
  if (
    state.setup.rules.opportunityTriggerVersion ===
      "zone-entry-opportunity-v1" &&
    !entering &&
    trigger.kind !== "attack"
  )
    return [];
  const provoking = state.actors.find(
    (actor) => actor.fighter.id === trigger.actor,
  )!;
  return state.actors
    .filter(
      ({ fighter, zone }) =>
        zone === provoking.zone &&
        ((!state.setup.rules.combatVersion && trigger.kind === "attack") ||
          provoking.kicked !== fighter.id) &&
        isPlayerTeam(state.setup, fighter.id) !==
          isPlayerTeam(state.setup, trigger.actor) &&
        canAttack(fighter, state.setup.rules) &&
        (!state.setup.rules.opportunityTriggerVersion ||
          fighter.actorType === "creature" ||
          !state.setup.rules.attackProfilesVersion ||
          attackWeapon(fighter)?.attackProfiles?.profiles.some(
            (p) =>
              p.id !== "special" &&
              canAttack(fighter, state.setup.rules, false, false, p.id),
          )) &&
        (!state.setup.rules.combatVersion ||
          !!state.setup.rules.attackProfilesVersion ||
          fighter.vigor > 0) &&
        !fighter.conditions?.some((condition) => condition.blocksReactions) &&
        canSee(state, zone, provoking.zone) &&
        !state.opportunities?.used.some(
          ([reactor, target]) =>
            reactor === fighter.id && target === trigger.actor,
        ) &&
        (trigger.kind !== "attack" ||
          (trigger.target === fighter.id &&
            reach[attackWeapon(fighter)!.reach] >
              reach[
                (trigger.weaponId
                  ? (state.setup.rules.combatVersion
                      ? equippedAttacks(provoking.fighter).find(
                          (e) => e.weaponId === trigger.weaponId,
                        )?.item
                      : availableDagger(provoking.fighter)
                    )?.model
                  : attackWeapon(provoking.fighter)
                )?.reach ?? "short"
              ])),
    )
    .map((actor) => actor.fighter.id);
}

function preparedCandidates(state: World, trigger: Trigger) {
  if (state.setup.disabled.preparedActions) return [];
  const source = state.actors.find(
    (actor) => actor.fighter.id === trigger.actor,
  )!;
  return state.actors
    .filter(
      (actor) =>
        actor.prepared &&
        ("weaponId" in actor.prepared
          ? trigger.kind === "attack" &&
            trigger.target === actor.fighter.id &&
            actor.prepared.trigger !== "enemyEnters"
          : actor.prepared.target === trigger.actor) &&
        actor.zone === source.zone &&
        canSee(state, actor.zone, source.zone) &&
        alive(actor.fighter) &&
        (trigger.kind === "attack"
          ? actor.prepared.trigger !== "opponentLeaves" &&
            trigger.target === actor.fighter.id
          : actor.prepared.trigger === "opponentLeaves"),
    )
    .map((actor) => actor.fighter.id);
}

function reportUnresolved(state: World, details: Detail[], rules: string[]) {
  if (!rules.length) return;
  details.push(...rules.map((rule) => ({ kind: "UNRESOLVED_RULE", rule })));
  state.outcome = "failed_engine";
}

function checkCoilEntry(
  state: World,
  mover: World["actors"][number],
  from: string,
  details: Detail[],
) {
  if (!state.setup.rules.technologyVersion) return;
  details.push({
    kind: "ZONE_ENTRY",
    actor: mover.fighter.id,
    from,
    zone: mover.zone,
  });
  for (const source of [...state.actors].sort((a, b) =>
    a.fighter.id.localeCompare(b.fighter.id),
  )) {
    if (source === mover || source.zone !== mover.zone) continue;
    const hit = coilEntry(source.fighter, mover.fighter, state.rng);
    if (!hit) continue;
    const before = source.fighter.technology!.remaining;
    source.fighter.technology!.remaining = hit.remaining;
    mover.fighter.health -= hit.damage;
    state.rng = hit.rng;
    details.push({
      kind: "COIL_DISCHARGE",
      actor: source.fighter.id,
      targetActor: mover.fighter.id,
      zone: mover.zone,
      before,
      remaining: hit.remaining,
      roll: hit.roll,
      reduction: hit.reduction,
      damage: hit.damage,
    });
  }
}
function finishTrigger(
  state: World,
  trigger: Trigger,
  attack: (
    attacker: Actor,
    defender: Actor,
    weaponId?: string,
    prepaid?: boolean,
    profile?: AttackProfileId,
  ) => void,
  details: Detail[],
  avoidEntryOpportunity = false,
) {
  const actor = state.actors.find(
    (actor) => actor.fighter.id === trigger.actor,
  )!;
  if (
    trigger.kind === "move" ||
    (trigger.kind === "attack" && trigger.actionCost === "minor")
  )
    actor.minor = false;
  else actor.major = false;
  if (!alive(actor.fighter)) {
    details.push({
      kind: "ACTION_INTERRUPTED",
      actor: trigger.actor,
      reason: "incapacitated",
    });
    return;
  }
  if (trigger.kind === "attack") {
    const dagger = trigger.weaponId
      ? state.setup.rules.combatVersion
        ? equippedAttacks(actor.fighter).find(
            (e) => e.weaponId === trigger.weaponId,
          )?.item
        : availableDagger(actor.fighter)
      : undefined;
    if (
      (trigger.weaponId && dagger?.model.id !== trigger.weaponId) ||
      !canAttack(
        dagger
          ? {
              ...actor.fighter,
              weapon: dagger,
              hands: undefined,
              energy: undefined,
            }
          : actor.fighter,
        state.setup.rules,
        false,
        false,
        trigger.profile,
      )
    ) {
      details.push({
        kind: "ACTION_INTERRUPTED",
        actor: trigger.actor,
        reason: "attack_unavailable",
      });
      return;
    }
    const defender = state.actors.find(
      (actor) => actor.fighter.id === trigger.target,
    )!;
    if (actor.zone !== defender.zone) {
      details.push({
        kind: "ACTION_INTERRUPTED",
        actor: trigger.actor,
        reason: "target_out_of_reach",
      });
      return;
    }
    attack(actor, defender, trigger.weaponId, false, trigger.profile);
  } else {
    const from = actor.zone;
    const distance = zonesWithin(
      state.setup.zones,
      from,
      trigger.kind === "move" ? 1 : 2,
    ).get(trigger.zone);
    if (distance === undefined) {
      details.push({
        kind: "ACTION_INTERRUPTED",
        actor: trigger.actor,
        reason: "destination_out_of_reach",
      });
      return;
    }
    actor.zone = trigger.zone;
    checkCoilEntry(state, actor, from, details);
    if (!alive(actor.fighter)) return;
    details.push({
      kind: "MOVE",
      actor: trigger.actor,
      from,
      zone: trigger.zone,
    });
    const prepared = state.actors
      .filter(
        (other) =>
          other.prepared &&
          "weaponId" in other.prepared &&
          other.prepared.trigger !== "incomingAttack" &&
          other.zone === actor.zone &&
          isPlayerTeam(state.setup, other.fighter.id) !==
            isPlayerTeam(state.setup, actor.fighter.id) &&
          canSee(state, other.zone, actor.zone),
      )
      .map((other) => other.fighter.id);
    const waiting =
      state.setup.rules.opportunityTriggerVersion ===
        "zone-entry-opportunity-v1" &&
      !avoidEntryOpportunity &&
      from !== actor.zone
        ? opportunityCandidates(state, trigger, true)
        : [];
    if ((prepared.length || waiting.length) && state.opportunities)
      state.opportunities.continuation = {
        action: trigger,
        prepared,
        waiting,
        movementFinished: true,
        ...(state.setup.rules.opportunityTriggerVersion && {
          reason: "zone-entry" as const,
        }),
      };
    if (waiting.length)
      details.push({ kind: "OPPORTUNITY_WINDOW", waiting: [...waiting] });
  }
}

export function stepTacticalAction(
  previous: TacticalState,
  input: unknown,
  aiInput?: unknown,
) {
  const decision = action.parse(input);
  const ai =
    aiInput === undefined
      ? undefined
      : validateAITransition(previous.aiRng, decision, aiInput);
  if (
    !getLegalActions(previous, decision.actor).some(
      (candidate) => canonicalJson(candidate) === canonicalJson(decision),
    )
  ) {
    throw new RangeError("Acción ilegal");
  }
  const state: World = {
    ...previous,
    ...(ai && { aiRng: ai.after }),
    actors: structuredClone(previous.actors),
    ...(previous.areaAttack !== undefined && {
      areaAttack: structuredClone(previous.areaAttack),
    }),
    ...(previous.opportunities && {
      opportunities: structuredClone(previous.opportunities),
    }),
  };
  const actor = state.actors.find(
    (actor) => actor.fighter.id === decision.actor,
  )!;
  const details: Detail[] = [];
  if (ai) details.push({ kind: "AI_DECISION", ...ai });
  const spendsMajor =
    (decision.kind === "technology" &&
      (decision.mode === "projection" || decision.mode === "projectile")) ||
    decision.kind === "creatureArea" ||
    (decision.kind === "attack" && decision.actionCost !== "minor") ||
    [
      "run",
      "sneak",
      "sweep",
      "throwWeapon",
      "prepareReactive",
      "prepareAttack",
      "stabilize",
      "creatureRecover",
      "recover",
      "guard",
      "aim",
      "feint",
      "flee",
    ].includes(decision.kind) ||
    (decision.kind === "weaponControl" &&
      weaponControlCost(actor.fighter, decision.operation)?.action === "major");
  // Charge the declared Major once, before any action effect or queued reaction.
  // Continuations and the second paired strike never declare another Major.
  if (
    state.setup.rules.statusEffectsVersion &&
    actor.major &&
    spendsMajor &&
    actor.fighter.conditions?.some((c) => c.id === "bleeding")
  ) {
    actor.fighter.health--;
    details.push({
      kind: "BLEEDING_MAJOR",
      actor: decision.actor,
      amount: 1,
      health: actor.fighter.health,
    });
    if (!alive(actor.fighter)) {
      actor.major = false;
      actor.ended = true;
      actor.prepared = null;
      details.push({
        kind: "ACTION_INTERRUPTED",
        actor: decision.actor,
        reason: "bleeding_incapacitated",
      });
      state.outcome ??= outcomeFor(state);
      advance(state, details);
      state.sequence++;
      return { state, decision, details };
    }
  }
  const executeAttack = (
    attacker: typeof actor,
    defender: typeof actor,
    weaponId?: string,
    prepaid = false,
    profile?: AttackProfileId,
  ) => {
    const original = attacker.fighter;
    const pair =
      !prepaid &&
      decision.kind === "attack" &&
      decision.actor === original.id &&
      usesDaggerPair(original);
    if (pair) {
      state.pairedAttack = {
        actor: original.id,
        target: defender.fighter.id,
        ...(!weaponId ? { weaponId: reserveWeapon(original)!.model.id } : {}),
        ...(decision.actionCost ? { actionCost: decision.actionCost } : {}),
        ...(profile && { profile }),
      };
      details.push({
        kind: "DAGGER_PAIR",
        actor: original.id,
        target: defender.fighter.id,
        cost: profile === "contained" ? 0 : 1,
      });
    }
    const dagger = weaponId
      ? equippedAttacks(original).find((entry) => entry.weaponId === weaponId)
          ?.item
      : undefined;
    const result = declareAttack(
      dagger
        ? {
            ...original,
            weapon: dagger,
            groundWeapons: undefined,
            hands: undefined,
            energy: undefined,
          }
        : original,
      defender.fighter,
      state.rng,
      state.setup.rules,
      undefined,
      false,
      prepaid,
      profile,
    );
    const creatureAction = original.actorType === "creature" && weaponId;
    if (creatureAction) {
      attacker.fighter = {
        ...original,
        health: result.attacker.health,
        vigor: result.attacker.vigor,
        ...(result.attacker.conditions && {
          conditions: result.attacker.conditions,
        }),
      };
    } else {
      attacker.fighter = dagger
        ? {
            ...result.attacker,
            weapon: original.weapon,
            ...(original.groundWeapons && {
              groundWeapons: original.groundWeapons,
            }),
            ...(original.hands && { hands: original.hands }),
            ...(original.reserveWeapon
              ? { reserveWeapon: result.attacker.weapon }
              : { stowedDagger: result.attacker.weapon }),
            ...(original.energy ? { energy: original.energy } : {}),
          }
        : result.attacker;
      if (dagger && !original.energy) delete attacker.fighter.energy;
      if (dagger && !original.hands) delete attacker.fighter.hands;
      if (dagger && !original.groundWeapons)
        delete attacker.fighter.groundWeapons;
    }
    defender.fighter = result.defender;
    state.pending =
      dagger && result.impact
        ? { ...result.impact, alternateWeapon: dagger.model }
        : result.impact;
    state.rng = result.rng;
    if (
      state.pending &&
      decision.kind === "attack" &&
      decision.actionCost === "minor" &&
      attacker.fighter.id === decision.actor
    )
      state.pending.actionCost = "minor";
    details.push({
      ...result.event,
      actor: attacker.fighter.id,
      targetActor: defender.fighter.id,
    });
    reportUnresolved(state, details, result.unresolved);
  };

  function sweepTargets(
    attacker: typeof actor,
    targetIds: string[],
    model: NonNullable<ReturnType<typeof attackWeapon>>,
    roll: number,
    first: boolean,
  ) {
    while (targetIds.length && !state.outcome) {
      const id = targetIds.shift()!;
      const defender = state.actors.find((entry) => entry.fighter.id === id)!;
      if (!alive(defender.fighter)) continue;
      const result = declareAttack(
        attacker.fighter,
        defender.fighter,
        state.rng,
        state.setup.rules,
        {
          model,
          roll,
          first,
          surcharge: state.setup.maneuvers!.sweepSurcharge!,
        },
        false,
        false,
        state.setup.rules.attackProfilesVersion &&
          attacker.fighter.actorType !== "creature"
          ? "precise"
          : undefined,
      );
      first = false;
      attacker.fighter = result.attacker;
      defender.fighter = result.defender;
      state.rng = result.rng;
      details.push({
        ...result.event,
        actor: attacker.fighter.id,
        targetActor: id,
      });
      reportUnresolved(state, details, result.unresolved);
      if (result.impact) {
        state.pending = {
          ...result.impact,
          sweep: { model, remaining: targetIds },
        };
        return;
      }
    }
  }

  switch (decision.kind) {
    case "creatureArea": {
      const model = actor.fighter.creatureActions!.find(
        (a) => a.model.id === decision.weaponId && a.area,
      )!.model;
      actor.major = false;
      actor.prepared = null;
      actor.fighter.vigor -= attackVigorCost(model);
      const test = rollPercentile(state.rng);
      state.rng = test.rng;
      const targets = state.actors
        .filter(
          (a) =>
            a.zone === actor.zone &&
            a.fighter.id !== decision.actor &&
            alive(a.fighter),
        )
        .map((a) => a.fighter.id)
        .sort();
      state.areaAttack = {
        actor: decision.actor,
        model,
        paidCost: attackVigorCost(model),
        roll: test.roll,
        capacity: attackSkill(actor.fighter, model).capacity,
        remaining: targets,
        ranged: false,
      };
      details.push({
        kind: "AREA_DECLARED",
        actor: decision.actor,
        weapon: model.label,
        targets,
        roll: test.roll,
        cost: attackVigorCost(model),
      });
      break;
    }
    case "technology": {
      const device = actor.fighter.technology!;
      if (decision.mode === "activate" || decision.mode === "deactivate") {
        actor.minor = false;
        device.active = decision.mode === "activate";
        details.push({
          kind: "TECHNOLOGY_CONTROL",
          actor: decision.actor,
          active: device.active,
          remaining: device.remaining,
        });
        break;
      }
      actor.major = false;
      actor.prepared = null;
      actor.fighter.vigor -= 2;
      device.remaining--;
      const ranged = decision.mode === "projectile",
        model = ranged ? device.model.projectile! : device.model.area!;
      const targets = (
        ranged
          ? state.actors.filter((a) => a.fighter.id === decision.target)
          : state.actors.filter(
              (a) =>
                a.zone === actor.zone &&
                a.fighter.id !== decision.actor &&
                alive(a.fighter),
            )
      )
        .map((a) => a.fighter.id)
        .sort();
      const test = rollPercentile(state.rng);
      state.rng = test.rng;
      let capacity = attackSkill(actor.fighter, model).capacity;
      if (
        ranged &&
        actor.preparation &&
        actor.preparation.aimTurn === actor.preparation.turn
      ) {
        const [bonus, next] = rollDie(state.rng, 20);
        state.rng = next;
        capacity += bonus;
        actor.preparation!.aimTurn = null;
        details.push({
          kind: "AIM_CONSUMED",
          actor: decision.actor,
          roll: bonus,
        });
      }
      state.areaAttack = {
        actor: decision.actor,
        model,
        paidCost: 2,
        roll: test.roll,
        capacity,
        remaining: targets,
        ranged,
      };
      details.push({
        kind: "TECHNOLOGY_DECLARED",
        actor: decision.actor,
        mode: decision.mode,
        targets,
        roll: test.roll,
        capacity,
        cost: 2,
        remaining: device.remaining,
      });
      break;
    }
    case "guard":
    case "aim":
    case "feint": {
      actor.major = false;
      const amount = Math.min(2, actor.fighter.vigorMax - actor.fighter.vigor);
      actor.fighter.vigor += amount;
      details.push({
        kind: "ACTIVE_RECOVERY",
        actor: decision.actor,
        method: decision.kind,
        amount,
        vigor: actor.fighter.vigor,
      });
      const preparation = actor.preparation!;
      if (decision.kind === "guard") {
        preparation.guardUntil = preparation.turn + 1;
        details.push({
          kind: "GUARD_ADOPTED",
          actor: decision.actor,
          untilTurn: preparation.guardUntil,
        });
      } else if (decision.kind === "aim") {
        preparation.aimTurn = preparation.turn + 1;
        details.push({
          kind: "AIM_PREPARED",
          actor: decision.actor,
          usableTurn: preparation.aimTurn,
        });
      } else {
        const target = state.actors.find(
          (a) => a.fighter.id === decision.target,
        )!;
        const result = resolveOpposedTest(
          {
            id: decision.actor,
            capacity: socialCombatCapacity(actor.fighter, "deception")!,
          },
          {
            id: decision.target,
            capacity: socialCombatCapacity(target.fighter, "intuition")!,
          },
          state.rng,
        );
        state.rng = result.rng;
        details.push({
          kind: "FEINT",
          actor: decision.actor,
          target: decision.target,
          winner: result.winner,
          rolls: result.rolls,
        });
        if (
          result.winner === decision.actor &&
          legalFeintDefenses(actor.fighter, target.fighter, state.setup.rules)
            .length
        )
          state.feint = {
            version: activePreparationVersion,
            actor: decision.actor,
            defender: decision.target,
          };
      }
      break;
    }
    case "sweep": {
      actor.major = false;
      const model = attackWeapon(actor.fighter)!;
      const test = rollPercentile(state.rng);
      state.rng = test.rng;
      const ids = state.actors
        .filter(
          (other) =>
            other.zone === actor.zone &&
            alive(other.fighter) &&
            isPlayerTeam(state.setup, other.fighter.id) !==
              isPlayerTeam(state.setup, actor.fighter.id),
        )
        .map((other) => other.fighter.id);
      sweepTargets(actor, ids, model, test.roll, true);
      break;
    }
    case "attack":
    case "move":
    case "run":
    case "sneak": {
      let avoidOpportunity = false;
      if (decision.kind === "sneak") {
        const cost = state.setup.maneuvers!.sneakVigor;
        actor.fighter.vigor -= cost;
        const target = combatSkill(
          actor.fighter,
          "dodge",
          !!state.setup.rules.calculationVersion,
        );
        const test = rollPercentile(state.rng);
        state.rng = test.rng;
        const grade =
          state.setup.rules.calculationVersion === currentCalculationVersion
            ? classifyCurrent(test.roll, target)
            : classify(test.roll, target);
        avoidOpportunity = grade !== "miss" && grade !== "fumble";
        details.push({
          kind: "SNEAK",
          actor: decision.actor,
          roll: test.roll,
          target,
          grade,
          cost,
        });
      }
      const waiting = avoidOpportunity
        ? []
        : opportunityCandidates(state, decision);
      const prepared = preparedCandidates(state, decision);
      if ((waiting.length || prepared.length) && state.opportunities) {
        state.opportunities.continuation = {
          action: decision,
          waiting,
          prepared,
          ...(avoidOpportunity && { avoidsOpportunity: true }),
          ...(state.setup.rules.opportunityTriggerVersion && {
            reason:
              decision.kind === "attack"
                ? ("reach-advantage" as const)
                : ("zone-exit" as const),
          }),
        };
        if (waiting.length)
          details.push({
            kind:
              state.setup.rules.opportunityTriggerVersion &&
              decision.kind === "attack"
                ? "REACH_ADVANTAGE_WINDOW"
                : "OPPORTUNITY_WINDOW",
            waiting: [...waiting],
          });
      } else {
        finishTrigger(
          state,
          decision,
          executeAttack,
          details,
          avoidOpportunity,
        );
      }
      break;
    }
    case "prepareReactive":
      actor.major = false;
      actor.ended = true;
      actor.prepared = {
        trigger: decision.trigger,
        ...(decision.profile && { profile: decision.profile }),
        weaponId: decision.weaponId ?? attackWeapon(actor.fighter)!.id,
      };
      details.push({
        kind: "PREPARED_ATTACK",
        actor: decision.actor,
        ...actor.prepared,
      });
      break;
    case "prepareAttack":
    case "prepareBreathe":
      if (decision.kind === "prepareBreathe") actor.minor = false;
      else actor.major = false;
      actor.prepared = {
        target: decision.target,
        ...("profile" in decision &&
          decision.profile && { profile: decision.profile }),
        trigger: decision.trigger,
        ...(decision.kind === "prepareBreathe" && {
          action: "breathe" as const,
        }),
      };
      details.push({
        kind:
          decision.kind === "prepareBreathe"
            ? "PREPARED_BREATHE"
            : "PREPARED_ATTACK",
        actor: decision.actor,
        target: decision.target,
        trigger: decision.trigger,
      });
      break;
    case "opportunity": {
      if (state.counter) {
        const counter = state.counter;
        state.counter = null;
        details.push({
          kind: "TALENT_DECISION",
          actor: decision.actor,
          talent: counter.talent,
          accepted: decision.accept,
        });
        if (decision.accept) {
          const target = state.actors.find(
            (a) => a.fighter.id === counter.target,
          )!;
          executeAttack(
            actor,
            target,
            counter.weaponId,
            false,
            decision.profile,
          );
          const impact = state.pending as z.infer<typeof pendingImpact> | null;
          if (impact) impact.reaction = "talent";
        }
        break;
      }
      const opportunities = state.opportunities!;
      const queued = opportunities.continuation!;
      const target = state.actors.find(
        (target) => target.fighter.id === queued.action.actor,
      )!;
      queued.waiting.shift();
      details.push({
        kind: "OPPORTUNITY_DECISION",
        actor: decision.actor,
        accepted: decision.accept,
        ...(queued.reason && { reason: queued.reason }),
      });
      if (decision.accept) {
        opportunities.used.push([decision.actor, target.fighter.id]);
        executeAttack(actor, target, undefined, false, decision.profile);
      }
      break;
    }
    case "stabilize": {
      const target = state.actors.find(
        (actor) => actor.fighter.id === decision.target,
      )!;
      const test = rollPercentile(state.rng);
      const grade = (
        state.setup.rules.calculationVersion === currentCalculationVersion
          ? classifyCurrent
          : classify
      )(
        test.roll,
        combatSkill(
          actor.fighter,
          "firstAid",
          !!state.setup.rules.calculationVersion,
        ),
      );
      state.rng = test.rng;
      actor.major = false;
      target.stabilized = grade !== "miss" && grade !== "fumble";
      details.push({
        kind: "FIRST_AID",
        actor: decision.actor,
        target: decision.target,
        roll: test.roll,
        grade,
      });
      if (grade === "fumble" && state.setup.rules.fumbleConsequences) {
        const result = applyConsequence(
          actor.fighter,
          "fumble-consequences",
          state.setup.rules.tables,
          state.rng,
        );
        actor.fighter = result.subject;
        state.rng = result.rng;
        if (result.rule) reportUnresolved(state, details, [result.rule]);
        if (result.result)
          details.push({
            kind: "CONSEQUENCE",
            actor: decision.actor,
            ...result.result,
          });
      }
      break;
    }
    case "standUp": {
      actor.minor = false;
      actor.fighter = {
        ...actor.fighter,
        conditions: actor.fighter.conditions?.filter(
          (c) => c.id !== "knocked_down",
        ),
      };
      details.push({ kind: "STAND_UP", actor: decision.actor });
      break;
    }
    case "defend": {
      if (state.feint) {
        const feint = state.feint;
        const cost = describeDefense(
          actor.fighter,
          decision.defense,
          state.setup.rules,
        ).cost;
        actor.fighter.vigor -= cost;
        state.feint = null;
        details.push({
          kind: "FEINT_REACTION",
          actor: decision.actor,
          source: feint.actor,
          defense: decision.defense,
          cost,
          vigor: actor.fighter.vigor,
        });
        break;
      }
      const impact = state.pending!;
      const attacker = state.actors.find(
        (actor) => actor.fighter.id === impact.attacker,
      )!;
      const routes = state.setup.rules.dodgeRoutes;
      const destination =
        state.setup.rules.dodgeDisplacement &&
        routes &&
        Object.hasOwn(routes, actor.zone)
          ? routes[actor.zone]
          : undefined;
      const result = resolveImpact(
        impact,
        attacker.fighter,
        actor.fighter,
        decision.defense,
        state.setup.rules,
        destination !== undefined,
        !!actor.preparation?.guardUntil,
      );
      actor.fighter = result.defender;
      consumeStunnedMinor(actor, details);
      state.pending = null;
      state.rng = result.rng;
      details.push({
        kind: "DEFENSE",
        actor: impact.defender,
        attacker: impact.attacker,
        ...result.event,
      });
      if (
        decision.defense === "dodge" &&
        result.event.success &&
        destination !== undefined
      ) {
        const from = actor.zone;
        actor.zone = destination;
        details.push({
          kind: "DODGE_MOVE",
          actor: actor.fighter.id,
          from,
          zone: destination,
        });
      }
      reportUnresolved(state, details, result.unresolved);
      const talentId =
        decision.defense === "parry"
          ? "riposte"
          : decision.defense === "dodge"
            ? "agile_counterattack"
            : null;
      const talent = actor.fighter.capabilities?.talents.find(
        (t) => t.id === talentId,
      );
      const grade = result.event.grade;
      if (
        talent &&
        (grade === "critical" ||
          grade === "quarter" ||
          (talent.level === 2 && grade === "half")) &&
        alive(actor.fighter) &&
        alive(attacker.fighter) &&
        actor.zone === attacker.zone &&
        !actor.fighter.conditions?.some((c) => c.blocksReactions)
      ) {
        const weapon = equippedAttacks(actor.fighter).find((e) =>
          canAttack(
            {
              ...actor.fighter,
              weapon: e.item,
              hands: undefined,
              energy: e.weaponId ? undefined : actor.fighter.energy,
            },
            state.setup.rules,
          ),
        );
        if (weapon) {
          state.counter = {
            actor: actor.fighter.id,
            target: attacker.fighter.id,
            talent: talentId as "riposte" | "agile_counterattack",
            ...(weapon.weaponId ? { weaponId: weapon.weaponId } : {}),
          };
          details.push({
            kind: "TALENT_WINDOW",
            actor: actor.fighter.id,
            target: attacker.fighter.id,
            talent: talentId,
            level: talent.level,
          });
        }
      }
      if (impact.sweep)
        sweepTargets(
          attacker,
          [...impact.sweep.remaining],
          impact.sweep.model,
          impact.roll,
          false,
        );
      break;
    }
    case "throwWeapon": {
      const original = actor.fighter;
      const item =
        decision.slot === "weapon" ? original.weapon : reserveWeapon(original)!;
      const target = state.actors.find(
        (entry) => entry.fighter.id === decision.target,
      )!;
      const model = { ...item.model, damage: item.model.damage };
      const rules = state.setup.rules.combatVersion
        ? state.setup.rules
        : {
            ...state.setup.rules,
            resistance: {
              ...state.setup.rules.resistance!,
              [decision.actor]: {
                ...state.setup.rules.resistance![decision.actor]!,
                weaponSkills: undefined,
                associatedAttribute: original.throwing?.attribute ?? 0,
                mastery: original.throwing?.mastery ?? 0,
              },
            },
          };
      if (!state.setup.rules.combatVersion)
        delete rules.resistance![decision.actor]!.weaponSkills;
      const projection = {
        ...original,
        weapon: { ...item, model },
        hands: undefined,
        groundWeapons: undefined,
        energy: undefined,
      };
      const result = declareAttack(
        projection,
        target.fighter,
        state.rng,
        rules,
        undefined,
        true,
        false,
        rules.attackProfilesVersion && original.actorType !== "creature"
          ? "precise"
          : undefined,
        !!actor.preparation &&
          actor.preparation.aimTurn === actor.preparation.turn,
      );
      if (
        actor.preparation &&
        actor.preparation.aimTurn === actor.preparation.turn
      ) {
        actor.preparation.aimTurn = null;
        details.push({ kind: "AIM_CONSUMED", actor: decision.actor });
      }
      actor.fighter = {
        ...original,
        health: result.attacker.health,
        recovery: result.attacker.recovery,
        vigor: result.attacker.vigor,
        ...(result.attacker.conditions && {
          conditions: result.attacker.conditions,
        }),
      };
      const hands = handLoadout(original);
      actor.fighter.hands = {
        right: hands.right === decision.slot ? null : hands.right,
        left: hands.left === decision.slot ? null : hands.left,
      };
      actor.fighter.groundWeapons = [
        ...(original.groundWeapons ?? []),
        { slot: decision.slot, zone: target.zone },
      ];
      actor.prepared = null;
      actor.major = false;
      target.fighter = result.defender;
      state.rng = result.rng;
      state.pending = result.impact
        ? { ...result.impact, alternateWeapon: model, thrown: true }
        : null;
      details.push({
        ...result.event,
        actor: decision.actor,
        targetActor: decision.target,
        maneuver: "throw",
      });
      details.push({
        kind: "WEAPON_THROWN",
        actor: decision.actor,
        slot: decision.slot,
        weapon: model.label,
        zone: target.zone,
      });
      reportUnresolved(state, details, result.unresolved);
      break;
    }
    case "pickUpWeapon": {
      actor.minor = false;
      actor.fighter.groundWeapons = actor.fighter.groundWeapons!.filter(
        (entry) => entry.slot !== decision.slot,
      );
      const hands = handLoadout(actor.fighter);
      if (decision.destination !== "stowed") {
        const item =
          decision.slot === "weapon"
            ? actor.fighter.weapon
            : reserveWeapon(actor.fighter)!;
        actor.fighter.hands = item.model.twoHanded
          ? { right: decision.slot, left: decision.slot }
          : { ...hands, [decision.destination]: decision.slot };
      }
      details.push({
        kind: "WEAPON_PICKED_UP",
        actor: decision.actor,
        slot: decision.slot,
        destination: decision.destination,
      });
      break;
    }
    case "equipHands": {
      actor.minor = false;
      actor.fighter.hands = { right: decision.right, left: decision.left };
      actor.prepared = null;
      details.push({
        kind: "EQUIP_HANDS",
        actor: decision.actor,
        right: decision.right,
        left: decision.left,
      });
      break;
    }
    case "swapWeapon": {
      const previous = actor.fighter.weapon;
      const next = reserveWeapon(actor.fighter)!;
      actor.fighter.weapon = next;
      actor.fighter.reserveWeapon = previous;
      delete actor.fighter.stowedDagger;
      actor.minor = false;
      details.push({
        kind: "SWAP_WEAPON",
        actor: decision.actor,
        from: previous.model.label,
        to: next.model.label,
      });
      break;
    }
    case "weaponControl": {
      const { fighter, cost } = operateWeapon(
        actor.fighter,
        decision.operation,
      );
      actor.fighter = fighter;
      if (cost.action !== "none") actor[cost.action] = false;
      details.push({
        kind: "WEAPON_CONTROL",
        actor: decision.actor,
        operation: decision.operation,
        actionCost: cost.action,
        vigorCost: cost.vigor,
        energyCost: cost.energy,
      });
      break;
    }
    case "kick": {
      const cost = state.setup.maneuvers!.kickVigor;
      actor.minor = false;
      actor.fighter.vigor -= cost;
      actor.kicked = decision.target;
      details.push({
        kind: "KICK",
        actor: decision.actor,
        target: decision.target,
        cost,
      });
      break;
    }
    case "inject": {
      const recipient = state.actors.find(
        (entry) => entry.fighter.id === decision.target,
      )!;
      const resource = decision.item === "medical" ? "health" : "vigor";
      const before = recipient.fighter[resource];
      const faces: number[] = [];
      if (decision.item === "medical") {
        for (let index = 0; index < 2; index++) {
          const [face, rng] = rollDie(state.rng, 6);
          state.rng = rng;
          faces.push(face);
        }
        recipient.fighter.health = Math.min(
          recipient.fighter.healthMax,
          before + faces[0]! + faces[1]! + 4,
        );
        if (before <= 0 && alive(recipient.fighter))
          recipient.stabilized = false;
      } else {
        recipient.fighter.vigor = recipient.fighter.vigorMax;
      }
      actor.minor = false;
      const inventory = actor.fighter.injections!;
      actor.fighter.injections = {
        ...inventory,
        [decision.item]: inventory[decision.item] - 1,
      };
      details.push({
        kind: "INJECTION",
        actor: decision.actor,
        target: decision.target,
        item: decision.item,
        resource,
        before,
        after: recipient.fighter[resource],
        faces,
        remaining: actor.fighter.injections[decision.item],
      });
      break;
    }
    case "breathe":
      actor.minor = false;
      actor.fighter.vigor++;
      if (state.setup.rules.combatVersion)
        details.push({
          kind: "RECOVERY",
          actor: decision.actor,
          amount: 1,
          roll: null,
          method: "breathe",
        });
      break;
    case "creatureRecover": {
      const roll = rollDice(actor.fighter.creatureRecovery!, state.rng);
      state.rng = roll.rng;
      const amount = Math.min(
        roll.total,
        actor.fighter.vigorMax - actor.fighter.vigor,
      );
      actor.fighter.vigor += amount;
      actor.major = false;
      details.push({
        kind: "RECOVERY",
        actor: decision.actor,
        amount,
        roll: roll.total,
        expression: actor.fighter.creatureRecovery!,
      });
      break;
    }
    case "recover":
      actor.major = false;
      actor.ended = true;
      actor.fighter.recovery = "resting";
      break;
    case "end":
      actor.ended = true;
      break;
    case "flee":
      actor.major = false;
      state.outcome = "escaped_encounter";
      break;
  }

  while (
    state.opportunities?.continuation &&
    !state.counter &&
    !state.pending &&
    !state.outcome
  ) {
    const queued = state.opportunities.continuation;
    if (
      !state.pending &&
      queued.movementFinished &&
      state.setup.rules.opportunityTriggerVersion ===
        "zone-entry-opportunity-v1"
    ) {
      const eligible = new Set(
        opportunityCandidates(state, queued.action, true),
      );
      queued.waiting = queued.waiting.filter((id) => eligible.has(id));
    }
    const provoking = state.actors.find(
      (actor) => actor.fighter.id === queued.action.actor,
    )!;
    while (
      !state.pending &&
      !state.outcome &&
      alive(provoking.fighter) &&
      queued.prepared?.length
    ) {
      const id = queued.prepared.shift()!;
      const ready = state.actors.find((actor) => actor.fighter.id === id)!;
      const preparation = ready.prepared;
      ready.prepared = null;
      const fighter = ready.fighter;
      const canReact =
        alive(fighter) &&
        fighter.recovery === "none" &&
        !fighter.conditions?.some(
          (condition) => condition.blocksReactions || condition.blocksActions,
        );
      const selectedWeapon =
        preparation && "weaponId" in preparation
          ? equippedAttacks(fighter).find(
              ({ item }) => item.model.id === preparation.weaponId,
            )
          : undefined;
      const breathing =
        preparation &&
        "action" in preparation &&
        preparation.action === "breathe";
      const executed =
        !!preparation &&
        canReact &&
        (!("weaponId" in preparation) ||
          (!!selectedWeapon &&
            ((state.setup.rules.combatVersion &&
              fighter.actorType === "creature") ||
              [handLoadout(fighter).right, handLoadout(fighter).left].includes(
                selectedWeapon.weaponId ? "reserve" : "weapon",
              )))) &&
        (breathing
          ? fighter.vigor < fighter.vigorMax
          : selectedWeapon
            ? canAttack(
                {
                  ...fighter,
                  weapon: selectedWeapon.item,
                  hands: undefined,
                  groundWeapons: undefined,
                  energy: selectedWeapon.weaponId ? undefined : fighter.energy,
                },
                state.setup.rules,
                false,
                false,
                preparation?.profile,
              )
            : canAttack(
                fighter,
                state.setup.rules,
                false,
                false,
                preparation?.profile,
              ));
      details.push({ kind: "PREPARATION_TRIGGERED", actor: id, executed });
      if (executed && breathing) {
        fighter.vigor++;
        details.push({ kind: "PREPARED_RECOVERY", actor: id, amount: 1 });
      } else if (executed)
        executeAttack(
          ready,
          provoking,
          selectedWeapon?.weaponId,
          false,
          preparation?.profile,
        );
    }
    if (
      !state.pending &&
      !queued.movementFinished &&
      !queued.avoidsOpportunity
    ) {
      const eligible = new Set(opportunityCandidates(state, queued.action));
      queued.waiting = queued.waiting.filter((id) => eligible.has(id));
    }
    if (
      !state.pending &&
      (!alive(provoking.fighter) || state.outcome || !queued.waiting.length)
    ) {
      state.opportunities.continuation = null;
      if (!state.outcome && !queued.movementFinished)
        finishTrigger(
          state,
          queued.action,
          executeAttack,
          details,
          queued.avoidsOpportunity,
        );
    } else {
      break;
    }
  }
  while (
    state.areaAttack &&
    !state.pending &&
    !state.counter &&
    !state.outcome
  ) {
    const area = state.areaAttack,
      source = state.actors.find((a) => a.fighter.id === area.actor)!;
    const nextId = area.remaining.shift();
    if (!nextId || !alive(source.fighter)) {
      state.areaAttack = null;
      break;
    }
    const target = state.actors.find((a) => a.fighter.id === nextId)!;
    if (!alive(target.fighter)) continue;
    const result = declareAttack(
      source.fighter,
      target.fighter,
      state.rng,
      {
        ...state.setup.rules,
        attackProfilesVersion: undefined,
        criticalInjuries:
          area.model.damageType === "thermal"
            ? false
            : state.setup.rules.criticalInjuries,
      },
      {
        model: area.model,
        roll: area.roll,
        first: false,
        surcharge: 0,
        fullDamage: true,
        capacity: area.capacity,
      },
    );
    source.fighter = result.attacker;
    target.fighter = result.defender;
    state.rng = result.rng;
    state.pending = result.impact
      ? {
          ...result.impact,
          alternateWeapon: area.model,
          ranged: area.ranged,
          allowFriendly: true,
        }
      : null;
    details.push({
      ...result.event,
      cost: area.paidCost ?? 0,
      ...(area.paidCost &&
        area.model.damageType === "thermal" && { chargeCost: 1 }),
      actor: source.fighter.id,
      targetActor: nextId,
    });
    area.paidCost = 0;
    if (!area.remaining.length) state.areaAttack = null;
  }
  // Only actual zone changes in this action trigger coils: never initial spawn,
  // reload, activation, remaining in a zone or moving a coil owner toward others.
  if (state.setup.rules.technologyVersion)
    for (const mover of [...state.actors].sort((a, b) =>
      a.fighter.id.localeCompare(b.fighter.id),
    )) {
      if (
        previous.actors.find((a) => a.fighter.id === mover.fighter.id)?.zone ===
        mover.zone
      )
        continue;
      if (
        !details.some(
          (d) =>
            d.kind === "ZONE_ENTRY" &&
            d.actor === mover.fighter.id &&
            d.zone === mover.zone,
        )
      )
        checkCoilEntry(
          state,
          mover,
          previous.actors.find((a) => a.fighter.id === mover.fighter.id)!.zone,
          details,
        );
    }
  if (
    state.pending &&
    [state.pending.attacker, state.pending.defender].some(
      (id) => !alive(state.actors.find((a) => a.fighter.id === id)!.fighter),
    )
  )
    state.pending = null;
  if (
    state.counter &&
    [state.counter.actor, state.counter.target].some(
      (id) => !alive(state.actors.find((a) => a.fighter.id === id)!.fighter),
    )
  )
    state.counter = null;
  if (
    state.opportunities?.continuation &&
    !alive(
      state.actors.find(
        (a) => a.fighter.id === state.opportunities!.continuation!.action.actor,
      )!.fighter,
    )
  )
    state.opportunities.continuation = null;
  state.outcome ??= outcomeFor(state);
  if (!state.pending && !state.counter && state.pairedAttack) {
    const queued = state.pairedAttack;
    state.pairedAttack = null;
    const striker = state.actors.find((a) => a.fighter.id === queued.actor)!;
    const target = state.actors.find((a) => a.fighter.id === queued.target)!;
    const item = equippedAttacks(striker.fighter).find(
      (e) => e.weaponId === queued.weaponId,
    )?.item;
    if (
      !state.outcome &&
      alive(target.fighter) &&
      target.zone === striker.zone &&
      item &&
      canAttack(
        {
          ...striker.fighter,
          weapon: item,
          hands: undefined,
          energy: undefined,
        },
        state.setup.rules,
        false,
        true,
        queued.profile,
      )
    ) {
      executeAttack(striker, target, queued.weaponId, true, queued.profile);
      const nextImpact = state.pending as z.infer<typeof pendingImpact> | null;
      if (nextImpact && queued.actionCost)
        nextImpact.actionCost = queued.actionCost;
    } else
      details.push({
        kind: "ACTION_INTERRUPTED",
        actor: queued.actor,
        reason: "paired_attack_unavailable",
      });
  }
  state.outcome ??= outcomeFor(state);
  if (!state.opportunities?.continuation) advance(state, details);
  state.sequence++;
  return { state, decision, details };
}

export function resolveAction(
  previous: TacticalState,
  input: unknown,
  aiInput?: unknown,
) {
  const { state, decision, details } = stepTacticalAction(
    previous,
    input,
    aiInput,
  );
  const status =
    state.outcome === "failed_engine" ||
    state.outcome === "censored_round_limit"
      ? state.outcome
      : state.outcome
        ? "completed_reduced_model"
        : "running";
  return {
    state: state as TacticalState,
    event: {
      sequence: state.sequence,
      round: previous.round,
      phase: previous.phase,
      action: decision,
      details,
      beforeHash: stateHash(previous),
      afterHash: stateHash(state),
      changes: {
        actors: state.actors.filter(
          (actor, index) =>
            canonicalJson(actor) !== canonicalJson(previous.actors[index]!),
        ),
        rng: state.rng,
        ...(state.aiRng && { aiRng: state.aiRng }),
        pending: state.pending,
        ...(state.areaAttack !== undefined && { areaAttack: state.areaAttack }),
        ...(state.feint !== undefined && { feint: state.feint }),
        ...(state.counter !== undefined && { counter: state.counter }),
        ...(state.pairedAttack !== undefined && {
          pairedAttack: state.pairedAttack,
        }),
        ...(state.opportunities && { opportunities: state.opportunities }),
        phase: state.phase,
        round: state.round,
        outcome: state.outcome,
      },
      status,
    },
  };
}

const replayEvent = z.object({
  sequence: count.min(1),
  beforeHash: z.string().regex(/^[a-f0-9]{64}$/),
  afterHash: z.string().regex(/^[a-f0-9]{64}$/),
  changes: z.strictObject({
    areaAttack: stateSchema.shape.areaAttack,
    feint: stateSchema.shape.feint,
    aiRng: rngState.optional(),
    counter: stateSchema.shape.counter,
    pairedAttack: stateSchema.shape.pairedAttack,
    actors: z.array(combatant),
    rng: rngState,
    pending: pendingImpact.nullable(),
    opportunities: opportunityState.optional(),
    phase,
    round: count.min(1),
    outcome: outcomes.nullable(),
  }),
});

export function replayTacticalEvent(previous: TacticalState, input: unknown) {
  const event = replayEvent.parse(input);
  if (
    previous.outcome ||
    previous.sequence + 1 !== event.sequence ||
    stateHash(previous) !== event.beforeHash
  ) {
    throw new RangeError("El evento no continúa este replay");
  }
  const changes = new Map(
    event.changes.actors.map((actor) => [actor.fighter.id, actor]),
  );
  if (
    changes.size !== event.changes.actors.length ||
    [...changes.keys()].some(
      (id) => !previous.actors.some((actor) => actor.fighter.id === id),
    )
  ) {
    throw new RangeError("Cambios de combatientes inválidos");
  }
  const state = restoreTacticalEncounter({
    ...previous,
    ...event.changes,
    sequence: event.sequence,
    actors: previous.actors.map(
      (actor) => changes.get(actor.fighter.id) ?? actor,
    ),
  });
  if (stateHash(state) !== event.afterHash)
    throw new RangeError("Hash de replay incorrecto");
  return state;
}
