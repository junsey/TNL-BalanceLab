import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { decodePlaytestCombat } from "../lib/playtest-combat-view.ts";
import { watchmanPlaytestFixture } from "../../../packages/engine/tests/helpers/playtest-character.ts";
import { playtestEncounterProvider } from "../../../packages/fixtures/src/playtest-encounters.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
  abandonPlaytestEncounter,
} from "../../../packages/engine/src/playtest-encounters.ts";
import {
  chooseTacticalAction,
  standardProfile,
} from "../../../packages/engine/src/automation.ts";
import { stateHash } from "../../../packages/engine/src/state.ts";

test("Playtest combat view: replay matches every server action and final metrics, without mutating saved state", () => {
  const p = watchmanPlaytestFixture(),
    now = "2026-11-30T16:00:00.000Z";
  startPlaytestEncounter(
    p,
    {
      operationId: randomUUID(),
      expectedRevision: p.revision,
      kind: "random",
      level: null,
    },
    playtestEncounterProvider,
    { id: randomUUID(), seed: "lifecycle-replay", now },
  );
  const e = p.encounters[0]!;
  let steps = 0;
  while (!e.finalizedAt && steps++ < 1000) {
    const before = stateHash(e),
      view = decodePlaytestCombat(e);
    assert.equal(stateHash(e), before);
    assert.equal(stateHash(view.prefixes.at(-1)!), stateHash(view.live));
    const decision = chooseTacticalAction(
      view.live,
      view.live.setup.player,
      standardProfile,
    );
    assert.ok(decision);
    actPlaytestEncounter(
      p,
      {
        operationId: randomUUID(),
        encounterId: e.id,
        expectedRevision: e.revision,
        action: decision.action,
      },
      now,
    );
  }
  const view = decodePlaytestCombat(e);
  assert.ok(view.final);
  assert.ok(view.metrics);
  assert.equal(view.metrics.actions, e.events.length);
  assert.equal(view.metrics.rounds, view.final.round);
  const corrupt = structuredClone(e);
  corrupt.events.pop();
  assert.throws(() => decodePlaytestCombat(corrupt), /registro del encuentro/);
  const mismatched = structuredClone(e);
  mismatched.finalSnapshot = structuredClone(
    view.initial,
  ) as typeof mismatched.finalSnapshot;
  assert.throws(() => decodePlaytestCombat(mismatched), /resultado final/);
});

test("Playtest combat view: abandonment retains pre-restoration resources and an independent final snapshot", () => {
  const p = watchmanPlaytestFixture(),
    now = "2026-11-30T16:00:00.000Z";
  startPlaytestEncounter(
    p,
    {
      operationId: randomUUID(),
      expectedRevision: p.revision,
      kind: "random",
      level: null,
    },
    playtestEncounterProvider,
    { id: randomUUID(), seed: "abandon-view", now },
  );
  const e = p.encounters[0]!;
  abandonPlaytestEncounter(
    p,
    {
      operationId: randomUUID(),
      encounterId: e.id,
      expectedRevision: e.revision,
      confirmed: true,
    },
    now,
  );
  const view = decodePlaytestCombat(e);
  assert.ok(view.final);
  assert.equal(e.outcome, "abandoned");
  assert.equal(p.activeEncounterId, null);
  assert.equal(stateHash(view.final), stateHash(view.live));
});
