/** Public root remains the existing Lab until the release acceptance in stage12. */
export function playtestPortalEnabled() {
  return process.env.PLAYTEST_PORTAL_ENABLED === "1";
}
