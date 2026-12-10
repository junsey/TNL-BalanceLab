import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog,
} from "../../fixtures/src/playtest-encounters.ts";
import { playtestProfile } from "../src/playtest-profile.ts";
import {
  playtestArena,
  playtestSpawnZones,
  startPlaytestEncounter,
  actPlaytestEncounter,
  abandonPlaytestEncounter,
  finalizePlaytestEncounter,
  playtestLevels,
  type PlaytestEncounterProvider,
} from "../src/playtest-encounters.ts";
import {
  restoreTacticalEncounter,
  startTacticalEncounter,
  tacticalDistance,
  getLegalActions,
  type TacticalState,
} from "../src/tactical.ts";
import { replayTacticalEvent } from "../src/tactical.ts";
import { chooseTacticalAction, standardProfile } from "../src/automation.ts";
import { stateHash } from "../src/state.ts";

const now = "2026-11-29T14:00:00.000Z";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import { terminalFixtureState } from "./helpers/terminal-state.ts";
test("Playtest: Respirar con Mayor gastada termina el turno, conserva reacción y replay idempotente", () => {
  let p = watchmanPlaytestFixture();
  // Entry reactions can now stop enemy automation before the player's turn.
  // This fixture specifically needs a normal player turn, not a reaction.
  for (let seed = 0; seed < 100; seed++) {
    p = watchmanPlaytestFixture();
    startPlaytestEncounter(
      p,
      {
        operationId: randomUUID(),
        expectedRevision: p.revision,
        kind: "random",
        level: null,
      },
      provider,
      { id: randomUUID(), seed: "spent-breathe-" + seed, now },
    );
    const state = restoreTacticalEncounter(p.encounters[0]!.state);
    if (
      getLegalActions(state, state.setup.player).some((a) => a.kind === "end")
    )
      break;
  }
  const e = p.encounters[0]!;
  const before = structuredClone(restoreTacticalEncounter(e.state));
  const actor = before.actors.find(
    (a) => a.fighter.id === before.setup.player,
  )!;
  assert.ok(
    getLegalActions(before, actor.fighter.id).some((a) => a.kind === "end"),
  );
  actor.major = false;
  actor.minor = true;
  actor.fighter.vigor = actor.fighter.vigorMax - 1;
  e.state = JSON.parse(JSON.stringify(before));
  const count = e.events.length;
  const request = {
    operationId: randomUUID(),
    encounterId: e.id,
    expectedRevision: e.revision,
    action: { kind: "breathe" as const, actor: actor.fighter.id },
  };
  const result = actPlaytestEncounter(p, request, now);
  const added = e.events.slice(count);
  assert.equal(
    (added[0] as { action: { kind: string } }).action.kind,
    "breathe",
  );
  assert.equal((added[1] as { action: { kind: string } }).action.kind, "end");
  let replay = before;
  for (const event of added) replay = replayTacticalEvent(replay, event);
  assert.equal(stateHash(replay), stateHash(e.state));
  const saved = structuredClone(p);
  assert.deepEqual(actPlaytestEncounter(p, request, now), result);
  assert.deepEqual(p, saved);
  const live = restoreTacticalEncounter(e.state);
  assert.ok(
    live.outcome ||
      live.pending ||
      getLegalActions(live, actor.fighter.id).length,
  );
});
test("Playtest:19 zonas, anillos1/6/12, conectividad, apariciones exteriores únicas y deterministas", () => {
  const zones = playtestArena();
  assert.equal(zones.length, 19);
  assert.deepEqual(
    [0, 1, 2].map(
      (r) =>
        zones.filter(
          (z) =>
            Math.max(Math.abs(z.q), Math.abs(z.r), Math.abs(z.q + z.r)) === r,
        ).length,
    ),
    [1, 6, 12],
  );
  const visited = new Set(["0,0"]);
  for (let i = 0; i < 3; i++)
    for (const a of zones.filter((z) => visited.has(z.id)))
      for (const b of zones)
        if (
          Math.max(
            Math.abs(a.q - b.q),
            Math.abs(a.r - b.r),
            Math.abs(a.q + a.r - b.q - b.r),
          ) === 1
        )
          visited.add(b.id);
  assert.equal(visited.size, 19);
  for (let i = 0; i < 100; i++) {
    const spawn = playtestSpawnZones("spawn" + i, 12);
    assert.equal(new Set(spawn).size, 12);
    assert.deepEqual(spawn, playtestSpawnZones("spawn" + i, 12));
    assert.ok(!spawn.includes("0,0"));
  }
  assert.throws(() => playtestSpawnZones("x", 13));
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    setup = provider.createSetup(c, "random", null, "positions");
  assert.equal(setup.participants[0]!.zone, "0,0");
  assert.deepEqual(setup, provider.createSetup(c, "random", null, "positions"));
  const state = structuredClone(startTacticalEncounter(setup).state);
  const enemy = state.actors.find((a) => a.fighter.id !== c.id)!;
  enemy.zone = "1,0";
  assert.equal(tacticalDistance(state, "0,0", enemy.zone), 1);
  enemy.zone = "0,0";
  assert.equal(tacticalDistance(state, "0,0", enemy.zone), 0);
});
test("Playtest: pausa en acciones/defensas del PJ, IA enemiga, replay y reanudación idénticos", () => {
  const p = watchmanPlaytestFixture(),
    initialRevision = p.revision;
  const request = {
    operationId: randomUUID(),
    expectedRevision: initialRevision,
    kind: "random" as const,
    level: null,
  };
  const context = { id: randomUUID(), seed: "lifecycle-replay", now };
  const op = startPlaytestEncounter(p, request, provider, context),
    e = p.encounters[0]!;
  assert.deepEqual(
    startPlaytestEncounter(p, request, provider, {
      ...context,
      seed: "unused",
    }),
    op,
  );
  assert.throws(
    () =>
      startPlaytestEncounter(
        p,
        { ...request, operationId: randomUUID(), expectedRevision: p.revision },
        provider,
        context,
      ),
    /encuentro activo/,
  );
  let steps = 0;
  while (!e.finalizedAt && steps++ < 1000) {
    const state = restoreTacticalEncounter(e.state),
      decision = chooseTacticalAction(
        state,
        state.setup.player,
        standardProfile,
      );
    assert.ok(
      decision,
      "La IA automática debe detenerse donde el PJ pueda actuar",
    );
    const actionRequest = {
      operationId: randomUUID(),
      encounterId: e.id,
      expectedRevision: e.revision,
      action: decision.action,
    };
    const result = actPlaytestEncounter(p, actionRequest, now);
    assert.deepEqual(actPlaytestEncounter(p, actionRequest, now), result);
    assert.deepEqual(playtestProfile.parse(JSON.parse(JSON.stringify(p))), p);
  }
  assert.ok(e.finalizedAt);
  assert.equal(p.activeEncounterId, null);
  assert.equal(e.finalizedAt, e.restoredAt);
  const initial = (e.initialSnapshot as { tactical: TacticalState }).tactical;
  let replay = initial;
  for (const event of e.events) replay = replayTacticalEvent(replay, event);
  assert.equal(stateHash(replay), stateHash(e.state));
  assert.equal(stateHash(e.finalSnapshot), stateHash(e.state));
  assert.deepEqual(p.characters[0]!.progression.crystals, {
    small: 10 + (e.reward?.crystals.small ?? 0),
    medium: e.reward?.crystals.medium ?? 0,
    large: e.reward?.crystals.large ?? 0,
  });
  assert.equal(
    e.reward?.status,
    e.outcome === "won_encounter" ? "awarded" : "none",
  );
});
test("Playtest: niveles independientes, bloqueados y pendientes; solo victoria desbloquea, máximo5", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!;
  assert.deepEqual(
    playtestLevels(c, playtestLevelCatalog)
      .filter((l) => l.unlocked)
      .map((l) => l.id),
    [1],
  );
  function begin(
    level: number,
    selected: PlaytestEncounterProvider = provider,
  ) {
    return startPlaytestEncounter(
      p,
      {
        operationId: randomUUID(),
        expectedRevision: p.revision,
        kind: "coliseum",
        level,
      },
      selected,
      { id: randomUUID(), seed: "level" + level, now },
    );
  }
  assert.throws(() => begin(2), /bloqueado/);
  const fixtures: PlaytestEncounterProvider = {
    ...provider,
    levels: playtestLevelCatalog.map((l) => ({
      ...l,
      status: "test",
      pack: ["small_stinging_creature"],
    })),
    createSetup: (c, _k, _l, s) => provider.createSetup(c, "random", null, s),
  };
  for (const outcome of [
    "incapacitated",
    "escaped_encounter",
    "dead",
    "lost_control",
    "failed_engine",
    "censored_round_limit",
    "won_encounter",
  ] as const) {
    begin(1, fixtures);
    const e = p.encounters.at(-1)!;
    e.state = JSON.parse(
      JSON.stringify(terminalFixtureState(e.state, outcome)),
    );
    finalizePlaytestEncounter(p, e.id, now);
    assert.deepEqual(c.completedLevels, outcome === "won_encounter" ? [1] : []);
  }
  begin(1, fixtures);
  let e = p.encounters.at(-1)!;
  e.state = JSON.parse(
    JSON.stringify(terminalFixtureState(e.state, "won_encounter")),
  );
  finalizePlaytestEncounter(p, e.id, now);
  assert.deepEqual(c.completedLevels, [1]);
  for (const level of [2, 3, 4, 5]) {
    begin(level, fixtures);
    e = p.encounters.at(-1)!;
    e.state = JSON.parse(
      JSON.stringify(terminalFixtureState(e.state, "won_encounter")),
    );
    finalizePlaytestEncounter(p, e.id, now);
  }
  assert.deepEqual(c.completedLevels, [1, 2, 3, 4, 5]);
  assert.equal(playtestLevels(c, playtestLevelCatalog).length, 5);
  assert.throws(() => begin(4), /pendiente/);
  assert.equal(
    playtestLevels({ ...c, completedLevels: [] }, playtestLevelCatalog).filter(
      (l) => l.unlocked,
    ).length,
    1,
  );
});
test("Playtest: abandono confirmado restaura una vez, conserva daño final y no altera oro/cristales", () => {
  const p = watchmanPlaytestFixture(),
    c = p.characters[0]!,
    before = structuredClone(c);
  startPlaytestEncounter(
    p,
    {
      operationId: randomUUID(),
      expectedRevision: p.revision,
      kind: "random",
      level: null,
    },
    provider,
    { id: randomUUID(), seed: "abandon", now },
  );
  const e = p.encounters[0]!,
    state = structuredClone(restoreTacticalEncounter(e.state));
  state.actors.find((a) => a.fighter.id === c.id)!.fighter.health -= 7;
  e.state = JSON.parse(JSON.stringify(state));
  assert.throws(() => finalizePlaytestEncounter(p, e.id, now), /todavía/);
  const request = {
    operationId: randomUUID(),
    encounterId: e.id,
    expectedRevision: e.revision,
    confirmed: true as const,
  };
  abandonPlaytestEncounter(p, request, now);
  const after = structuredClone(p);
  abandonPlaytestEncounter(p, request, now);
  finalizePlaytestEncounter(p, e.id, now);
  assert.deepEqual(p, after);
  assert.equal(e.outcome, "abandoned");
  assert.equal(
    (e.finalSnapshot as unknown as TacticalState).actors.find(
      (a) => a.fighter.id === c.id,
    )!.fighter.health,
    state.actors.find((a) => a.fighter.id === c.id)!.fighter.health,
  );
  assert.deepEqual(c.inventory, before.inventory);
  assert.deepEqual(c.equipment, before.equipment);
  assert.deepEqual(c.progression, before.progression);
  assert.equal(c.goldTokens, before.goldTokens);
  assert.deepEqual(c.completedLevels, []);
});
