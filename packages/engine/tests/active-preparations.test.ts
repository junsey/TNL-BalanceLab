import test from "node:test";
import assert from "node:assert/strict";
import { currentCombatFixture } from "../../fixtures/src/current-combat.ts";
import { profiledWeapons } from "../../fixtures/src/weapon-attack-profiles.ts";
import { playtestShields } from "../../fixtures/src/playtest-equipment.ts";
import {
  activePreparationVersion,
  profileCombatVersion,
} from "../../schemas/src/attack-profiles.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  resolveAction,
  replayTacticalEvent,
  restoreTacticalEncounter,
  type TacticalState,
} from "../src/tactical.ts";
import {
  declareAttack,
  resolveImpact,
  describeDefense,
} from "../src/attack.ts";
import { resolveOpposedTest } from "../src/opposed-test.ts";
import { seedRng } from "../src/rng.ts";
import { rollPercentile } from "../src/dice.ts";
import { stateHash } from "../src/state.ts";
function ready(seed = "recovery", vigor = 0, throwable = false) {
  for (let i = 0; i < 100; i++) {
    const setup = currentCombatFixture(seed + i);
    setup.rules.attackProfilesVersion = profileCombatVersion;
    setup.rules.preparationsVersion = activePreparationVersion;
    setup.disabled.opportunities = true;
    for (const p of setup.participants) {
      p.fighter.weapon = {
        model: {
          ...profiledWeapons.find((w) => w.id === "daga")!,
          ...(throwable && { throwable: true }),
        },
        remaining: null,
      };
      delete p.fighter.reserveWeapon;
      delete p.fighter.stowedDagger;
      delete p.fighter.energy;
      p.fighter.hands = { right: "weapon", left: null };
      p.fighter.armor = null;
      p.fighter.shield = null;
      p.fighter.vigor = vigor;
      p.zone = "0,0";
    }
    const state = startTacticalEncounter(setup).state;
    if (getLegalActions(state, setup.player).some((a) => a.kind === "guard"))
      return state;
  }
  throw Error("No preparation seed");
}
function step(s: TacticalState, a: unknown) {
  const r = resolveAction(s, a);
  assert.deepEqual(replayTacticalEvent(s, r.event), r.state);
  assert.deepEqual(
    restoreTacticalEncounter(JSON.parse(JSON.stringify(r.state))),
    r.state,
  );
  return r;
}
function nextTurn(s: TacticalState, id: string) {
  const turn = s.actors.find((a) => a.fighter.id === id)!.preparation!.turn;
  for (let i = 0; i < 20; i++) {
    const end = s.actors
      .flatMap((a) => getLegalActions(s, a.fighter.id))
      .find((a) => a.kind === "end");
    assert.ok(end);
    s = step(s, end).state;
    if (s.actors.find((a) => a.fighter.id === id)!.preparation!.turn > turn)
      return s;
  }
  throw Error("No next own turn");
}
test("Recuperación:0/cap/máximo, Mayor consumida y Menor intacta; guardia expira en turno propio", () => {
  for (const kind of ["guard", "aim"] as const)
    for (const initial of [0, 5, 6]) {
      let s = ready(
        kind + initial,
        Math.min(initial, ready().actors[0]!.fighter.vigorMax),
      );
      const f = s.actors.find((a) => a.fighter.id === s.setup.player)!;
      const before = f.fighter.vigor;
      const result = step(s, { kind, actor: s.setup.player });
      s = result.state;
      const actor = s.actors.find((a) => a.fighter.id === s.setup.player)!;
      assert.equal(
        actor.fighter.vigor,
        Math.min(actor.fighter.vigorMax, before + 2),
      );
      assert.equal(actor.major, false);
      assert.equal(actor.minor, true);
      assert.equal(actor.ended, false);
      if (kind === "guard") {
        assert.ok(actor.preparation!.guardUntil);
        s = nextTurn(s, s.setup.player);
        assert.equal(
          s.actors.find((a) => a.fighter.id === s.setup.player)!.preparation!
            .guardUntil,
          null,
        );
      }
    }
});
test("Guardia: cada defensa tira d20 nuevo, suma Capacidad; escudo suma Resistencia sin d100 adicional", () => {
  const s = ready("guard-defense", 6),
    a = s.actors[0]!.fighter,
    d = s.actors[1]!.fighter;
  const rolls = [];
  for (let i = 0; i < 10; i++) {
    const declared = declareAttack(
      a,
      d,
      seedRng("guard-hit" + i),
      s.setup.rules,
      undefined,
      false,
      false,
      "contained",
    );
    if (!declared.impact) continue;
    const r = resolveImpact(
      declared.impact,
      declared.attacker,
      d,
      "dodge",
      s.setup.rules,
      false,
      true,
    );
    assert.ok(r.event.guard);
    assert.equal(
      r.event.target,
      describeDefense(d, "dodge", s.setup.rules).target! + r.event.guard.roll,
    );
    assert.equal(r.defender.vigor, d.vigor - 2);
    const none = resolveImpact(
      declared.impact,
      declared.attacker,
      d,
      "none",
      s.setup.rules,
      false,
      true,
    );
    assert.equal(none.event.guard, undefined);
    assert.deepEqual(
      none.rng,
      declared.impact.rng,
      "Contenido constante sin defensa no tira d20 ni daño aleatorio",
    );
    rolls.push(r.event.guard.roll);
    const shield = {
      ...d,
      hands: { right: "weapon" as const, left: "shield" as const },
      shield: { model: playtestShields[0]!, remaining: 8 },
    };
    const blocked = declareAttack(
      a,
      shield,
      seedRng("guard-hit" + i),
      s.setup.rules,
      undefined,
      false,
      false,
      "contained",
    );
    if (blocked.impact) {
      const block = resolveImpact(
        blocked.impact,
        blocked.attacker,
        shield,
        "block",
        s.setup.rules,
        false,
        true,
      );
      assert.equal(block.event.roll, null);
      assert.equal(block.event.guard!.total, 3 + block.event.guard!.roll);
      assert.equal(
        block.event.shieldCheck!.resistance,
        blocked.impact.resistance!.naturalResistance +
          blocked.impact.resistance!.armorBonus +
          3 +
          block.event.guard!.roll,
      );
    }
  }
  assert.ok(rolls.length > 1 && new Set(rolls).size > 1);
});
function seedFor(predicate: (a: number, b: number) => boolean) {
  for (let i = 0; i < 100000; i++) {
    const rng = seedRng("opposed" + i),
      a = rollPercentile(rng),
      b = rollPercentile(a.rng);
    if (predicate(a.roll, b.roll)) return rng;
  }
  throw Error("No opposed fixture");
}
test("Enfrentadas CORE01: orden, empate estricto, ambos fallan y naturales inmediatos", () => {
  const a = { id: "a", capacity: 100 },
    b = { id: "b", capacity: 100 };
  const tie = resolveOpposedTest(
    a,
    b,
    seedFor((x, y) => x === y && x > 1 && x < 100),
  );
  assert.equal(tie.winner, "a");
  const order = resolveOpposedTest({ ...a, capacity: 20 }, b, seedRng("order"));
  assert.equal(order.rolls[0]!.actor, "b");
  const neither = resolveOpposedTest(
    { ...a, capacity: 10 },
    { ...b, capacity: 10 },
    seedFor((x, y) => x > 10 && x < 100 && y > 10 && y < 100),
  );
  assert.equal(neither.winner, null);
  for (const natural of [1, 100]) {
    const rng = seedFor((x) => x === natural),
      r = resolveOpposedTest(a, b, rng);
    assert.equal(r.winner, natural === 1 ? "a" : "b");
    assert.equal(r.rolls.length, 1);
    assert.equal(r.rng.draws - rng.draws, 2);
  }
  const second = resolveOpposedTest(
    a,
    b,
    seedFor((x, y) => x > 1 && x < 100 && y === 1),
  );
  assert.equal(second.winner, "b");
});
test("Amago: gana/pierde recuperan2; pendiente propio se recarga, obliga reacción y nunca tira daño", () => {
  let won = false,
    lost = false;
  for (let i = 0; i < 100 && (!won || !lost); i++) {
    const s = ready("feint" + i, 2),
      target = s.actors.find((a) => a.fighter.id !== s.setup.player)!;
    const before = stateHash(s);
    const result = step(s, {
      kind: "feint",
      actor: s.setup.player,
      target: target.fighter.id,
    });
    assert.equal(stateHash(s), before);
    assert.equal(
      result.state.actors.find((a) => a.fighter.id === s.setup.player)!.fighter
        .vigor,
      4,
    );
    assert.equal(result.state.pending, null);
    assert.ok(
      !result.event.details.some((d) =>
        ["IMPACT", "DEFENSE", "ATTACK_FAILED"].includes(d.kind),
      ),
    );
    assert.ok(
      result.state.actors.every(
        (a) =>
          a.fighter.health ===
          s.actors.find((b) => b.fighter.id === a.fighter.id)!.fighter.health,
      ),
    );
    if (result.state.feint) {
      won = true;
      const choices = getLegalActions(result.state, target.fighter.id);
      assert.ok(
        choices.length &&
          choices.every((a) => a.kind === "defend" && a.defense !== "none"),
      );
      assert.deepEqual(getLegalActions(result.state, s.setup.player), []);
      const r = step(result.state, choices[0]);
      assert.equal(r.state.feint, null);
      assert.deepEqual(r.state.rng, result.state.rng);
      assert.ok(r.event.details.some((d) => d.kind === "FEINT_REACTION"));
      assert.throws(() => step(r.state, choices[0]), /ilegal/);
    } else lost = true;
  }
  assert.ok(won && lost);
});
test("Apuntar: próximo turno propio, se consume en Arrojar y expira sin uso; bono congelado al bloquear", () => {
  let s = ready("aim-turn", 3);
  s = step(s, { kind: "aim", actor: s.setup.player }).state;
  const prepared = s.actors.find(
    (a) => a.fighter.id === s.setup.player,
  )!.preparation!;
  assert.equal(prepared.aimTurn, prepared.turn + 1);
  s = nextTurn(s, s.setup.player);
  const actor = s.actors.find((a) => a.fighter.id === s.setup.player)!;
  assert.equal(actor.preparation!.aimTurn, actor.preparation!.turn);
  s = nextTurn(s, s.setup.player);
  assert.equal(
    s.actors.find((a) => a.fighter.id === s.setup.player)!.preparation!.aimTurn,
    null,
  );
  const a = actor.fighter,
    d = s.actors.find((x) => x.fighter.id !== s.setup.player)!.fighter;
  const found = new Set<string>();
  for (let i = 0; i < 3000 && found.size < 4; i++) {
    const r = declareAttack(
      a,
      d,
      seedRng("aimed" + i),
      s.setup.rules,
      undefined,
      true,
      false,
      "precise",
      true,
    );
    assert.ok(r.event.aim);
    assert.equal(r.event.target, r.event.aim.baseCapacity + r.event.aim.roll);
    if (r.event.roll === 1) {
      assert.equal(r.event.grade, "critical");
      found.add("01");
    } else if (r.event.roll === 100) {
      assert.equal(r.event.grade, "fumble");
      found.add("100");
    } else found.add(r.impact ? "hit" : "miss");
    if (r.impact)
      assert.equal(r.impact.resistance!.capacityBonus, r.event.aim.roll);
  }
  assert.equal(found.size, 4);
  const shield = {
    ...d,
    hands: { right: "weapon" as const, left: "shield" as const },
    shield: { model: playtestShields[0]!, remaining: 8 },
  };
  for (let i = 0; i < 100; i++) {
    const r = declareAttack(
      a,
      shield,
      seedRng("aim-block" + i),
      s.setup.rules,
      undefined,
      true,
      false,
      "precise",
      true,
    );
    if (!r.impact) continue;
    const result = resolveImpact(
      r.impact,
      r.attacker,
      shield,
      "block",
      s.setup.rules,
    );
    assert.equal(result.event.roll, null);
    assert.equal(result.event.shieldCheck!.capacity, r.impact.target);
    assert.equal(result.event.shieldCheck!.natural, r.event.roll);
    assert.equal(result.event.guard, undefined);
    return;
  }
  assert.fail("No aimed shield fixture");
});

test("Apuntar: Arrojar real consume el bono una vez y reapuntar renueva sin acumular", () => {
  let s = ready("aim-real", 3, true);
  s = step(s, { kind: "aim", actor: s.setup.player }).state;
  s = nextTurn(s, s.setup.player);
  const throwAction = getLegalActions(s, s.setup.player).find(
    (a) => a.kind === "throwWeapon",
  );
  assert.ok(throwAction);
  const result = step(s, throwAction);
  const attack = result.event.details.find(
    (d) => d.kind === "IMPACT" || d.kind === "ATTACK_FAILED",
  );
  assert.ok(attack?.aim);
  assert.equal(
    result.state.actors.find((a) => a.fighter.id === s.setup.player)!
      .preparation!.aimTurn,
    null,
  );
  assert.ok(result.event.details.some((d) => d.kind === "AIM_CONSUMED"));
  s = ready("aim-renew", 3);
  s = step(s, { kind: "aim", actor: s.setup.player }).state;
  s = nextTurn(s, s.setup.player);
  s = step(s, { kind: "aim", actor: s.setup.player }).state;
  const actor = s.actors.find((a) => a.fighter.id === s.setup.player)!;
  assert.equal(actor.preparation!.aimTurn, actor.preparation!.turn + 1);
});

test("Amago: fuera de Cerca ilegal y sin Vigor de reacción termina sin efecto adicional", () => {
  const initial = ready("feint-no-vigor", 0);
  const other = initial.actors.find(
    (a) => a.fighter.id !== initial.setup.player,
  )!;
  const far = {
    ...initial,
    actors: initial.actors.map((a) =>
      a.fighter.id === other.fighter.id ? { ...a, zone: "1,0" } : a,
    ),
  };
  assert.ok(
    !getLegalActions(far, far.setup.player).some((a) => a.kind === "feint"),
  );
  for (let i = 0; i < 20; i++) {
    const state = ready("feint-empty" + i, 0);
    const enemy = state.actors.find(
      (a) => a.fighter.id !== state.setup.player,
    )!;
    const result = step(state, {
      kind: "feint",
      actor: state.setup.player,
      target: enemy.fighter.id,
    });
    assert.equal(result.state.feint, null);
    assert.equal(result.state.pending, null);
    assert.equal(
      result.state.actors.find((a) => a.fighter.id === enemy.fighter.id)!
        .fighter.health,
      enemy.fighter.health,
    );
  }
});
