import { tacticalDemo } from "./tactical-demo.ts";
import { demoCharacterDocument } from "./combat-documents.ts";
import { migrateCurrentHuman } from "../../engine/src/current-migration.ts";
import {
  deriveHumanReserves,
  currentCalculationVersion,
} from "../../engine/src/current-rules.ts";
import { commonSkills } from "../../engine/src/skills.ts";
import type { TacticalSetup } from "../../engine/src/tactical.ts";

/** Two copies of an approved human preset, explicitly converted; no new creature statistics. */
export function currentCombatFixture(
  seed = "current-core-test",
): TacticalSetup {
  const setup = tacticalDemo(seed);
  const migrated = migrateCurrentHuman(demoCharacterDocument);
  if (!migrated.document)
    throw new Error("El fixture humano requiere revisión");
  const card = migrated.document;
  const hero = structuredClone(
    setup.participants.find((p) => p.fighter.id === setup.player)!,
  );
  const f = hero.fighter;
  f.schemaVersion = 3;
  f.rulesVersion = currentCalculationVersion;
  f.sheet = {
    name: card.name,
    role: "Fixture humano convertido",
    attributes: card.attributes,
    training: card.training,
    mastery: card.mastery,
  };
  const reserves = deriveHumanReserves(card.attributes);
  Object.assign(f, reserves, {
    health: reserves.healthMax,
    mentalHealth: reserves.mentalHealthMax,
    vigor: reserves.vigorMax,
  });
  Object.assign(f, commonSkills(f));
  hero.zone = "0,0";
  const rival = structuredClone(hero);
  rival.fighter.id = "rival-de-ensayo";
  rival.fighter.sheet!.name = "Rival de ensayo";
  setup.participants = [hero, rival];
  setup.rules = {
    ...setup.rules,
    calculationVersion: currentCalculationVersion,
    combatVersion: "core03-combat-v2",
    weaponDomainPolicy: "bonus-plus-domain-v1",
  };
  delete setup.rules.gradeEffectsVersion;
  delete setup.rules.statusEffectsVersion;
  delete setup.rules.resistance;
  delete setup.rules.tables;
  setup.rules.dodgeDisplacement = false;
  setup.roundLimit = 8;
  return setup;
}
