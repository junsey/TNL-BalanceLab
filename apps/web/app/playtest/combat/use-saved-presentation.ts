"use client";
import { useEffect, useRef, useState } from "react";
import { useCombatPresentation } from "../../use-combat-presentation";
import type { decodePlaytestCombat } from "../../../lib/playtest-combat-view";
import { selectEncounterFrame } from "../../../lib/encounter-frames";

export function useSavedPresentation(
  combat: ReturnType<typeof decodePlaytestCombat>,
  blocked: boolean,
  sheetOpen: boolean,
) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [autoContinue, setAutoContinue] = useState(false);
  const observed = useRef<number | null>(null);
  const batchPending =
    observed.current !== null && combat.events.length > observed.current;
  const lastExchange =
    combat.events.findLastIndex(
      (event) =>
        !!selectEncounterFrame(event.details, 0, {
          instant: false,
          pending: false,
          manual: false,
        }).frame,
    ) + 1;
  const displayed =
    cursor === null
      ? combat.live
      : combat.prefixes[Math.min(cursor, combat.events.length)]!;
  const p = useCombatPresentation({
    initial: combat.initial,
    state: displayed,
    events: combat.events,
    cursor,
    manual: cursor === null,
    enabled: initialized && !blocked && !sheetOpen && !batchPending,
    batchPending,
    animations: true,
    speed,
    // A server response can contain several recorded steps. Play that queue
    // through to its last exchange; the final result still waits for acceptance.
    autoContinue:
      autoContinue ||
      (cursor !== null && (cursor < lastExchange || !!combat.live.pending)),
    playbackPaused: paused,
    initiativeOpen: false,
    onReplayAdvance: setCursor,
  });
  useEffect(() => {
    if (observed.current === null) {
      observed.current = combat.events.length;
      const event = combat.events.at(-1);
      if (event && !combat.live.pending) {
        let index = 0;
        while (
          selectEncounterFrame(event.details, index, {
            instant: false,
            pending: false,
            manual: false,
          }).frame
        )
          index++;
        p.setVisual({ event, index, ready: true });
      }
      setInitialized(true);
    } else if (combat.events.length > observed.current) {
      setCursor(observed.current + 1);
      observed.current = combat.events.length;
      p.setVisual(null);
    } else {
      // A refetch recreates event objects without creating a new action.
      // Keep the consumed frame position instead of replaying that action.
      p.setVisual((previous) =>
        previous
          ? {
              ...previous,
              event:
                combat.events.find(
                  (event) => event.sequence === previous.event.sequence,
                ) ?? previous.event,
            }
          : previous,
      );
    }
  }, [combat.events, combat.live.pending, p.setVisual]);
  useEffect(() => {
    if (cursor === null || !initialized || blocked || paused) return;
    if (cursor === combat.events.length && combat.live.pending) {
      setCursor(null);
      p.setVisual(null);
    } else if (!p.frame)
      setCursor(cursor < combat.events.length ? cursor + 1 : null);
  }, [
    cursor,
    initialized,
    blocked,
    paused,
    combat.events.length,
    combat.live.pending,
    p.frame,
    p.setVisual,
  ]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setSpeed(0);
  }, []);
  return {
    p,
    cursor,
    setCursor,
    displayed,
    initialized,
    speed,
    setSpeed,
    paused,
    setPaused,
    autoContinue,
    setAutoContinue,
  };
}
