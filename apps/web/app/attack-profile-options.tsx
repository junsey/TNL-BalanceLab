"use client";
import {
  attackSkill,
  equippedAttacks,
  usesDaggerPair,
  type TacticalState,
  type AttackProfileId,
} from "../../../packages/engine/src/index.ts";
import type { CombatAction } from "./combat-view";
export function AttackProfileOptions({
  state,
  actor,
  weaponId,
  cost,
  selected,
  legal,
  onSelect,
  kind = "attack",
}: {
  state: TacticalState;
  actor: string;
  weaponId?: string;
  cost?: "minor";
  selected?: AttackProfileId;
  legal: CombatAction[];
  onSelect: (profile: AttackProfileId) => void;
  kind?: "attack" | "prepareReactive";
}) {
  const current = state.actors.find((a) => a.fighter.id === actor)!;
  const model = equippedAttacks(current.fighter).find(
    (w) => w.weaponId === weaponId,
  )?.item.model;
  if (!model?.attackProfiles)
    return <p>Este modelo no tiene perfiles aprobados.</p>;
  const pair = kind === "attack" && usesDaggerPair(current.fighter);
  return (
    <section className="attack-profile-options" aria-label="Perfil de ataque">
      <p>
        {model.label} · Capacidad {attackSkill(current.fighter, model).capacity}
        %
      </p>
      {current.fighter.energy && (
        <p>
          Modo{" "}
          {current.fighter.energy.mode === "powered" ? "encendido" : "apagado"}{" "}
          · Energía {current.fighter.energy.remaining} /{" "}
          {current.fighter.energy.capacity}
        </p>
      )}
      {model.attackProfiles.profiles.map((profile) => {
        const available = legal.some(
          (a) =>
            a.kind === kind &&
            a.weaponId === weaponId &&
            (a.kind !== "attack" || a.actionCost === cost) &&
            a.profile === profile.id,
        );
        const reason = available
          ? null
          : current.fighter.weapon.remaining === 0
            ? "Arma inutilizada"
            : !(cost === "minor" ? current.minor : current.major)
              ? "Acción utilizada"
              : current.fighter.vigor < profile.vigorCost
                ? "Vigor insuficiente"
                : profile.energyCost > 0 &&
                    (current.fighter.energy?.remaining ?? 0) <
                      profile.energyCost
                  ? "Energía insuficiente"
                  : "Sin objetivo visible y válido Cerca, o manos incompatibles";
        return (
          <div className="attack-profile-card" key={profile.id}>
            <button
              type="button"
              disabled={!available}
              aria-pressed={selected === profile.id}
              onClick={() => onSelect(profile.id)}
            >
              <strong>
                {cost === "minor" ? "◇" : "◆"} {profile.label}
              </strong>
              <span>
                {profile.vigorCost} Vigor
                {profile.energyCost > 0
                  ? ` · ${profile.energyCost} Energía`
                  : ""}
              </span>
              {kind === "prepareReactive" && (
                <span>Vigor al dispararse; no se paga al preparar</span>
              )}
              <span>
                Daño {profile.damage.toUpperCase()} | +
                {profile.halfExtra.toUpperCase()} | +
                {profile.quarterExtra.toUpperCase()}
              </span>
              {pair && (
                <span>Dos golpes independientes · coste total por pareja</span>
              )}
              {profile.id === "contained" && (
                <span>Sin efectos ni lesiones críticas</span>
              )}
            </button>
            {reason && <small>{reason}</small>}
          </div>
        );
      })}
      {selected && kind === "attack" && (
        <p role="status">
          Perfil elegido:{" "}
          {model.attackProfiles.profiles.find((p) => p.id === selected)?.label}.
          Seleccioná un enemigo en el mapa o en el panel lateral.
        </p>
      )}
    </section>
  );
}
