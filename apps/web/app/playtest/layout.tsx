import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { currentSession } from "../../lib/session";
import { PlaytestShell } from "./shell";
export default async function PlaytestLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await currentSession();
  if (!session?.profileId) redirect("/login");
  return <PlaytestShell alias={session.alias}>{children}</PlaytestShell>;
}
