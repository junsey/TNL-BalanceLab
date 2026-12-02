import assert from "node:assert/strict";
import test from "node:test";
import { currentCombatFixture } from "../../fixtures/src/current-combat.ts";
import { weapons } from "../../fixtures/src/index.ts";
import {
  attackSkill,
  canAttack,
  declareAttack,
  describeDefense,
  legalDefenses,
  seedRng,
  rollPercentile,
  simulationVersions,
  startTacticalEncounter,
  restoreTacticalEncounter,
  stateHash,
  deriveHumanReserves,
} from "../src/index.ts";

function pair() {
  const setup = currentCombatFixture();
  const hero = setup.participants[0]!.fighter;
  const rival = setup.participants[1]!.fighter;
  hero.sheet!.attributes.strength = 16;
  hero.sheet!.attributes.dexterity = 12;
  hero.sheet!.attributes.perception = 16;
  hero.sheet!.mastery = {};
  const reserves = deriveHumanReserves(hero.sheet!.attributes);
  Object.assign(hero, reserves, {
    health: reserves.healthMax,
    mentalHealth: reserves.mentalHealthMax,
    vigor: reserves.vigorMax,
  });
  rival.naturalResistance = 10;
  rival.armor = null;
  rival.shield = null;
  return { setup, hero, rival };
}
function natural(value: number) {
  for (let i = 0; i < 10000; i++) {
    const rng = seedRng("untrained-" + i);
    if (rollPercentile(rng).roll === value) return rng;
  }
  throw new Error("No seed");
}
test("Dominio ausente: capacidad34, Resistencia10, naturales24/25/01/100 sin penalización", () => {
  const { setup, hero, rival } = pair();
  assert.equal(attackSkill(hero).capacity, 34);
  assert.ok(canAttack(hero, setup.rules));
  assert.equal(
    declareAttack(hero, rival, natural(24), setup.rules).impact?.grade,
    "normal",
  );
  assert.equal(
    declareAttack(hero, rival, natural(25), setup.rules).impact,
    null,
  );
  assert.equal(
    declareAttack(hero, rival, natural(1), setup.rules).impact?.grade,
    "critical",
  );
  assert.equal(
    declareAttack(hero, rival, natural(100), setup.rules).impact,
    null,
  );
  hero.sheet!.mastery.swords = 20;
  assert.equal(attackSkill(hero).capacity, 54);
});
test("Dominio0: cada modelo compatible, Arrojar con Percepción y Parar con Destreza", () => {
  const { setup, hero } = pair();
  for (const model of weapons) {
    hero.weapon.model = structuredClone(model);
    hero.weapon.remaining = null;
    hero.energy = model.energyPerAttack
      ? {
          capacity: 10,
          remaining: 10,
          perRound: 0,
          betweenEncounters: 0,
          mode: "powered",
          fallback: null,
        }
      : undefined;
    assert.ok(canAttack(hero, setup.rules), model.id);
    assert.equal(attackSkill(hero, model, true).capacity, 34);
    assert.equal(describeDefense(hero, "parry", setup.rules).target, 26);
    assert.equal(
      legalDefenses(hero, undefined, setup.rules).includes("parry"),
      model.parryCapacity !== null,
    );
    hero.weapon.remaining = 0;
    assert.equal(canAttack(hero, setup.rules), false);
  }
  hero.weapon.remaining = null;
  hero.vigor = 0;
  assert.equal(canAttack(hero, setup.rules), false);
  assert.equal(
    legalDefenses(hero, undefined, setup.rules).includes("parry"),
    false,
  );
});
test("Encuentros históricos conservan exigencia anterior y versión/hash al restaurar", () => {
  const { setup, hero } = pair();
  const currentVersions = simulationVersions(setup);
  delete setup.rules.weaponDomainPolicy;
  assert.equal(canAttack(hero, setup.rules), false);
  assert.notDeepEqual(simulationVersions(setup), currentVersions);
  const state = startTacticalEncounter(setup).state;
  assert.equal(
    stateHash(restoreTacticalEncounter(JSON.parse(JSON.stringify(state)))),
    stateHash(state),
  );
  assert.equal(state.setup.rules.weaponDomainPolicy, undefined);
});
