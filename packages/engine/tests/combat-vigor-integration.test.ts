import test from "node:test";
import assert from "node:assert/strict";
import { withCombatVigor } from "../../fixtures/src/combat-vigor.ts";
import { currentCombatFixture } from "../../fixtures/src/current-combat.ts";
import { tacticalDemo } from "../../fixtures/src/tactical-demo.ts";
import { playtestEncounterProvider } from "../../fixtures/src/playtest-encounters.ts";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
import {
  startTacticalEncounter,
  restoreTacticalEncounter,
  getLegalActions,
} from "../src/tactical.ts";
import { stateHash } from "../src/state.ts";
import { simulationVersions } from "../src/versions.ts";
import { runBatchChunk } from "../src/simulation.ts";
import { standardProfile } from "../src/profiles.ts";
import {
  defaultColiseumSettings,
  makeColiseumWave as originalWave,
} from "../src/coliseum.ts";
import { coliseumCatalog, coliseumHuman } from "../../fixtures/src/coliseum.ts";
import {
  makeColiseumWave,
  newColiseumSettings,
} from "../../fixtures/src/current-coliseum.ts";
import { coreResistance } from "../src/skills.ts";

test("new factories opt into Vigor without mutating historical or saved encounters", () => {
  const historical = tacticalDemo("immutable-history");
  assert.deepEqual(withCombatVigor(historical), historical);
  const original = currentCombatFixture("immutable-current");
  const old = startTacticalEncounter(original).state;
  const hash = stateHash(old);
  const next = withCombatVigor(original);
  assert.equal(original.rules.attackProfilesVersion, undefined);
  assert.equal(
    stateHash(restoreTacticalEncounter(JSON.parse(JSON.stringify(old)))),
    hash,
  );
  assert.equal(
    startTacticalEncounter(original).state.engineVersion,
    old.engineVersion,
  );
  const current = startTacticalEncounter(next).state;
  assert.equal(current.engineVersion, "0.17.0-active-recovery");
  assert.notEqual(
    simulationVersions(original).rulesVersion,
    simulationVersions(next).rulesVersion,
  );
  const actor = current.actors.find(
    (a) => a.fighter.id === current.setup.player,
  )!;
  actor.fighter.vigor = 0;
  assert.ok(
    current.actors.some((a) =>
      getLegalActions(current, a.fighter.id).some(
        (action) => action.kind === "guard",
      ),
    ),
  );
  assert.deepEqual(withCombatVigor(next), next);
  const missing = structuredClone(original);
  missing.participants[0]!.fighter.weapon.model.id = "unknown-approved-model";
  assert.throws(() => withCombatVigor(missing), /Faltan perfiles/);
});

test("Playtest random and Coliseum starts use profiles while creature actions stay native", () => {
  const character = watchmanPlaytestFixture().characters[0]!;
  for (const kind of ["random", "coliseum"] as const) {
    const setup = playtestEncounterProvider.createSetup(
      character,
      kind,
      kind === "coliseum" ? 1 : null,
      "new-" + kind,
    );
    const state = startTacticalEncounter(setup).state;
    assert.equal(state.engineVersion, "0.17.0-active-recovery");
    assert.ok(setup.rules.vigorAIVersion);
    for (const p of setup.participants)
      assert.equal(
        !!p.fighter.weapon.model.attackProfiles,
        p.fighter.actorType !== "creature",
      );
    assert.equal(
      stateHash(restoreTacticalEncounter(JSON.parse(JSON.stringify(state)))),
      stateHash(state),
    );
  }
});

test("new-version batches retain explicit rule and profile identities", () => {
  const setup = withCombatVigor(currentCombatFixture("vigor-batch"));
  setup.roundLimit = 2;
  const plan = {
    setup,
    profiles: { "*": standardProfile },
    requested: 1,
    encounterLimit: 1,
    mode: "encounter" as const,
    capture: [0],
  };
  const result = runBatchChunk(plan, 0, 1);
  assert.deepEqual(result, runBatchChunk(plan, 0, 1));
});

test("Advanced Coliseum generates current waves and preserves historical run regeneration", () => {
  const fighter =
    currentCombatFixture("current-coliseum").participants[0]!.fighter;
  const party = [
    { fighter, resistance: coreResistance(fighter, fighter), rolls: [] },
  ];
  const settings = newColiseumSettings(defaultColiseumSettings, party);
  const wave = makeColiseumWave(1, party, settings, coliseumCatalog);
  assert.equal(
    startTacticalEncounter(wave.setup).state.engineVersion,
    "0.17.0-active-recovery",
  );
  assert.equal(
    stateHash(wave),
    stateHash(makeColiseumWave(1, party, settings, coliseumCatalog)),
  );
  assert.ok(wave.enemies.every((p) => p.fighter.schemaVersion === 3));
  const historical = [coliseumHuman("pale_raider", "old-human", false)];
  assert.deepEqual(
    makeColiseumWave(1, historical, defaultColiseumSettings, coliseumCatalog),
    originalWave(1, historical, defaultColiseumSettings, coliseumCatalog),
  );
  assert.throws(
    () =>
      newColiseumSettings(defaultColiseumSettings, [...party, ...historical]),
    /mezclar/,
  );
});
