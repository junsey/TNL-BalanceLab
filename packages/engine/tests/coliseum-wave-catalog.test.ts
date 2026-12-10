import test from "node:test";
import assert from "node:assert/strict";
import {
  waveCompositions,
  compositionIds,
  createWavePlans,
} from "../../fixtures/src/coliseum-wave-provider.ts";
import { operationalColiseumCatalog } from "../../fixtures/src/operational-coliseum.ts";
import { watchmanPlaytestFixture } from "./helpers/playtest-character.ts";
test("All 75 wave candidates resolve to operational models; frozen plans preserve deterministic spawns", () => {
  assert.equal(waveCompositions.flat().length, 25);
  for (const row of waveCompositions.flat()) {
    assert.equal(row.length, 3);
    for (const expr of row) {
      const ids = compositionIds(expr);
      assert.ok(ids.length >= 1 && ids.length <= 12);
      for (const id of ids)
        assert.ok(operationalColiseumCatalog.some((p) => p.id === id));
    }
  }
  const c = watchmanPlaytestFixture().characters[0]!;
  for (let level = 1; level <= 5; level++) {
    const a = createWavePlans(c, level, "plan-check");
    assert.equal(a.length, level + 2);
    assert.deepEqual(a, createWavePlans(c, level, "plan-check"));
    for (const plan of a) assert.equal(plan.setup.participants[0]!.zone, "0,0");
  }
});
