import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

/** One transaction lock serializes deployments, including through a pooler.
 * All existing additive/idempotent migrations commit or roll back together. */
export async function applyDatabaseMigrations(
  url: string,
  report: (file: string) => void = () => {},
) {
  const directory = new URL("../../db/migrations/", import.meta.url);
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    onnotice: () => {},
  });
  try {
    const files = (await readdir(directory))
      .filter((name) => /^\d{3}_[a-z_]+\.sql$/.test(name))
      .sort();
    await sql.begin(async (transaction) => {
      await transaction`SELECT pg_advisory_xact_lock(74201905)`;
      for (const file of files) {
        const text = await readFile(new URL(file, directory), "utf8");
        if (!/^\s*BEGIN;/.test(text) || !/COMMIT;\s*$/.test(text))
          throw new Error("MIGRATION_TRANSACTION_BOUNDARIES_REQUIRED");
        await transaction.unsafe(
          text.replace(/^\s*BEGIN;/, "").replace(/COMMIT;\s*$/, ""),
        );
      }
    });
    for (const file of files) report(file);
  } finally {
    await sql.end({ timeout: 5 });
  }
}
