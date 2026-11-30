/** Public diagnostics never include a connection string or database contents. */
export function playtestStorageFailure(error: unknown, writing: boolean) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (error instanceof Error && error.message === "DATABASE_UNAVAILABLE")
    return {
      code: "STORAGE_NOT_CONFIGURED",
      error:
        "Falta configurar DATABASE_URL en Vercel para este ambiente y volver a desplegar. El perfil necesita una base PostgreSQL.",
    };
  if (code === "42P01")
    return {
      code: "STORAGE_SCHEMA_MISSING",
      error:
        "La base de datos no tiene las tablas del perfil. Aplicá las migraciones del proyecto, incluida 005_playtest_profiles.sql, y reintentá la carga.",
    };
  return {
    code: "STORAGE_UNAVAILABLE",
    error: writing
      ? "No se pudo confirmar el guardado. Recargá el estado antes de reintentar."
      : "No se pudo cargar el perfil desde la base de datos. Revisá la conexión PostgreSQL en el despliegue y reintentá la carga.",
  };
}

/** Only a SQLSTATE or a known transport code may reach application logs. */
export function playtestStorageDiagnostic(error: unknown) {
  if (error instanceof Error && error.message === "DATABASE_UNAVAILABLE")
    return "DATABASE_UNAVAILABLE";
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  return typeof code === "string" &&
    (/^[0-9A-Z]{5}$/.test(code) ||
      ["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT"].includes(code))
    ? code
    : "UNKNOWN_STORAGE_FAILURE";
}
