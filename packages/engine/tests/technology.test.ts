import test from "node:test";
import assert from "node:assert/strict";
import {
  dragonArea,
  dragonProjectile,
  exoskeletonArmor,
  coilEntry,
} from "../src/technology.ts";
import { profileCombatFixture } from "../../fixtures/src/profile-combat-fixture.ts";
import { withCombatVigor } from "../../fixtures/src/combat-vigor.ts";
import {
  getLegalActions,
  startTacticalEncounter,
  resolveAction,
  replayTacticalEvent,
  restoreTacticalEncounter,
} from "../src/tactical.ts";
import { stateHash } from "../src/state.ts";
import { attackSkill, combatSkill, coreResistance } from "../src/skills.ts";
import { seedRng } from "../src/rng.ts";
test("Exoskeleton adds effective capacities once, preserves natural reserves and stops when broken", () => {
  const f = profileCombatFixture("exo", { series: "vigor", weapon: "espadon" })
    .participants[0]!.fighter;
  const base = attackSkill(f).capacity,
    dodge = combatSkill(f, "dodge", true),
    reserves = [f.healthMax, f.vigorMax];
  f.armor = { model: exoskeletonArmor, remaining: 24 };
  assert.equal(attackSkill(f).capacity, base + 10);
  assert.equal(combatSkill(f, "dodge", true), dodge + 10);
  assert.equal(coreResistance(f, f).capacityBonus, 10);
  assert.deepEqual([f.healthMax, f.vigorMax], reserves);
  f.armor.remaining = 0;
  assert.equal(attackSkill(f).capacity, base);
});
test("Dragon projection includes allies, pays once, freezes a common roll and resumes/replays individual defenses", () => {
  for (let n = 0; n < 100; n++) {
    const setup = withCombatVigor(
      profileCombatFixture("dragon-" + n, { series: "vigor", weapon: "daga" }),
    );
    const hero = setup.participants.find((p) => p.fighter.id === setup.player)!;
    hero.fighter.technology = {
      instanceId: "dragon-instance",
      model: {
        kind: "dragon",
        capacity: 3,
        area: dragonArea,
        projectile: dragonProjectile,
      },
      remaining: 3,
      active: false,
      durability: null,
    };
    const ally = structuredClone(setup.participants[1]!);
    ally.fighter.id = "friend";
    setup.participants.push(ally);
    setup.playerTeam = [setup.player, "friend"];
    const initial = startTacticalEncounter(setup).state;
    const action = getLegalActions(initial, setup.player).find(
      (a) => a.kind === "technology" && a.mode === "projection",
    );
    if (!action) continue;
    let step = resolveAction(initial, action),
      state = step.state;
    if (!state.pending) continue;
    const events = [step.event];
    while (state.pending) {
      assert.ok(
        !getLegalActions(state, state.pending.defender).some(
          (a) => a.kind === "defend" && a.defense === "parry",
        ),
      );
      step = resolveAction(restoreTacticalEncounter(state), {
        kind: "defend",
        actor: state.pending.defender,
        defense: "none",
      });
      state = step.state;
      events.push(step.event);
    }
    const after = state.actors.find(
      (a) => a.fighter.id === setup.player,
    )!.fighter;
    assert.equal(after.technology!.remaining, 2);
    assert.equal(after.vigor, hero.fighter.vigor - 2);
    const attacks = events
      .flatMap((e) => e.details)
      .filter((d) => d.kind === "IMPACT" || d.kind === "ATTACK_FAILED");
    assert.equal(attacks.length, 2);
    assert.equal(new Set(attacks.map((d) => d.roll)).size, 1);
    assert.ok(attacks.some((d) => d.targetActor === "friend"));
    assert.equal(
      stateHash(events.reduce(replayTacticalEvent, initial)),
      stateHash(state),
    );
    return;
  }
  assert.fail("Missing normal technology turn");
});
test("Coil protection avoids both RNG and charge; unprotected entry spends one even with zero effective damage", () => {
  const setup = profileCombatFixture("coil", { series: "vigor" });
  const a = setup.participants[0]!.fighter,
    b = setup.participants[1]!.fighter;
  a.technology = {
    instanceId: "coil",
    model: { kind: "coil", capacity: 10 },
    remaining: 10,
    active: true,
    durability: null,
  };
  b.armor = { model: exoskeletonArmor, remaining: 24 };
  b.electricProtector = true;
  assert.equal(coilEntry(a, b, seedRng("coil")), null);
  b.electricProtector = false;
  const result = coilEntry(a, b, seedRng("coil"))!;
  assert.equal(result.remaining, 9);
  assert.equal(result.damage, Math.max(0, result.roll - 3));
});
