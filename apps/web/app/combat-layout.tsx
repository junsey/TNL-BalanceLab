"use client";
import type { ComponentProps } from "react";
import {
  currentCalculationVersion,
  currentModelOmissions,
  type TacticalState,
} from "../../../packages/engine/src/index.ts";
import { TacticalBoard, CommandMenu, EnemyPanel } from "./combat-view";
import { PartyBar } from "./party-bar";
import { LatestResolution } from "./combat-log";
import { FeintReaction } from "./feint-reaction";

export function CombatLayout({
  state,
  name,
  active,
  paused,
  onActor,
  onSheet,
  commands,
  board,
  enemies,
  events,
  cursor,
  basic = false,
  roleLabel,
  commandDock = false,
}: {
  state: TacticalState;
  name: (id: string) => string;
  active: string;
  paused: boolean;
  onActor: (id: string) => void;
  onSheet: (id: string) => void;
  commands: Omit<ComponentProps<typeof CommandMenu>, "state">;
  board: Omit<ComponentProps<typeof TacticalBoard>, "state" | "name">;
  enemies: Omit<
    ComponentProps<typeof EnemyPanel>,
    "state" | "name" | "active" | "onSelect"
  >;
  events: ComponentProps<typeof LatestResolution>["events"];
  cursor: number | null;
  basic?: boolean;
  roleLabel?: string;
  commandDock?: boolean;
}) {
  const ids = state.setup.playerTeam ?? [state.setup.player];
  const actors = ids.flatMap((id) =>
    state.actors.filter((a) => a.fighter.id === id),
  );
  return (
    <div className="combat-layout">
      <FeintReaction
        state={state}
        active={active}
        manual={commands.manual}
        onAction={commands.onAction}
      />
      {basic && commandDock && (
        <PartyBar
          single
          roleLabel={roleLabel}
          actors={actors}
          state={state}
          name={name}
          onSheet={onSheet}
          selected={active}
          paused={paused}
        >
          {null}
        </PartyBar>
      )}
      <PartyBar
        single={basic && !commandDock}
        roleLabel={roleLabel}
        actors={actors}
        state={state}
        name={name}
        onSheet={onSheet}
        onSelect={onActor}
        selected={active}
        paused={paused}
      >
        <CommandMenu
          key={active + ":" + state.sequence}
          {...commands}
          state={state}
        />
      </PartyBar>
      <div className="combat-center">
        {state.setup.rules.calculationVersion === currentCalculationVersion &&
          currentModelOmissions(state.setup.rules).length > 0 && (
            <p className="notice" role="status">
              Ensayo parcial.{" "}
              {currentModelOmissions(state.setup.rules)
                .map((module) => module.label)
                .join(" · ")}
              . No se aplican efectos sin definir.
            </p>
          )}
        <TacticalBoard {...board} state={state} name={name} />
        {!basic && (
          <LatestResolution events={events} cursor={cursor} name={name} />
        )}
      </div>
      <EnemyPanel
        {...enemies}
        state={state}
        name={name}
        active={active}
        onSelect={onActor}
      />
    </div>
  );
}
