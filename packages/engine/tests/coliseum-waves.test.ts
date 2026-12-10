import test from "node:test";
import assert from "node:assert/strict";
import {
  waveSeedSet,
  waveSpawns,
  carryWaveFighter,
} from "../src/coliseum-waves.ts";
import { profileCombatFixture } from "../../fixtures/src/profile-combat-fixture.ts";
import { startTacticalEncounter } from "../src/tactical.ts";
test("Wave seeds and perimeter patterns are deterministic, disjoint and complete", () => {
  for (let level = 1; level <= 5; level++)
    for (let wave = 1; wave <= level + 2; wave++) {
      const seeds = waveSeedSet("root", wave);
      assert.equal(new Set(Object.values(seeds)).size, 5);
      assert.deepEqual(seeds, waveSeedSet("root", wave));
      for (let count = 1; count <= 12; count++) {
        const spawns = waveSpawns(seeds.positions, count, level);
        assert.equal(new Set(spawns.positions).size, count);
        for (const z of spawns.positions) {
          const [q, r] = z.split(",").map(Number) as [number, number];
          assert.equal(Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), 2);
        }
      }
    }
});
test("Wave handoff restores only Vigor and collects owned ground markers without changing hands or equipment", () => {
  const state = startTacticalEncounter(
    profileCombatFixture("handoff", { series: "vigor", weapon: "diskos-off" }),
  ).state;
  const f = state.actors.find(
    (a) => a.fighter.id === state.setup.player,
  )!.fighter;
  f.health -= 3;
  f.vigor = 0;
  f.energy!.remaining = 4;
  f.groundWeapons = [{ slot: "weapon", zone: "0,0" }];
  f.hands = { right: null, left: null };
  const before = structuredClone(state),
    next = carryWaveFighter(state);
  assert.equal(next.vigor, next.vigorMax);
  assert.equal(next.health, f.health);
  assert.equal(next.energy!.remaining, 4);
  assert.deepEqual(next.hands, f.hands);
  assert.deepEqual(next.weapon, f.weapon);
  assert.deepEqual(next.groundWeapons, []);
  assert.deepEqual(state, before);
});
