import { restoreTacticalEncounter } from "../../src/tactical.ts";

/** Synthetic outcomes for isolated reward/unlock tests must close every reaction. */
export function terminalFixtureState(snapshot: unknown, outcome: string) {
  const state = restoreTacticalEncounter(snapshot);
  return {
    ...state,
    outcome,
    pending: null,
    feint: null,
    counter: null,
    pairedAttack: null,
    opportunities: state.opportunities && {
      ...state.opportunities,
      continuation: null,
    },
  };
}
