/** Released portal is the default; explicit 0 temporarily restores the Lab. */
export function playtestPortalEnabled(
  value = process.env.PLAYTEST_PORTAL_ENABLED,
) {
  return value !== "0";
}
