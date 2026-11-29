import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { currentSession } from "../../lib/session";
import "./playtest.css";
export default async function PlaytestLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await currentSession();
  if (!session?.profileId) redirect("/login");
  return (
    <div className="playtest-shell">
      <a className="pt-skip" href="#playtest-main">
        Saltar al contenido
      </a>
      <header className="pt-top">
        <a href="/" className="pt-brand">
          THE NIGHT LAND <span>PLAYTEST</span>
        </a>
        <span>{session.alias}</span>
      </header>
      <main id="playtest-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
