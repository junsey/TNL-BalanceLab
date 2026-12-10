"use client";
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import type { TacticalState } from "../../../packages/engine/src/index.ts";
import { CombatDialog, InitiativeSequence } from "./combat-view";
import { EncounterWindow, type ExchangeEntry } from "./encounter-window";
import type { useCombatPresentation } from "./use-combat-presentation";

export function CombatInitiative({
  open,
  initial,
  name,
  replay,
  onClose,
  autoContinue = false,
  speed = 1,
}: {
  open: boolean;
  initial: TacticalState;
  name: (id: string) => string;
  replay: boolean;
  onClose: () => void;
  autoContinue?: boolean;
  speed?: number;
}) {
  useEffect(() => {
    if (!open || !autoContinue) return;
    const timer = window.setTimeout(
      onClose,
      Math.max(500, 1800 / (speed || 1)),
    );
    return () => window.clearTimeout(timer);
  }, [open, autoContinue, speed, onClose]);
  return open ? (
    <CombatDialog
      title="Iniciativa del encuentro"
      className="initiative-dialog"
      onClose={onClose}
    >
      <InitiativeSequence
        state={initial}
        name={name}
        replay={replay}
        onContinue={onClose}
      />
    </CombatDialog>
  ) : null;
}

type Controls = Pick<
  ComponentProps<typeof EncounterWindow>,
  | "state"
  | "name"
  | "onAction"
  | "paused"
  | "playbackPaused"
  | "onPause"
  | "autoContinue"
  | "onAutoContinue"
  | "onResume"
  | "speed"
  | "onSpeed"
>;
export function CombatExchange({
  presentation: p,
  animations,
  onAdvance,
  ...controls
}: Controls & {
  presentation: ReturnType<typeof useCombatPresentation>;
  animations: boolean;
  onAdvance: () => void;
}) {
  const { frame, latestEvent, frameIndex, previousAttack } = p;
  const [entries, setEntries] = useState<ExchangeEntry[]>([]);
  const declaration =
    frame?.maneuver === "sweep" || previousAttack?.maneuver === "sweep"
      ? "Barrido"
      : latestEvent?.details.some(
            (d) => d.kind === "OPPORTUNITY_DECISION" && d.accepted,
          )
        ? latestEvent!.details.some(
            (d) =>
              d.kind === "OPPORTUNITY_DECISION" &&
              d.reason === "reach-advantage",
          )
          ? "Ventaja de alcance"
          : "Ataque de oportunidad"
        : latestEvent?.details.some(
              (d) => d.kind === "PREPARATION_TRIGGERED" && d.executed,
            )
          ? "Ataque preparado"
          : undefined;
  const current = useMemo<ExchangeEntry | null>(() => {
    if (!frame || !latestEvent) return null;
    const source =
      frame.kind === "DEFENSE" && p.attackEvent && previousAttack
        ? p.attackEvent
        : latestEvent;
    const attack = source === p.attackEvent ? previousAttack : frame;
    return {
      key: source.sequence + ":" + source.details.indexOf(attack!),
      progress: latestEvent.sequence * 10000 + frameIndex,
      sequence: latestEvent.sequence,
      state: controls.state,
      detail: frame,
      attack: previousAttack,
      effects: latestEvent.details.filter((d) =>
        [
          "CONDITION_TICK",
          "AGONY",
          "DODGE_MOVE",
          "PREPARATION_TRIGGERED",
          "PREPARED_RECOVERY",
        ].includes(d.kind),
      ),
      before: p.beforeFrame,
      declaration,
    };
  }, [
    frame,
    latestEvent,
    frameIndex,
    p.attackEvent,
    previousAttack,
    controls.state,
    p.beforeFrame,
    declaration,
  ]);
  const last = entries.at(-1);
  const bridging =
    !current &&
    !!last &&
    (!!controls.state.pending || p.hasNextFrame || p.batchPending);
  useEffect(() => {
    if (current)
      setEntries((previous) => {
        const list =
          current.progress < (previous.at(-1)?.progress ?? -1) ? [] : previous;
        const index = list.findIndex((entry) => entry.key === current.key);
        if (index < 0) return [...list, current];
        if (list[index] === current) return list;
        return list.map((entry, i) => (i === index ? current : entry));
      });
    else if (!bridging)
      setEntries((previous) => (previous.length ? [] : previous));
  }, [current, bridging]);
  const visible = current ?? (bridging ? last : undefined);
  if (!visible) return null;
  const history = entries.filter(
    (entry) => entry.key !== visible.key && entry.progress <= visible.progress,
  );
  return (
    <EncounterWindow
      {...controls}
      state={visible.state}
      detail={visible.detail}
      attack={visible.attack}
      effects={visible.effects}
      before={visible.before}
      sceneBefore={entries[0]?.before ?? visible.before}
      history={history}
      ready={bridging || p.ready}
      canContinue={!bridging && p.ready && !p.waiting && !p.hasNextFrame}
      waiting={!bridging && p.waiting}
      manual={!bridging && p.pendingManual}
      delay={p.delay}
      reduced={!animations || controls.speed === 0}
      declaration={visible.declaration}
      onSkip={() => {
        setEntries([]);
        onAdvance();
      }}
    />
  );
}
