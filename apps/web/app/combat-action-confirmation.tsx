"use client";
import {
  getLegalActions,
  equippedAttacks,
  reserveWeapon,
  attackSkill,
  canonicalJson,
  type TacticalState,
} from "../../../packages/engine/src/index.ts";
import { CombatDialog, type CombatAction } from "./combat-view";
export function CombatActionConfirmation({
  state,
  action,
  name,
  blocked = false,
  onConfirm,
  onClose,
}: {
  state: TacticalState;
  action: CombatAction;
  name: (id: string) => string;
  blocked?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const valid = getLegalActions(state, action.actor).some(
    (a) => canonicalJson(a) === canonicalJson(action),
  );
  const actor = state.actors.find((a) => a.fighter.id === action.actor)!;
  const entry =
    action.kind === "attack"
      ? equippedAttacks(actor.fighter).find(
          (w) => w.weaponId === action.weaponId,
        )
      : action.kind === "throwWeapon"
        ? {
            item:
              action.slot === "weapon"
                ? actor.fighter.weapon
                : reserveWeapon(actor.fighter)!,
          }
        : undefined;
  const profile =
    action.kind === "attack" || action.kind === "throwWeapon"
      ? entry?.item.model.attackProfiles?.profiles.find(
          (p) =>
            p.id === (action.kind === "attack" ? action.profile : "precise"),
        )
      : undefined;
  return (
    <CombatDialog
      title={action.kind === "feint" ? "Confirmar Amago" : "Confirmar ataque"}
      initialFocusTitle
      onClose={onClose}
      canClose={!blocked}
    >
      {"target" in action && (
        <p>
          {name(action.actor)} → {name(action.target)}
        </p>
      )}
      {entry && profile && (
        <>
          <p>
            {entry.item.model.label} · {profile.label} · Capacidad{" "}
            {
              attackSkill(
                actor.fighter,
                entry.item.model,
                action.kind === "throwWeapon",
              ).capacity
            }
            %
          </p>
          <p>
            {profile.damage.toUpperCase()} | +{profile.halfExtra.toUpperCase()}{" "}
            | +{profile.quarterExtra.toUpperCase()}
          </p>
          {action.kind === "throwWeapon" && (
            <p>Arrojar añade1D6 y deja el arma en la zona del blanco.</p>
          )}
          <p>
            {profile.vigorCost} Vigor · {profile.energyCost} Energía
          </p>
          {profile.id === "contained" && (
            <p>Sin efectos ni lesiones críticas</p>
          )}
        </>
      )}
      {action.kind === "feint" && (
        <p>
          Engaño contra Intuición · recuperás hasta 2 Vigor, gane o pierda. No
          causa daño.
        </p>
      )}
      {!valid && (
        <p role="alert">La acción ya no está disponible. Volvé a elegir.</p>
      )}
      <button
        type="button"
        className="combat-confirm-primary"
        disabled={blocked || !valid}
        onClick={onConfirm}
      >
        {action.kind === "feint" ? "Confirmar Amago" : "Confirmar ataque"}
      </button>
    </CombatDialog>
  );
}
