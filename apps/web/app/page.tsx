import { redirect } from "next/navigation";
import { currentSession, developmentAccess } from "../lib/session";
import { Lab } from "./lab";
import { playtestPortalEnabled } from "../lib/playtest-navigation";
import { PlaytestShell } from "./playtest/shell";
import { PlaytestHome } from "./playtest/home";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  const session = await currentSession();
  if (!session) redirect("/login");
  if (playtestPortalEnabled() && mode !== "creation") {
    if (!session.profileId) redirect("/login");
    return (
      <PlaytestShell alias={session.alias}>
        <PlaytestHome />
      </PlaytestShell>
    );
  }
  return (
    <Lab
      alias={session.alias}
      shared={!developmentAccess()}
      initialMode={mode === "creation" ? "creation" : "auto"}
      homeHref={playtestPortalEnabled() ? "/" : undefined}
    />
  );
}
