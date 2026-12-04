"use client";
import {
  getLegalActions,
  describeDefense,
  type TacticalState,
} from "../../../packages/engine/src/index.ts";
import { CombatDialog, type CombatAction } from "./combat-view";
export function FeintReaction({
  state,
  active,
  manual,
  onAction,
}: {
  state: TacticalState;
  active: string;
  manual: boolean;
  onAction: (action: CombatAction) => void;
}) {
  if (!manual || !state.feint || state.feint.defender !== active) return null;
  const fighter = state.actors.find((a) => a.fighter.id === active)!.fighter;
  const names = {
    none: "No defender",
    dodge: "Esquivar",
    parry: "Parar",
    block: "Bloquear",
  };
  return (
    <CombatDialog
      title="Has caído en un amago"
      initialFocusTitle
      canClose={false}
      onClose={() => {}}
    >
      <p>
        Elegí una defensa activa legal. Solo pagás su coste; no hay impacto ni
        daño.
      </p>
      <div className="command-options">
        {getLegalActions(state, active)
          .filter((a) => a.kind === "defend" && a.defense !== "none")
          .map(
            (action) =>
              action.kind === "defend" && (
                <button
                  type="button"
                  key={action.defense}
                  onClick={() => onAction(action)}
                >
                  {names[action.defense]} ·{" "}
                  {
                    describeDefense(fighter, action.defense, state.setup.rules)
                      .cost
                  }{" "}
                  Vigor
                </button>
              ),
          )}
      </div>
    </CombatDialog>
  );
}
