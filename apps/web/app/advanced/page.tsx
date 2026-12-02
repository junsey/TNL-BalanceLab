import { redirect } from "next/navigation";
import { currentSession, developmentAccess } from "../../lib/session";
import { Lab } from "../lab";
import { playtestPortalEnabled } from "../../lib/playtest-navigation";
export default async function AdvancedPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const session = await currentSession();
  if (!session) redirect("/login");
  const { mode } = await searchParams;
  return (
    <Lab
      alias={session.alias}
      shared={!developmentAccess()}
      initialMode={mode === "creation" ? "creation" : "auto"}
      homeHref={playtestPortalEnabled() ? "/" : "/playtest"}
    />
  );
}
