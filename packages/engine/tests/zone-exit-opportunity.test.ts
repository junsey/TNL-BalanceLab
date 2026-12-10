import test from "node:test";
import assert from "node:assert/strict";
import { profileCombatFixture } from "../../fixtures/src/profile-combat-fixture.ts";
import { withCombatVigor } from "../../fixtures/src/combat-vigor.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  resolveAction,
  restoreTacticalEncounter,
  replayTacticalEvent,
} from "../src/tactical.ts";
import { stateHash } from "../src/state.ts";

test("Exit windows precede movement; two opponents can react at zero Vigor; reload/replay preserve one movement", () => {
  for (let n = 0; n < 100; n++) {
    const setup = withCombatVigor(
      profileCombatFixture("exit-" + n, { series: "vigor", weapon: "daga" }),
    );
    const enemy = setup.participants[1]!;
    enemy.fighter.vigor = 0;
    const extra = structuredClone(enemy);
    extra.fighter.id = "second-enemy";
    setup.participants.push(extra);
    const initial = startTacticalEncounter(setup).state;
    const move = getLegalActions(initial, setup.player).find(
      (a) => a.kind === "move",
    );
    if (!move || move.kind !== "move") continue;
    let step = resolveAction(initial, move),
      state = restoreTacticalEncounter(step.state);
    const events = [step.event];
    assert.equal(
      state.actors.find((a) => a.fighter.id === setup.player)!.zone,
      "0,0",
    );
    assert.equal(state.opportunities!.continuation!.reason, "zone-exit");
    assert.equal(state.opportunities!.continuation!.waiting.length, 2);
    while (state.opportunities!.continuation) {
      const id = state.opportunities!.continuation.waiting[0]!;
      const legal = getLegalActions(state, id);
      assert.ok(
        legal.some(
          (a) =>
            a.kind === "opportunity" && a.accept && a.profile === "contained",
        ),
      );
      step = resolveAction(
        state,
        legal.find((a) => a.kind === "opportunity" && !a.accept)!,
      );
      events.push(step.event);
      state = step.state;
    }
    assert.equal(
      state.actors.find((a) => a.fighter.id === setup.player)!.zone,
      move.zone,
    );
    assert.equal(
      events.flatMap((e) => e.details).filter((d) => d.kind === "MOVE").length,
      1,
    );
    assert.equal(
      stateHash(events.reduce(replayTacticalEvent, initial)),
      stateHash(state),
    );
    const back = getLegalActions(state, setup.player).find(
      (a) => a.kind === "run" && a.zone === "0,0",
    );
    if (back)
      assert.equal(
        resolveAction(state, back).state.opportunities!.continuation,
        null,
      );
    return;
  }
  assert.fail("No normal player turn found");
});
