import { applyDatabaseMigrations } from "./lib/database-migrations.ts";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  if (process.argv.includes("--if-configured"))
    console.log(
      "Sin DATABASE_URL: se omiten las migraciones. El perfil publicado requiere PostgreSQL.",
    );
  else {
    console.error("Configurar DATABASE_URL antes de aplicar migraciones");
    process.exitCode = 1;
  }
} else {
  try {
    await applyDatabaseMigrations(url, (file) =>
      console.log("Migración aplicada", file),
    );
  } catch (error) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      /^[0-9A-Z]{5}$/.test(error.code)
        ? error.code
        : "CONNECTION_OR_MIGRATION_FAILURE";
    console.error(
      "No se pudieron aplicar las migraciones. Revisá DATABASE_URL y permisos de PostgreSQL. Código:",
      code,
    );
    process.exitCode = 1;
  }
}
