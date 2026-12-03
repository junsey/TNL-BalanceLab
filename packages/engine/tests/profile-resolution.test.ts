import test from "node:test";
import assert from "node:assert/strict";
import { currentCombatFixture } from "../../fixtures/src/current-combat.ts";
import { profiledWeapons } from "../../fixtures/src/weapon-attack-profiles.ts";
import { armors } from "../../fixtures/src/index.ts";
import {
  profileCombatVersion,
  profileEngineVersion,
  resolveWeaponAttackProfile,
} from "../src/attack-profiles.ts";
import { declareAttack, resolveImpact, canAttack } from "../src/attack.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  resolveAction,
  replayTacticalEvent,
  restoreTacticalEncounter,
  type TacticalState,
} from "../src/tactical.ts";
import { seedRng } from "../src/rng.ts";
import { simulationVersions, sameReportVersions } from "../src/versions.ts";
import { stateHash } from "../src/state.ts";
import { applyLabLoadout, currentLoadout } from "../src/loadout.ts";

function setup(seed = "profiles", modelId = "daga") {
  const s = currentCombatFixture(seed);
  s.rules.attackProfilesVersion = profileCombatVersion;
  s.aggressor = "player";
  s.disabled.opportunities = true;
  s.maneuvers = { version: 1, sneakVigor: 1, kickVigor: 1, sweepSurcharge: 1 };
  for (const p of s.participants) {
    const f = p.fighter;
    f.actorType = "human";
    const model = profiledWeapons.find((w) => w.id === modelId)!;
    f.weapon = { model, remaining: null };
    delete f.reserveWeapon;
    delete f.stowedDagger;
    delete f.energy;
    f.hands = { right: "weapon", left: model.twoHanded ? "weapon" : null };
    f.armor = null;
    f.shield = null;
    p.zone = "0,0";
  }
  return s;
}
function ready(modelId = "daga", vigor = 0, pairs = false): TacticalState {
  for (let i = 0; i < 100; i++) {
    const s = setup("profile-ready-" + i, modelId);
    const hero = s.participants.find((p) => p.fighter.id === s.player)!;
    if (pairs)
      hero.fighter = applyLabLoadout(
        hero.fighter,
        {
          ...currentLoadout(hero.fighter),
          primary: "daga",
          reserve: "daga",
          right: "weapon",
          left: "reserve",
          armor: null,
          twoDaggers: true,
        },
        { weapons: profiledWeapons, armors },
      );
    hero.fighter.vigor = vigor;
    const state = startTacticalEncounter(s).state;
    if (getLegalActions(state, s.player).some((a) => a.kind === "attack"))
      return state;
  }
  throw Error("No player action seed");
}
test("Perfiles: a0 solo contenido, selección obligatoria, roto/incapacidad/manos mantienen ilegalidad", () => {
  const state = ready();
  assert.equal(state.engineVersion, profileEngineVersion);
  const actions = getLegalActions(state, state.setup.player).filter(
    (a) => a.kind === "attack",
  );
  assert.ok(actions.length);
  assert.ok(actions.every((a) => a.profile === "contained"));
  const command = actions[0]!;
  assert.throws(
    () =>
      resolveAction(
        state,
        Object.fromEntries(
          Object.entries(command).filter(([key]) => key !== "profile"),
        ),
      ),
    /ilegal/,
  );
  assert.throws(
    () => resolveAction(state, { ...command, profile: "precise" }),
    /ilegal/,
  );
  const hero = state.actors.find((a) => a.fighter.id === state.setup.player)!;
  assert.equal(
    canAttack(
      { ...hero.fighter, weapon: { ...hero.fighter.weapon, remaining: 0 } },
      state.setup.rules,
      false,
      false,
      "contained",
    ),
    false,
  );
  assert.equal(
    canAttack(
      { ...hero.fighter, health: 0 },
      state.setup.rules,
      false,
      false,
      "contained",
    ),
    false,
  );
  assert.equal(
    canAttack(
      { ...hero.fighter, hands: { right: null, left: null } },
      state.setup.rules,
      false,
      false,
      "contained",
    ),
    false,
  );
  const result = resolveAction(state, command);
  assert.deepEqual(replayTacticalEvent(state, result.event), result.state);
  assert.deepEqual(
    restoreTacticalEncounter(JSON.parse(JSON.stringify(result.state))),
    result.state,
  );
  assert.equal(
    result.state.actors.find((a) => a.fighter.id === hero.fighter.id)!.fighter
      .vigor,
    0,
  );
  assert.equal(
    sameReportVersions(
      simulationVersions(state.setup),
      simulationVersions(currentCombatFixture()),
    ),
    false,
  );
});

test("Perfiles: naturales01/100, grados contenidos y captura del perfil independiente del arma al defender", () => {
  const s = setup();
  s.rules.gradeEffectsVersion = "approved-grade-effects-v1";
  s.rules.statusEffectsVersion = "approved-status-effects-v1";
  const a = s.participants[0]!.fighter,
    d = s.participants[1]!.fighter;
  a.vigor = 0;
  const rolls = new Set<number>();
  for (let i = 0; i < 3000 && (!rolls.has(1) || !rolls.has(100)); i++) {
    const r = declareAttack(
      a,
      d,
      seedRng("profile-naturals-" + i),
      s.rules,
      undefined,
      false,
      false,
      "contained",
    );
    rolls.add(r.event.roll);
    assert.equal(r.attacker.vigor, 0);
    if (r.event.roll === 100) {
      assert.equal(r.event.grade, "fumble");
      assert.equal(r.impact, null);
    }
    if (r.event.roll === 1) {
      assert.equal(r.impact!.grade, "critical");
      const changed = {
        ...r.attacker,
        weapon: {
          ...r.attacker.weapon,
          model: profiledWeapons.find((w) => w.id === "espadon")!,
        },
      };
      const result = resolveImpact(r.impact!, changed, d, "none", s.rules);
      assert.equal(
        result.event.damage!.dice.reduce((sum, d) => sum + d.total, 0),
        3,
      );
      assert.ok(!result.defender.conditions?.some((c) => c.id === "bleeding"));
    }
  }
  assert.ok(rolls.has(1) && rolls.has(100));
  for (const [grade, total] of [
    ["normal", 1],
    ["half", 2],
    ["quarter", 3],
    ["critical", 3],
  ] as const) {
    const impact = {
      attacker: a.id,
      defender: d.id,
      grade,
      roll: 1,
      target: 50,
      rng: seedRng("grade"),
      profile: resolveWeaponAttackProfile(a.weapon.model, "contained"),
    };
    const result = resolveImpact(impact, a, d, "none", s.rules);
    assert.equal(
      result.event.damage!.dice.reduce((sum, d) => sum + d.total, 0),
      total,
    );
  }
});

test("Perfiles: dos dagas, cuatro golpes independientes, coste0 contenido o2 preciso por ronda", () => {
  for (const profile of ["contained", "precise"] as const) {
    let state = ready("daga", profile === "contained" ? 0 : 2, true);
    const original = stateHash(state);
    const events = [];
    let attacks = 0;
    for (const minor of [false, true]) {
      const action = getLegalActions(state, state.setup.player).find(
        (a) =>
          a.kind === "attack" &&
          a.profile === profile &&
          (minor ? a.actionCost === "minor" : !a.actionCost && !a.weaponId),
      );
      assert.ok(action);
      let result = resolveAction(state, action);
      events.push(result.event);
      state = result.state;
      while (state.pending) {
        const defense = getLegalActions(state, state.pending.defender).find(
          (a) => a.kind === "defend" && a.defense === "none",
        )!;
        result = resolveAction(state, defense);
        events.push(result.event);
        state = result.state;
      }
    }
    for (const e of events)
      attacks += e.details.filter(
        (d) => d.kind === "IMPACT" || d.kind === "ATTACK_FAILED",
      ).length;
    assert.equal(attacks, 4);
    assert.equal(
      state.actors.find((a) => a.fighter.id === state.setup.player)!.fighter
        .vigor,
      0,
    );
    assert.notEqual(stateHash(state), original);
  }
});

test("Perfiles: Barrido solo preciso, coste normal+1; preparar a0 guarda perfil sin pagarlo", () => {
  const paid = ready("espadon", 4);
  const sweep = getLegalActions(paid, paid.setup.player).find(
    (a) => a.kind === "sweep",
  );
  assert.ok(sweep && sweep.profile === "precise");
  assert.throws(
    () => resolveAction(paid, { ...sweep, profile: "contained" }),
    /ilegal/,
  );
  const swept = resolveAction(paid, sweep);
  assert.equal(
    swept.state.actors.find((a) => a.fighter.id === paid.setup.player)!.fighter
      .vigor,
    0,
  );
  assert.deepEqual(replayTacticalEvent(paid, swept.event), swept.state);
  const state = ready("espadon", 0);
  assert.ok(
    !getLegalActions(state, state.setup.player).some((a) => a.kind === "sweep"),
  );
  const preparation = getLegalActions(state, state.setup.player).find(
    (a) => a.kind === "prepareReactive" && a.profile === "precise",
  );
  assert.ok(preparation);
  const r = resolveAction(state, preparation);
  const actor = r.state.actors.find(
    (a) => a.fighter.id === state.setup.player,
  )!;
  assert.equal(actor.prepared?.profile, "precise");
  assert.equal(actor.fighter.vigor, 0);
  assert.deepEqual(
    restoreTacticalEncounter(JSON.parse(JSON.stringify(r.state))),
    r.state,
  );
});

test("Perfiles: oportunidad contenida gratis conserva límite, continuación y replay", () => {
  let state = ready();
  state = {
    ...state,
    setup: {
      ...state.setup,
      disabled: { ...state.setup.disabled, opportunities: false },
    },
  };
  state = {
    ...state,
    actors: state.actors.map((a) => ({
      ...a,
      fighter: { ...a.fighter, vigor: 0 },
    })),
  };
  const move = getLegalActions(state, state.setup.player).find(
    (a) => a.kind === "move",
  );
  assert.ok(move);
  let result = resolveAction(state, move);
  assert.deepEqual(replayTacticalEvent(state, result.event), result.state);
  state = result.state;
  const enemy = state.opportunities!.continuation!.waiting[0]!;
  const choices = getLegalActions(state, enemy);
  assert.ok(choices.some((a) => a.kind === "opportunity" && !a.accept));
  assert.ok(
    !choices.some((a) => a.kind === "opportunity" && a.profile === "precise"),
  );
  const free = choices.find(
    (a) => a.kind === "opportunity" && a.accept && a.profile === "contained",
  );
  assert.ok(free);
  result = resolveAction(state, free);
  assert.deepEqual(replayTacticalEvent(state, result.event), result.state);
  state = result.state;
  assert.deepEqual(state.opportunities!.used, [[enemy, state.setup.player]]);
  assert.equal(
    state.actors.find((a) => a.fighter.id === enemy)!.fighter.vigor,
    0,
  );
  while (state.pending) {
    const defense = getLegalActions(state, state.pending.defender).find(
      (a) => a.kind === "defend" && a.defense === "none",
    )!;
    result = resolveAction(state, defense);
    assert.deepEqual(replayTacticalEvent(state, result.event), result.state);
    state = result.state;
  }
  assert.equal(state.opportunities!.continuation, null);
  assert.deepEqual(state.opportunities!.used, [[enemy, state.setup.player]]);
});

test("Perfiles: preparación usa el perfil guardado, paga al disparar y omite preciso sin saldo", () => {
  for (const profile of ["contained", "precise"] as const) {
    let state = ready("daga", 0);
    const prepare = getLegalActions(state, state.setup.player).find(
      (a) =>
        a.kind === "prepareReactive" &&
        a.profile === profile &&
        a.trigger === "incomingAttack",
    );
    assert.ok(prepare);
    state = resolveAction(state, prepare).state;
    const enemy = state.actors.find(
      (a) => a.fighter.id !== state.setup.player,
    )!;
    const action = getLegalActions(state, enemy.fighter.id).find(
      (a) => a.kind === "attack" && a.profile === "contained",
    );
    assert.ok(action);
    const result = resolveAction(state, action);
    assert.deepEqual(replayTacticalEvent(state, result.event), result.state);
    const triggered = result.event.details.find(
      (d) => d.kind === "PREPARATION_TRIGGERED",
    );
    assert.ok(triggered);
    assert.equal(triggered.executed, profile === "contained");
    if (profile === "contained")
      assert.equal(result.state.pending?.profile?.id, "contained");
  }
});

test("Perfiles: Arrojar conserva preciso más1d6, sin variante contenida", () => {
  const s = setup();
  const a = s.participants[0]!.fighter,
    d = s.participants[1]!.fighter;
  assert.throws(
    () =>
      declareAttack(
        a,
        d,
        seedRng("no-contained-throw"),
        s.rules,
        undefined,
        true,
        false,
        "contained",
      ),
    /ilegal/,
  );
  for (let i = 0; i < 100; i++) {
    const declared = declareAttack(
      a,
      d,
      seedRng("throw-profile-" + i),
      s.rules,
      undefined,
      true,
      false,
      "precise",
    );
    if (!declared.impact) continue;
    const result = resolveImpact(
      { ...declared.impact, thrown: true },
      declared.attacker,
      d,
      "none",
      s.rules,
    );
    assert.equal(result.event.damage!.dice.at(-1)!.expression, "1d6");
    assert.equal(declared.attacker.vigor, a.vigor - 1);
    return;
  }
  assert.fail("Fixture must hit");
});

test("Perfiles: Diskos sin Energía no cambia al físico y el contenido requiere apagarlo", () => {
  const state = ready("diskos-off", 0);
  const f = state.actors.find(
    (a) => a.fighter.id === state.setup.player,
  )!.fighter;
  const powered = {
    ...f,
    weapon: {
      model: profiledWeapons.find((w) => w.id === "diskos-on")!,
      remaining: null,
    },
    energy: {
      capacity: 10,
      remaining: 0,
      perRound: 0,
      betweenEncounters: 0,
      mode: "powered" as const,
      fallback: f.weapon.model,
    },
  };
  assert.equal(
    canAttack(powered, state.setup.rules, false, false, "special"),
    false,
  );
  assert.equal(
    canAttack(powered, state.setup.rules, false, false, "contained"),
    false,
  );
  assert.equal(
    canAttack(
      { ...powered, energy: { ...powered.energy, mode: "off" } },
      state.setup.rules,
      false,
      false,
      "contained",
    ),
    true,
  );
});

test("Perfiles: contenido conserva reducción por golpe y preciso conserva daño/efectos habilitados", () => {
  const s = setup();
  const a = s.participants[0]!.fighter,
    d = s.participants[1]!.fighter;
  d.armor = { model: armors.find((w) => w.id === "avanzada")!, remaining: 16 };
  for (const grade of ["normal", "half", "quarter", "critical"] as const) {
    const impact = {
      attacker: a.id,
      defender: d.id,
      grade,
      roll: 1,
      target: 50,
      rng: seedRng("armor"),
      profile: resolveWeaponAttackProfile(a.weapon.model, "contained"),
    };
    const result = resolveImpact(impact, a, d, "none", s.rules);
    const rolled = result.event.damage!.dice.reduce(
      (sum, d) => sum + d.total,
      0,
    );
    assert.equal(result.event.damage!.effective, Math.max(0, rolled - 2));
    assert.equal(result.defender.health, d.health - Math.max(0, rolled - 2));
  }
});
