import test from "node:test";
import assert from "node:assert/strict";
import {
  weaponAttackProfiles,
  weaponAttackProfile,
  damageExpression,
  weapon,
} from "../../schemas/src/index.ts";
import { weapons } from "../../fixtures/src/index.ts";
import {
  profiledWeapons,
  weaponProfileInventory,
} from "../../fixtures/src/weapon-attack-profiles.ts";
import { playtestEquipmentCatalog } from "../../fixtures/src/playtest-equipment.ts";
import {
  resolveWeaponAttackProfile,
  rollAttackProfileDamage,
  rollProfileDamageExpression,
} from "../src/attack-profiles.ts";
import { seedRng } from "../src/rng.ts";
import { rollWeaponDamage } from "../src/attack.ts";
import { stateHash } from "../src/state.ts";

test("Perfiles: ocho adaptadores, siete armas físicas, catálogo comercial sin duplicados ni cambio de precios", () => {
  assert.equal(profiledWeapons.length, 8);
  assert.equal(weaponProfileInventory.physicalWeapons.length, 7);
  assert.deepEqual(weaponProfileInventory.missingValues, []);
  const damage = ["1", "1d4", "1d4", "1d6", "1d8", "1d6", "1d8"];
  profiledWeapons
    .filter((w) => w.id !== "diskos-on")
    .forEach((w, i) => {
      const old = weapons.find((o) => o.id === w.id)!;
      const contained = resolveWeaponAttackProfile(w, "contained");
      assert.equal(contained.damage, damage[i]);
      assert.equal(contained.vigorCost, 0);
      assert.equal(contained.energyCost, 0);
      assert.deepEqual(
        [
          contained.offensiveEffects,
          contained.statuses,
          contained.criticalInjuries,
        ],
        [false, false, false],
      );
      const precise = resolveWeaponAttackProfile(w, "precise");
      assert.deepEqual(
        [precise.damage, precise.halfExtra, precise.quarterExtra],
        [old.damage, old.halfExtra, old.quarterExtra],
      );
      const unchanged = (model: typeof old) =>
        Object.fromEntries(
          Object.entries(model).filter(
            ([key]) => !["revision", "attackProfiles"].includes(key),
          ),
        );
      assert.deepEqual(unchanged(w), unchanged(old));
    });
  const diskos = playtestEquipmentCatalog.filter((i) =>
    i.weapon?.id.startsWith("diskos-"),
  );
  assert.equal(diskos.length, 1);
  assert.equal(diskos[0]!.price, 100);
  assert.equal(diskos[0]!.weapon!.id, "diskos-off");
  assert.ok(weapons.every((w) => w.attackProfiles === undefined));
});

test("Perfiles: constantes sin RNG, extras no acumulativos y preciso idéntico al daño histórico", () => {
  const dagger = profiledWeapons.find((w) => w.id === "daga")!;
  const profile = resolveWeaponAttackProfile(dagger, "contained");
  const rng = seedRng("profiles-constants");
  for (const [grade, total] of [
    ["normal", 1],
    ["half", 2],
    ["quarter", 3],
    ["critical", 3],
  ] as const) {
    const roll = rollAttackProfileDamage(profile, grade, rng);
    assert.equal(roll.total, total);
    assert.deepEqual(roll.rng, rng);
    assert.ok(roll.dice.every((d) => d.faces.length === 0));
  }
  for (const w of profiledWeapons)
    for (const grade of ["normal", "half", "quarter", "critical"] as const) {
      const profile = resolveWeaponAttackProfile(
        w,
        w.id === "diskos-on" ? "special" : "precise",
      );
      assert.deepEqual(
        rollAttackProfileDamage(profile, grade, rng),
        rollWeaponDamage(
          weapons.find((o) => o.id === w.id)!,
          grade,
          rng,
        ),
      );
    }
  assert.deepEqual(rollProfileDamageExpression("0", rng), {
    faces: [],
    total: 0,
    rng,
  });
});

test("Perfiles: modo explícito, captura inmutable, validación estricta y snapshot histórico intacto", () => {
  const off = profiledWeapons.find((w) => w.id === "diskos-off")!;
  const on = profiledWeapons.find((w) => w.id === "diskos-on")!;
  const oldHash = stateHash(weapons);
  assert.throws(() => resolveWeaponAttackProfile(on, "contained"), /modo/);
  assert.throws(() => resolveWeaponAttackProfile(off, "special"), /modo/);
  assert.throws(() => resolveWeaponAttackProfile(weapons[0]!, "contained"));
  assert.equal(on.attackProfiles!.physicalWeaponId, off.id);
  assert.ok(off.twoHanded && on.twoHanded);
  const special = resolveWeaponAttackProfile(on, "special");
  assert.deepEqual(
    [special.damage, special.vigorCost, special.energyCost],
    ["4d8+4", 3, 1],
  );
  assert.ok(Object.isFrozen(special));
  assert.notEqual(special, on.attackProfiles!.profiles[0]);
  assert.throws(() =>
    weaponAttackProfile.parse({ ...special, id: "contained" }),
  );
  assert.throws(() =>
    weaponAttackProfiles.parse({
      ...off.attackProfiles,
      profiles: [special, special],
    }),
  );
  assert.throws(() =>
    weaponAttackProfiles.parse({
      ...on.attackProfiles,
      profiles: off.attackProfiles!.profiles,
    }),
  );
  assert.throws(() =>
    weapon.parse({
      ...off,
      attackProfiles: { ...off.attackProfiles, version: "unknown" },
    }),
  );
  for (const bad of [
    "-1",
    "1.5",
    "0d6",
    "1d1",
    "1d8+garbage",
    "10000d6",
    "1\n",
  ])
    assert.equal(damageExpression.safeParse(bad).success, false, bad);
  assert.equal(stateHash(weapons), oldHash);
});
