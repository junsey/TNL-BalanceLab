import test from "node:test";
import assert from "node:assert/strict";
import { operationalColiseumCatalog } from "../../fixtures/src/operational-coliseum.ts";
import { deriveHumanReserves } from "../src/current-rules.ts";
import { fighterState } from "../src/attack.ts";
test("Ten operational profiles generate independent reproducible fighters without enabling definitive pending mechanics", () => {
  assert.equal(operationalColiseumCatalog.length, 10);
  for (const p of operationalColiseumCatalog) {
    const a = p.instantiate("catalog-check", "instance"),
      b = p.instantiate("catalog-check", "instance");
    assert.deepEqual(a, b);
    fighterState.parse(a.fighter);
    assert.notDeepEqual(
      a.fighter,
      p.instantiate("different-seed", "instance").fighter,
    );
    if (p.kind === "human")
      assert.deepEqual(deriveHumanReserves(a.fighter.sheet!.attributes), {
        healthMax: a.fighter.healthMax,
        mentalHealthMax: a.fighter.mentalHealthMax,
        vigorMax: a.fighter.vigorMax,
      });
  }
  const beast = operationalColiseumCatalog
    .find((p) => p.id === "fourteen_legged_beast")!
    .instantiate("roll", "beast").fighter;
  assert.ok(
    beast.creatureActions!.some(
      (a) => a.area && a.model.id === "roll" && a.model.vigorCost === 3,
    ),
  );
});
