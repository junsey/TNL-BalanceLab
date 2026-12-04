import test from "node:test";
import assert from "node:assert/strict";
import { profileCombatFixture } from "../../fixtures/src/profile-combat-fixture.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  replayTacticalEvent,
  type TacticalState,
} from "../src/tactical.ts";
import {
  chooseTacticalAction,
  runAutomaticEncounter,
  standardProfile,
} from "../src/automation.ts";
import { expectedProfileAttack } from "../src/profile-ai.ts";
import { stateHash, canonicalJson } from "../src/state.ts";
import { evaluateAIDirectives } from "../src/ai-interpreter.ts";

test("IA perfiles: selección legal, determinismo, replay y sin bloqueos en ocho matchups", () => {
  for (const weapon of ["daga", "hacha", "espadon", "diskos-off"])
    for (const armor of [null, "avanzada"]) {
      const initial = startTacticalEncounter(
        profileCombatFixture("ai-profiles-" + weapon + armor, {
          series: "vigor",
          weapon,
          armor,
        }),
      ).state;
      const run = runAutomaticEncounter(initial, new Map(), {
        recordEvents: true,
        actionLimit: 1000,
      });
      assert.ok(run.state.outcome);
      assert.notEqual(run.status, "censored_action_limit");
      assert.notEqual(run.status, "failed_engine");
      let replay = initial;
      for (const event of run.events!) {
        assert.ok(
          getLegalActions(replay, event.action.actor).some(
            (a) => canonicalJson(a) === canonicalJson(event.action),
          ),
        );
        const decision = chooseTacticalAction(
          replay,
          event.action.actor,
          standardProfile,
        );
        assert.deepEqual(
          decision,
          chooseTacticalAction(replay, event.action.actor, standardProfile),
        );
        replay = replayTacticalEvent(replay, event);
      }
      assert.equal(stateHash(replay), run.hash);
    }
});
test("IA perfiles:0Vigor ofrece ofensiva contenida y daño esperado contempla armadura", () => {
  let s: TacticalState | undefined;
  for (let i = 0; i < 100; i++) {
    const setup = profileCombatFixture("ai-expect" + i, {
      series: "vigor",
      weapon: "daga",
    });
    for (const p of setup.participants) p.fighter.vigor = 0;
    const state = startTacticalEncounter(setup).state;
    if (getLegalActions(state, setup.player).some((a) => a.kind === "attack")) {
      s = state;
      break;
    }
  }
  assert.ok(s);
  const free = getLegalActions(s, s.setup.player).find(
    (a) => a.kind === "attack" && a.profile === "contained",
  );
  assert.ok(free && free.kind === "attack");
  const damage = expectedProfileAttack(s, s.setup.player, free);
  const target = s.actors.find((a) => a.fighter.id === free.target)!;
  const protectedState = {
    ...s,
    actors: s.actors.map((a) =>
      a.fighter.id === target.fighter.id
        ? {
            ...a,
            fighter: {
              ...a.fighter,
              armor: {
                model: {
                  schemaVersion: 1 as const,
                  revision: 1,
                  id: "test-heavy",
                  label: "Test",
                  durability: null,
                  wear: null,
                  protection: 0,
                  resistanceBonus: 0,
                  directReduction: 10,
                  status: "experimental" as const,
                },
                remaining: null,
              },
            },
          }
        : a,
    ),
  };
  assert.ok(damage > 0);
  assert.equal(expectedProfileAttack(protectedState, s.setup.player, free), 0);
  const config = {
    schemaVersion: 1 as const,
    observedActors: [target.fighter.id],
    items: [
      {
        id: "only-contained",
        mode: "mandatory" as const,
        priority: 1,
        when: { all: [{ kind: "always" as const }] },
        choose: {
          kind: "attack" as const,
          attackProfile: "contained" as const,
        },
      },
    ],
  };
  const evaluation = evaluateAIDirectives(
    s,
    s.setup.player,
    config,
    getLegalActions(s, s.setup.player),
  );
  assert.ok(
    evaluation.candidates[0]!.actions.every(
      (a) => a.kind === "attack" && a.profile === "contained",
    ),
  );
});
