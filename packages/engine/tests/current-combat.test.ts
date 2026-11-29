import assert from "node:assert/strict";
import test from "node:test";
import { currentCombatFixture } from "../../fixtures/src/current-combat.ts";
import {
  coliseumCatalog,
  currentCreatureCatalog,
  currentColiseumCatalogVersion,
} from "../../fixtures/src/coliseum.ts";
import { weapons, armors } from "../../fixtures/src/index.ts";
import {
  startTacticalEncounter,
  restoreTacticalEncounter,
  runAutomaticEncounter,
  getLegalActions,
  resolveAction,
  replayTacticalEvent,
  stateHash,
  previewAttack,
  declareAttack,
  resolveImpact,
  attackSkill,
  describeDefense,
  compareResistanceAttack,
  coreResistance,
  seedRng,
  rollPercentile,
  currentRecoverySides,
  recoverVigor,
  psychologicalDamage,
  resolvePsychologicalEvent,
  currentCalculationVersion,
  fighterState,
  legalDefenses,
  type Fighter,
  type TacticalSetup,
  attributeBonus,
  applyLabLoadout,
  currentLoadout,
  sameReportVersions,
  simulationVersions,
  currentModelOmissions,
  runBatchChunk,
} from "../src/index.ts";

function rollSeed(natural: number) {
  for (let i = 0; i < 10000; i++) {
    const rng = seedRng("current-d100-" + i);
    if (rollPercentile(rng).roll === natural) return rng;
  }
  throw new Error("Natural determinista no encontrado");
}
function pair() {
  const setup = currentCombatFixture();
  return {
    setup,
    hero: setup.participants[0]!.fighter,
    rival: setup.participants[1]!.fighter,
  };
}

test("Combate vigente: modelos de criatura conservan bases/dados y recalculan reservas sin tope humano", () => {
  for (const profile of currentCreatureCatalog.filter(
    (p) => !p.pending.length,
  )) {
    const old = coliseumCatalog
      .find((p) => p.id === profile.id)!
      .instantiate("current-model", profile.id);
    const next = profile.instantiate("current-model", profile.id);
    assert.deepEqual(profile.instantiate("current-model", profile.id), next);
    assert.deepEqual(
      next.fighter.creatureAttributes,
      old.fighter.creatureAttributes,
    );
    assert.deepEqual(
      next.rolls.map((r) => r.faces),
      old.rolls.map((r) => r.faces),
    );
    assert.equal(next.fighter.catalogVersion, currentColiseumCatalogVersion);
    const a = next.fighter.creatureAttributes!;
    assert.equal(
      next.fighter.healthMax - old.fighter.healthMax,
      Math.floor(attributeBonus(a.strength!) / 2) - Math.floor(a.strength! / 2),
    );
    assert.equal(
      next.fighter.mentalHealthMax! - old.fighter.mentalHealthMax!,
      Math.floor(attributeBonus(a.will!) / 2) - Math.floor(a.will! / 2),
    );
    assert.equal(next.fighter.naturalResistance, old.fighter.naturalResistance);
    if (next.fighter.vigorAbsent) {
      assert.equal(next.fighter.vigorMax, 0);
      assert.equal(next.fighter.creatureRecovery, undefined);
    }
    const setup = currentCombatFixture("current-species-" + profile.id);
    setup.participants[1] = { fighter: next.fighter, zone: "0,0" };
    const state = startTacticalEncounter(setup).state;
    const result = runAutomaticEncounter(state, new Map(), {
      recordEvents: true,
    });
    assert.notEqual(result.state.outcome, "failed_engine");
    assert.equal(
      stateHash(
        restoreTacticalEncounter(JSON.parse(JSON.stringify(result.state))),
      ),
      result.hash,
    );
  }
});

test("Combate vigente: Dos Dagas documentado conserva pareja de golpes por1Vigor y replay", () => {
  let initial;
  for (let index = 0; index < 100; index++) {
    const setup = currentCombatFixture("current-pairs-" + index),
      hero = setup.participants[0]!;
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
      { weapons, armors },
    );
    hero.fighter.vigor = 1;
    const state = startTacticalEncounter(setup).state;
    if (getLegalActions(state, setup.player).some((a) => a.kind === "attack")) {
      initial = state;
      break;
    }
  }
  assert.ok(initial);
  const attack = getLegalActions(initial, initial.setup.player).find(
    (a) => a.kind === "attack" && !a.actionCost && !a.weaponId,
  );
  assert.ok(attack);
  let result = resolveAction(initial, attack),
    state = result.state;
  assert.equal(
    stateHash(replayTacticalEvent(initial, result.event)),
    stateHash(state),
  );
  const details = [...result.event.details];
  while (state.pending) {
    const defense = getLegalActions(state, state.pending.defender).find(
      (a) => a.kind === "defend" && a.defense === "none",
    );
    assert.ok(defense);
    result = resolveAction(state, defense);
    assert.equal(
      stateHash(replayTacticalEvent(state, result.event)),
      stateHash(result.state),
    );
    details.push(...result.event.details);
    state = result.state;
  }
  assert.equal(
    details.filter((d) => d.kind === "IMPACT" || d.kind === "ATTACK_FAILED")
      .length,
    2,
  );
  assert.equal(
    state.actors.find((a) => a.fighter.id === state.setup.player)!.fighter
      .vigor,
    0,
  );
});

test("Combate vigente: 01 impacta cualquier Resistencia, previsión mínima1% y100 siempre pifia", () => {
  const { setup, hero, rival } = pair();
  rival.naturalResistance = 10000;
  assert.equal(previewAttack(hero, rival, setup.rules)!.probability, 1);
  const declared = declareAttack(hero, rival, rollSeed(1), setup.rules);
  assert.equal(declared.impact!.grade, "critical");
  assert.equal(declared.event.naturalOnePolicy, "CORE:alwaysCritical");
  assert.equal(
    declareAttack(hero, rival, rollSeed(100), setup.rules).impact,
    null,
  );
  assert.ok(
    legalDefenses(rival, declared.impact!.resistance, setup.rules).includes(
      "dodge",
    ),
  );
  assert.equal(declared.rng.draws, 2);
});

test("Combate vigente: Capacidad162, grados completos, Destreza defensiva y Percepción para Arrojar", () => {
  const { setup, hero, rival } = pair();
  hero.sheet!.attributes.strength = 30;
  hero.sheet!.mastery.swords = 100;
  hero.sheet!.attributes.dexterity = 10;
  hero.sheet!.attributes.perception = 20;
  hero.sheet!.mastery.throwing = 15;
  assert.equal(attackSkill(hero).capacity, 162);
  assert.equal(previewAttack(hero, rival, setup.rules)!.thresholds.quarter, 40);
  assert.equal(attackSkill(hero, hero.stowedDagger!.model, true).capacity, 57);
  assert.equal(describeDefense(hero, "parry", setup.rules).target, 122);
  assert.equal(
    declareAttack(hero, rival, rollSeed(100), setup.rules).impact,
    null,
  );
  const config = coreResistance(hero, rival);
  assert.equal(compareResistanceAttack(config, 30).initial.grade, "quarter");
  hero.mastery = 0;
  assert.equal(attackSkill(hero).capacity, 162);
});

test("Combate vigente: escudo recompara el mismo natural, incluso01, sin nuevo dado", () => {
  const { setup, hero, rival } = pair();
  rival.shield = {
    remaining: 8,
    model: {
      schemaVersion: 1,
      revision: 1,
      id: "shield-test",
      label: "Escudo de test",
      category: "light",
      absorption: null,
      resistanceBonus: 100,
      durability: 8,
      wear: null,
    },
  };
  const declared = declareAttack(hero, rival, rollSeed(1), setup.rules);
  assert.equal(declared.impact!.grade, "critical");
  const blocked = resolveImpact(
    declared.impact!,
    declared.attacker,
    declared.defender,
    "block",
    setup.rules,
  );
  assert.equal(blocked.event.success, true);
  assert.equal(blocked.event.damage, null);
  assert.deepEqual(blocked.rng, declared.rng);
  assert.equal(blocked.defender.vigor, rival.vigor - 1);
});

test("Combate vigente: lesión crítica solo con daño efectivo≥1 y Tomar Aliento se interrumpe con daño0", () => {
  const { setup, hero, rival } = pair();
  setup.rules.criticalInjuries = true;
  rival.recovery = "resting";
  rival.armor!.model.directReduction = 10000;
  const declared = declareAttack(hero, rival, rollSeed(1), setup.rules);
  assert.equal(declared.defender.recovery, "interrupted");
  const result = resolveImpact(
    declared.impact!,
    declared.attacker,
    declared.defender,
    "none",
    setup.rules,
  );
  assert.equal(result.event.damage!.effective, 0);
  assert.equal(result.defender.health, rival.health);
  assert.ok(
    !result.unresolved.some((rule) => rule.startsWith("critical-injury")),
  );
  rival.armor = null;
  const withDamage = declareAttack(hero, rival, rollSeed(1), setup.rules);
  const hit = resolveImpact(
    withDamage.impact!,
    withDamage.attacker,
    withDamage.defender,
    "none",
    setup.rules,
  );
  assert.ok(hit.event.damage!.effective > 0);
  assert.ok(hit.unresolved.some((rule) => rule.startsWith("critical-injury")));
});

test("Combate vigente: Aguante125+ usa d12,100–124d10 y mitad de recuperación completa", () => {
  assert.deepEqual(
    [0, 24, 25, 49, 50, 74, 75, 99, 100, 124, 125, 500].map(
      currentRecoverySides,
    ),
    [2, 2, 4, 4, 6, 6, 8, 8, 10, 10, 12, 12],
  );
  const rng = seedRng("current-recovery");
  for (const endurance of [100, 125, 162]) {
    const full = recoverVigor(rng, endurance, false, true);
    const interrupted = recoverVigor(rng, endurance, true, true);
    assert.equal(interrupted.amount, Math.floor(full.amount / 2));
    assert.deepEqual(interrupted.rng, full.rng);
  }
});

test("Combate vigente: manual, IA, replay y restauración coinciden con capacidades>100", () => {
  const setup = currentCombatFixture("current-full-flow");
  for (const { fighter } of setup.participants) {
    for (const key of ["alert", "dodge", "endurance"] as const)
      fighter.sheet!.training[key] = 100;
    fighter.sheet!.mastery.swords = 100;
  }
  const initial = startTacticalEncounter(setup).state;
  const automatic = runAutomaticEncounter(initial, new Map(), {
    recordEvents: true,
  });
  assert.ok(automatic.steps > 0);
  let manual = initial,
    replay = initial;
  for (const event of automatic.events!) {
    const result = resolveAction(manual, event.action);
    assert.deepEqual(result.event.details, event.details);
    manual = result.state;
    replay = replayTacticalEvent(replay, event);
    assert.equal(
      stateHash(restoreTacticalEncounter(JSON.parse(JSON.stringify(manual)))),
      stateHash(manual),
    );
  }
  assert.equal(stateHash(manual), automatic.hash);
  assert.equal(stateHash(replay), automatic.hash);
  assert.equal(automatic.versions.naturalOnePolicy, "CORE:alwaysCritical");
});

test("Combate vigente: Mental0 termina por pérdida de control, sin muerte ni acciones", () => {
  const setup = currentCombatFixture();
  setup.participants[0]!.fighter.mentalHealth = 0;
  const state = startTacticalEncounter(setup).state;
  assert.equal(state.outcome, "lost_control");
  assert.ok(state.actors[0]!.fighter.health > 0);
  assert.equal(getLegalActions(state, setup.player).length, 0);
  assert.equal(
    runAutomaticEncounter(state, new Map()).status,
    "completed_reduced_model",
  );
});

test("Combate vigente: lote registra la misma versión, eventos y resultado que ejecución individual", () => {
  const setup = currentCombatFixture("current-batch");
  const batch = runBatchChunk(
    {
      setup,
      requested: 1,
      encounterLimit: 1,
      mode: "encounter",
      profiles: {},
      capture: [0],
    },
    0,
    1,
  );
  const encounter = batch.captures[0]!.chain.encounters[0]!;
  const individual = runAutomaticEncounter(encounter.initial!, new Map(), {
    recordEvents: true,
  });
  assert.equal(individual.hash, encounter.hash);
  assert.deepEqual(individual.events, encounter.events);
  assert.deepEqual(individual.metrics, batch.results[0]!.metrics);
  assert.ok(batch.versions!.rulesVersion.includes("omitted:"));
});

test("Combate vigente: Temple leve/grave/extremo, redondeo y evento explícito reproducible", () => {
  assert.equal(psychologicalDamage(50, 60, "mild", 9).damage, 0);
  assert.equal(psychologicalDamage(50, 60, "grave", 9).damage, 4);
  assert.equal(psychologicalDamage(30, 60, "grave", 9).damage, 0);
  assert.equal(psychologicalDamage(30, 60, "extreme", 9).damage, 4);
  assert.equal(psychologicalDamage(15, 60, "extreme", 9).damage, 0);
  assert.equal(psychologicalDamage(100, 162, "mild", 9).damage, 9);
  assert.equal(psychologicalDamage(1, 0, "extreme", 9).damage, 0);
  const input = {
    will: 14,
    templeTraining: 25,
    mentalHealth: 1,
    severity: "extreme" as const,
    amount: 9,
  };
  const result = resolvePsychologicalEvent(input, rollSeed(100));
  assert.equal(result.controlLost, true);
  assert.equal(result.mentalHealth, -8);
  assert.deepEqual(resolvePsychologicalEvent(input, rollSeed(100)), result);
});

test("Combate vigente: no admite mezcla de escalas ni módulos antiguos en inicio o restauración", () => {
  const base = currentCombatFixture();
  const enabled = structuredClone(base);
  enabled.rules.criticalInjuries = true;
  assert.ok(
    currentModelOmissions(base.rules).some(
      (module) => module.id === "critical-injuries",
    ),
  );
  assert.equal(
    sameReportVersions(simulationVersions(base), simulationVersions(enabled)),
    false,
  );
  const mutate = (change: (setup: TacticalSetup) => void) => {
    const setup = currentCombatFixture();
    change(setup);
    assert.throws(() => startTacticalEncounter(setup));
  };
  mutate((s) => {
    s.rules.statusEffectsVersion = "approved-status-effects-v1";
  });
  mutate((s) => {
    s.rules.gradeEffectsVersion = "approved-grade-effects-v1";
  });
  mutate((s) => {
    s.rules.calculationVersion = "core03-sheet-v1";
  });
  mutate((s) => {
    s.rules.combatVersion = "core03-combat-v1";
  });
  mutate((s) => {
    delete s.participants[0]!.fighter.source;
  });
  mutate((s) => {
    s.participants[0]!.fighter.source!.status = "HISTORICO";
  });
  const state = JSON.parse(
    JSON.stringify(startTacticalEncounter(currentCombatFixture()).state),
  );
  state.setup.rules.statusEffectsVersion = "approved-status-effects-v1";
  assert.throws(() => restoreTacticalEncounter(state));
  delete state.setup.rules.statusEffectsVersion;
  delete state.setup.participants[0].fighter.source;
  assert.throws(() => restoreTacticalEncounter(state));
});

test("Combate vigente: criaturas usan Atributo+valor propios y reacción con coste de ficha", () => {
  const { hero } = pair();
  const creature: Fighter = {
    ...structuredClone(hero),
    actorType: "creature",
    id: "synthetic-test-only",
    source: {
      sourceDoc: "Prueba unitaria sintética, no especie de catálogo",
      sourceSection: "Aritmética, no balance",
      status: "BANCO_DE_PRUEBAS",
    },
    creatureAttributes: { strength: 70, dexterity: 40, perception: 30 },
    creatureActions: [
      { model: hero.weapon.model, attributeKey: "strength", value: 40 },
    ],
    creatureSkills: { alert: { attributeKey: "perception", value: 10 } },
    creatureReactions: {
      dodge: { attributeKey: "dexterity", value: 20, vigorCost: 1 },
    },
  };
  delete creature.sheet;
  assert.ok(fighterState.safeParse(creature).success);
  assert.equal(attackSkill(creature).capacity, 182);
  assert.equal(describeDefense(creature, "dodge").target, 102);
  assert.equal(describeDefense(creature, "dodge").cost, 1);
  creature.creatureAttributes!.strength = 75;
  assert.equal(attackSkill(creature).capacity, 192);
  delete creature.creatureReactions;
  assert.ok(!legalDefenses(creature).includes("dodge"));
  assert.equal(creature.rulesVersion, currentCalculationVersion);
});
