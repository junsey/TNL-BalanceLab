import assert from "node:assert/strict";
import test from "node:test";
import { playtestPortalEnabled } from "../lib/playtest-navigation.ts";
test("Playtest release: Home is default and explicit 0 preserves the rollback path", () => {
  assert.equal(playtestPortalEnabled("1"), true);
  assert.equal(playtestPortalEnabled(""), true);
  assert.equal(playtestPortalEnabled("0"), false);
  const previous = process.env.PLAYTEST_PORTAL_ENABLED;
  try {
    delete process.env.PLAYTEST_PORTAL_ENABLED;
    assert.equal(playtestPortalEnabled(), true);
    process.env.PLAYTEST_PORTAL_ENABLED = "0";
    assert.equal(playtestPortalEnabled(), false);
  } finally {
    if (previous === undefined) delete process.env.PLAYTEST_PORTAL_ENABLED;
    else process.env.PLAYTEST_PORTAL_ENABLED = previous;
  }
});
