import type { ReactNode } from "react";
import { PlaytestHeader } from "./header";
import "./playtest.css";
export function PlaytestShell({
  children,
  alias,
}: {
  children: ReactNode;
  alias: string;
}) {
  return (
    <div className="playtest-shell">
      <a className="pt-skip" href="#playtest-main">
        Saltar al contenido
      </a>
      <PlaytestHeader alias={alias} />
      <main id="playtest-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
