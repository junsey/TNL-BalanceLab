import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { currentCreationCatalogData as catalog } from "../../fixtures/src/current-creation-catalog.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog,
} from "../../fixtures/src/playtest-encounters.ts";
import {
  generateCurrentCharacter,
  currentCreationInputSchema,
} from "../src/current-creation.ts";
import { currentAttributeGeneration } from "../src/current-rules.ts";
import {
  emptyPlaytestProfile,
  confirmPlaytestCreation,
  playtestProfile,
} from "../src/playtest-profile.ts";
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
  type TacticalState,
} from "../src/tactical.ts";
import { replayTacticalEvent } from "../src/tactical.ts";
import { chooseTacticalAction, standardProfile } from "../src/automation.ts";
import { stateHash } from "../src/state.ts";

const now = "2026-11-29T14:00:00.000Z";
export function watchmanPlaytestFixture() {
  const origin = catalog.socialOrigins.find(
    (o) =>
      o.archetypeTableId === "augyre_siege_arquetipos_de_veteranos_de_la_tower",
  )!;
  let input = currentCreationInputSchema.parse({
    seed: "playtest-watchman-fixture",
    name: "Watchman de ensayo",
    mode: "manual",
    sex: "male",
    cityId: origin.cityId,
    socialOriginId: origin.id,
    archetypeId: "watchman",
    attributes: Object.fromEntries(
      Object.entries(origin.attributeCategories).map(([key, value]) => [
        key,
        currentAttributeGeneration[
          value as keyof typeof currentAttributeGeneration
        ].min,
      ]),
    ),
  });
  let created = generateCurrentCharacter(input, catalog);
  for (let i = 0; i < 12 && created.status === "needs_decisions"; i++) {
    const choices = structuredClone(input.choices);
    for (const request of created.requests) {
      if (request.key === "additionalSkills")
        choices.additionalSkills = request.options.slice(0, request.count);
      else if (
        request.key === "originFaculties" ||
        request.key === "archetypeFaculties"
      )
        choices[request.key] = request.options
          .filter(
            (id) =>
              ![
                ...choices.originFaculties,
                ...choices.archetypeFaculties,
              ].includes(id),
          )
          .slice(0, request.count);
      else if (request.key.startsWith("archetype:"))
        choices.specializations[request.key] = "Disciplina de ensayo";
      else throw new Error(request.key);
    }
    input = { ...input, choices };
    created = generateCurrentCharacter(input, catalog);
  }
  assert.equal(created.status, "complete");
  const profile = emptyPlaytestProfile(randomUUID());
  confirmPlaytestCreation(profile, created, catalog, {
    operationId: randomUUID(),
    characterId: randomUUID(),
    itemIds: created.possessions.map(() => randomUUID()),
    now,
    seed: "creation",
  });
  const c = profile.characters[0]!,
    diskos = c.inventory.find((i) => i.label.includes("Diskos de servicio"))!;
  // Tests recognize only a possession already granted by source; production mapping arrives in07.
  diskos.kind = "weapon";
  diskos.catalogId = "diskos-off";
  c.equipment.mainHand = diskos.id;
  return profile;
}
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
    small: 10,
    medium: 0,
    large: 0,
  });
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
      JSON.stringify({ ...restoreTacticalEncounter(e.state), outcome }),
    );
    finalizePlaytestEncounter(p, e.id, now);
    assert.deepEqual(c.completedLevels, outcome === "won_encounter" ? [1] : []);
  }
  begin(1, fixtures);
  let e = p.encounters.at(-1)!;
  e.state = JSON.parse(
    JSON.stringify({
      ...restoreTacticalEncounter(e.state),
      outcome: "won_encounter",
    }),
  );
  finalizePlaytestEncounter(p, e.id, now);
  assert.deepEqual(c.completedLevels, [1]);
  for (const level of [2, 3, 4, 5]) {
    begin(level, fixtures);
    e = p.encounters.at(-1)!;
    e.state = JSON.parse(
      JSON.stringify({
        ...restoreTacticalEncounter(e.state),
        outcome: "won_encounter",
      }),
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
