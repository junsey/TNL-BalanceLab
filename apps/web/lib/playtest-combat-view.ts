import { z } from "zod";
import {
  restoreTacticalEncounter,
  replayTacticalEvent,
  type resolveAction,
} from "../../../packages/engine/src/tactical.ts";
import { stateHash } from "../../../packages/engine/src/state.ts";
import { coliseumMetrics } from "../../../packages/engine/src/coliseum.ts";
import type { PlaytestProfile } from "../../../packages/engine/src/playtest-profile.ts";

export type SavedPlaytestEncounter = PlaytestProfile["encounters"][number];
export function decodePlaytestCombat(encounter: SavedPlaytestEncounter) {
  const snapshot = z
    .object({ tactical: z.unknown() })
    .parse(encounter.initialSnapshot);
  const initial = restoreTacticalEncounter(snapshot.tactical);
  const prefixes = [initial];
  for (const event of encounter.events)
    prefixes.push(replayTacticalEvent(prefixes.at(-1)!, event));
  const live = restoreTacticalEncounter(encounter.state);
  if (stateHash(prefixes.at(-1)!) !== stateHash(live))
    throw new Error(
      "El registro del encuentro no coincide con su estado guardado.",
    );
  const events = encounter.events as ReturnType<
    typeof resolveAction
  >["event"][];
  const final =
    encounter.finalSnapshot === null
      ? null
      : restoreTacticalEncounter(encounter.finalSnapshot);
  if (final && stateHash(final) !== stateHash(live))
    throw new Error(
      "El resultado final no coincide con el encuentro guardado.",
    );
  return {
    initial,
    live,
    prefixes,
    events,
    final,
    metrics: final ? coliseumMetrics(initial, final, events) : null,
  };
}

export const playtestOutcomeNames: Record<string, string> = {
  won_encounter: "Victoria",
  escaped_encounter: "Huida",
  incapacitated: "Derrota · Incapacitado",
  dead: "Derrota · Muerte",
  lost_control: "Derrota · Pérdida de control",
  censored_round_limit: "Límite de rondas alcanzado",
  failed_engine: "Encuentro detenido · Regla pendiente",
  abandoned: "Abandono",
};
