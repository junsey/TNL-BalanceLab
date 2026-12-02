import type { ReactNode } from "react";
import { PlaytestHeader } from "./header";
import "./playtest.css";
import { playtestPortalEnabled } from "../../lib/playtest-navigation";
export function PlaytestShell({
  children,
  alias,
}: {
  children: ReactNode;
  alias: string;
}) {
  return (
    <div
      className="playtest-shell"
      data-home-href={playtestPortalEnabled() ? "/" : "/playtest"}
    >
      <a className="pt-skip" href="#playtest-main">
        Saltar al contenido
      </a>
      <PlaytestHeader
        alias={alias}
        homeHref={playtestPortalEnabled() ? "/" : "/playtest"}
      />
      <main id="playtest-main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
