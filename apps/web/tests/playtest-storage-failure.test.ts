import assert from "node:assert/strict";
import test from "node:test";
import {
  playtestStorageFailure,
  playtestStorageDiagnostic,
} from "../lib/playtest-storage-failure.ts";

test("Playtest: missing configuration and missing schema have actionable, distinct diagnostics", () => {
  const missing = new Error("DATABASE_UNAVAILABLE");
  assert.equal(
    playtestStorageFailure(missing, false).code,
    "STORAGE_NOT_CONFIGURED",
  );
  assert.match(playtestStorageFailure(missing, false).error, /DATABASE_URL/);
  assert.equal(playtestStorageDiagnostic(missing), "DATABASE_UNAVAILABLE");
  const schema = { code: "42P01", message: "private SQL and profile data" };
  assert.equal(
    playtestStorageFailure(schema, false).code,
    "STORAGE_SCHEMA_MISSING",
  );
  assert.match(
    playtestStorageFailure(schema, false).error,
    /005_playtest_profiles/,
  );
  assert.equal(playtestStorageDiagnostic(schema), "42P01");
});

test("Playtest: read failure does not claim a save, uncertain writes retain recovery instructions, secrets stay private", () => {
  const secret =
    "postgres://private-user:private-password@private-host/database";
  for (const error of [
    new Error(secret),
    { code: secret, message: secret, detail: secret },
    { code: "ECONNREFUSED", message: secret },
    null,
  ]) {
    const read = playtestStorageFailure(error, false);
    const write = playtestStorageFailure(error, true);
    assert.match(read.error, /cargar el perfil/);
    assert.match(write.error, /confirmar el guardado/);
    assert.doesNotMatch(
      JSON.stringify([read, write, playtestStorageDiagnostic(error)]),
      /private-/,
    );
  }
  assert.equal(
    playtestStorageDiagnostic({ code: "ECONNREFUSED" }),
    "ECONNREFUSED",
  );
});
