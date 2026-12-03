import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  playtestRewardTables,
  rewardBundle,
} from "../packages/engine/src/playtest-rewards.ts";
const sample = 10000;
const tables = playtestRewardTables.map((table) => {
  const distribution = Array<number>(10).fill(0),
    sums = [0, 0, 0, 0];
  for (let i = 0; i < sample; i++) {
    const b = rewardBundle(table.id, `reward-audit:${table.id}:${i}`);
    distribution[b.id - 1]!++;
    for (const [index, n] of [
      b.goldTokens,
      b.crystals.small,
      b.crystals.medium,
      b.crystals.large,
    ].entries())
      sums[index]! += n;
  }
  assert.equal(
    distribution.reduce((a, b) => a + b, 0),
    sample,
  );
  const theoretical = [0, 0, 0, 0];
  for (const row of table.rows)
    for (const [index, n] of [
      row.goldTokens,
      row.crystals.small,
      row.crystals.medium,
      row.crystals.large,
    ].entries())
      theoretical[index]! += n / 10;
  return {
    tableId: table.id,
    version: table.version,
    eligibleVictories: sample,
    distribution,
    theoreticalMeans: theoretical.map((n) => Number(n.toFixed(3))),
    sampleMeans: sums.map((n) => n / sample),
  };
});
mkdirSync("reports/playtest-fixes/rewards", { recursive: true });
writeFileSync(
  "reports/playtest-fixes/rewards/distribution.json",
  JSON.stringify(
    {
      samplePerTable: sample,
      notes:
        "Diagnóstico de RNG existente; no exige igualdad exacta ni cambia el balance. Niveles4/5 conservan composición pendiente.",
      tables,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Recompensas:60000 victorias elegibles muestreadas; medias/distribución por tabla registradas.",
);
