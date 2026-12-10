import test from "node:test";
import assert from "node:assert/strict";
import {
  bandReward,
  rewardBands,
  rollWaveReward,
} from "../src/coliseum-wave-rewards.ts";
test("All independent money/crystal faces satisfy the approved six bands", () => {
  const ranges = [
    [2, 7],
    [4, 9],
    [6, 15],
    [9, 18],
    [13, 22],
    [19, 28],
  ];
  for (let band = 1; band <= 6; band++)
    for (let m = 1; m <= 10; m++)
      for (let c = 1; c <= 10; c++) {
        const r = bandReward(band, m, c);
        assert.ok(
          r.goldTokens >= ranges[band - 1]![0]! &&
            r.goldTokens <= ranges[band - 1]![1]!,
        );
        assert.deepEqual(r.crystals, bandReward(band, 1, c).crystals);
        assert.equal(r.goldTokens, bandReward(band, m, 1).goldTokens);
      }
  assert.deepEqual(
    rewardBands.map((b) => b.length),
    [3, 4, 5, 6, 7],
  );
  assert.deepEqual(bandReward(1, 1, 10), {
    goldTokens: 2,
    crystals: { small: 2, medium: 0, large: 0 },
  });
  const input = {
    attemptId: "00000000-0000-4000-8000-000000000001",
    characterId: "00000000-0000-4000-8000-000000000002",
    level: 5,
    wave: 7,
    seed: "wave-reward",
    victoryHash: "a".repeat(64),
  };
  assert.deepEqual(rollWaveReward(input), rollWaveReward(input));
});
