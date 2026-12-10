import { weapon, armor } from "../../schemas/src/index.ts";
import type { Fighter } from "./attack.ts";
import { rollDie } from "./rng.ts";
import type { Rng } from "./rng.ts";
export const technologyVersion = "body-technology-v1";
const ref = {
  schemaVersion: 1,
  revision: 1,
  status: "experimental",
  wear: null,
};
export const dragonArea = weapon.parse({
  ...ref,
  id: "dragon-projection",
  label: "Proyección ígnea",
  durability: null,
  category: "heavy",
  skill: { attribute: "perception", domain: "advancedTechnology" },
  damage: "3d8",
  halfExtra: "1d8",
  quarterExtra: "2d8",
  damageType: "thermal",
  reach: "short",
  extendedReach: null,
  parryCapacity: null,
  energyPerAttack: 0,
  vigorCost: 2,
});
export const dragonProjectile = weapon.parse({
  ...dragonArea,
  id: "dragon-projectile",
  label: "Proyectil ígneo",
  damage: "4d8+4",
  reach: "long",
});
export const exoskeletonArmor = armor.parse({
  ...ref,
  id: "exoskeleton",
  label: "Armadura de exoesqueleto",
  durability: 24,
  weightClass: "heavy",
  protection: 0,
  resistanceBonus: 12,
  directReduction: 3,
  attributeBonuses: { strength: 5, dexterity: 5 },
});
export function coilEntry(emitter: Fighter, target: Fighter, rng: Rng) {
  const device = emitter.technology;
  if (
    !device ||
    device.model.kind !== "coil" ||
    !device.active ||
    !device.remaining ||
    device.durability === 0 ||
    target.electricProtector ||
    emitter.health <= 0 ||
    target.health <= 0
  )
    return null;
  const [roll, next] = rollDie(rng, 6),
    reduction =
      target.armor && target.armor.remaining !== 0
        ? target.armor.model.directReduction
        : 0;
  const damage = Math.max(0, roll - reduction);
  return {
    remaining: device.remaining - 1,
    roll,
    reduction,
    damage,
    rng: next,
  };
}
