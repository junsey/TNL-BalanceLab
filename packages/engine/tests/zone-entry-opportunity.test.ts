import test from "node:test";
import assert from "node:assert/strict";
import { profileCombatFixture } from "../../fixtures/src/profile-combat-fixture.ts";
import { withCombatVigor } from "../../fixtures/src/combat-vigor.ts";
import {
  getLegalActions,
  startTacticalEncounter,
  resolveAction,
  restoreTacticalEncounter,
  replayTacticalEvent,
  previewOpportunityActors,
} from "../src/tactical.ts";
import { stateHash } from "../src/state.ts";
import { attackWeapon } from "../src/attack.ts";
function fixture(separate: boolean, legacy = false) {
  for (let n = 0; n < 100; n++) {
    const setup = withCombatVigor(
      profileCombatFixture("entry-" + n, {
        series: "vigor",
        weapon: "lanza",
        targetCreature: "fire_pit_scorpion",
      }),
    );
    setup.rules.opportunityTriggerVersion = "zone-entry-opportunity-v1";
    if (legacy) delete setup.rules.opportunityTriggerVersion;
    const enemy = setup.participants.find(
      (p) => p.fighter.id !== setup.player,
    )!;
    enemy.zone = separate ? "1,0" : "0,0";
    const state = startTacticalEncounter(setup).state;
    if (
      getLegalActions(state, enemy.fighter.id).some((a) =>
        separate ? a.kind === "move" && a.zone === "0,0" : a.kind === "attack",
      )
    )
      return { state, enemy: enemy.fighter.id, player: setup.player };
  }
  throw new Error("No approved entry fixture");
}
test("Entering the occupied zone offers opportunity after movement, with reload and no repeated movement or attack trigger", () => {
  const { state: initial, enemy, player } = fixture(true);
  const move = getLegalActions(initial, enemy).find(
    (a) => a.kind === "move" && a.zone === "0,0",
  )!;
  assert.deepEqual(
    previewOpportunityActors(
      initial,
      move as Extract<typeof move, { kind: "move" }>,
    ),
    [player],
  );
  const moved = resolveAction(initial, move);
  let state = restoreTacticalEncounter(JSON.parse(JSON.stringify(moved.state)));
  assert.equal(stateHash(state), stateHash(moved.state));
  assert.equal(state.actors.find((a) => a.fighter.id === enemy)!.zone, "0,0");
  assert.equal(state.opportunities!.continuation!.movementFinished, true);
  assert.deepEqual(state.opportunities!.continuation!.waiting, [player]);
  const opportunity = getLegalActions(state, player).find(
    (a) => a.kind === "opportunity" && a.accept && a.profile === "contained",
  )!;
  assert.ok(opportunity);
  const events = [moved.event];
  let step = resolveAction(state, opportunity);
  state = step.state;
  events.push(step.event);
  if (state.pending) {
    const defense = getLegalActions(state, enemy).find(
      (a) => a.kind === "defend" && a.defense === "none",
    )!;
    step = resolveAction(state, defense);
    state = step.state;
    events.push(step.event);
  }
  assert.equal(state.opportunities!.continuation, null);
  assert.deepEqual(state.opportunities!.used, [[player, enemy]]);
  assert.equal(
    events.flatMap((e) => e.details).filter((d) => d.kind === "MOVE").length,
    1,
  );
  assert.equal(
    stateHash(events.reduce(replayTacticalEvent, initial)),
    stateHash(state),
  );
  const attack = getLegalActions(state, enemy).find(
    (a) => a.kind === "attack",
  )!;
  assert.ok(attack);
  assert.deepEqual(
    previewOpportunityActors(
      state,
      attack as Extract<typeof attack, { kind: "attack" }>,
    ),
    [],
  );
  assert.equal(
    resolveAction(state, attack).state.opportunities!.continuation,
    null,
  );
});
test("Reach advantage is distinct from entry opportunity; leaving does not provoke; historical rules remain intact", () => {
  const { state, enemy } = fixture(false);
  const attack = getLegalActions(state, enemy).find(
    (a) => a.kind === "attack",
  )!;
  const reach = resolveAction(state, attack);
  assert.equal(
    reach.state.opportunities!.continuation!.reason,
    "reach-advantage",
  );
  assert.ok(
    reach.event.details.some((d) => d.kind === "REACH_ADVANTAGE_WINDOW"),
  );
  assert.ok(!reach.event.details.some((d) => d.kind === "OPPORTUNITY_WINDOW"));
  const move = getLegalActions(state, enemy).find(
    (a) => a.kind === "move" && a.zone !== "0,0",
  )!;
  assert.deepEqual(
    previewOpportunityActors(
      state,
      move as Extract<typeof move, { kind: "move" }>,
    ),
    [],
  );
  assert.equal(
    resolveAction(state, move).state.opportunities!.continuation,
    null,
  );
  const old = fixture(false, true);
  const oldAttack = getLegalActions(old.state, old.enemy).find(
    (a) => a.kind === "attack",
  )!;
  assert.deepEqual(
    previewOpportunityActors(
      old.state,
      oldAttack as Extract<typeof oldAttack, { kind: "attack" }>,
    ),
    [old.player],
  );
  assert.equal(
    stateHash(restoreTacticalEncounter(JSON.parse(JSON.stringify(old.state)))),
    stateHash(old.state),
  );
});

test("Unextended off Diskos has normal two-handed reach and no advantage over an Espadón", () => {
  for (let seed = 0; seed < 100; seed++) {
    const setup = withCombatVigor(
      profileCombatFixture("diskos-reach-" + seed, {
        series: "vigor",
        weapon: "diskos-off",
      }),
    );
    const sword = profileCombatFixture("diskos-reach-" + seed, {
      series: "vigor",
      weapon: "espadon",
    });
    const enemy = setup.participants.find(
      (p) => p.fighter.id !== setup.player,
    )!;
    const swordEnemy = sword.participants.find(
      (p) => p.fighter.id === enemy.fighter.id,
    )!;
    enemy.fighter = swordEnemy.fighter;
    const player = setup.participants.find(
      (p) => p.fighter.id === setup.player,
    )!;
    assert.equal(player.fighter.energy!.extended, false);
    assert.equal(attackWeapon(player.fighter)!.reach, "medium");
    assert.equal(attackWeapon(enemy.fighter)!.reach, "medium");
    const state = startTacticalEncounter(setup).state;
    const attack = getLegalActions(state, enemy.fighter.id).find(
      (a) => a.kind === "attack",
    );
    if (!attack || attack.kind !== "attack") continue;
    assert.deepEqual(previewOpportunityActors(state, attack), []);
    assert.equal(
      resolveAction(state, attack).state.opportunities!.continuation,
      null,
    );
    const extended = structuredClone(state);
    extended.actors.find(
      (a) => a.fighter.id === setup.player,
    )!.fighter.energy!.extended = true;
    assert.deepEqual(previewOpportunityActors(extended, attack), [
      setup.player,
    ]);
    return;
  }
  assert.fail("No approved equal-reach fixture");
});
