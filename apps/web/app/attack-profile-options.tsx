"use client";
import {
  attackSkill,
  equippedAttacks,
  usesDaggerPair,
  type TacticalState,
  type AttackProfileId,
  type Fighter,
} from "../../../packages/engine/src/index.ts";
import type { CombatAction } from "./combat-view";
import { WeaponSprite } from "./playtest/weapon-sprite";
export function AttackProfileOptions({
  state,
  actor,
  weaponId,
  cost,
  selected,
  legal,
  onSelect,
  kind = "attack",
  compact = false,
  modelOverride,
  inactiveReason,
}: {
  state: TacticalState;
  actor: string;
  weaponId?: string;
  cost?: "minor";
  selected?: AttackProfileId;
  legal: CombatAction[];
  onSelect: (profile: AttackProfileId) => void;
  kind?: "attack" | "prepareReactive";
  compact?: boolean;
  modelOverride?: Fighter["weapon"]["model"];
  inactiveReason?: string;
}) {
  const current = state.actors.find((a) => a.fighter.id === actor)!;
  const model =
    modelOverride ??
    equippedAttacks(current.fighter).find((w) => w.weaponId === weaponId)?.item
      .model;
  if (!model?.attackProfiles)
    return <p>Este modelo no tiene perfiles aprobados.</p>;
  const pair = kind === "attack" && usesDaggerPair(current.fighter);
  return (
    <section
      className={
        "attack-profile-options" + (compact ? " flat-attack-options" : "")
      }
      aria-label={
        compact
          ? "Ataques con " +
            model.label +
            (cost === "minor" ? " · Menor" : " · Mayor") +
            (weaponId ? " · Arma secundaria" : " · Arma principal")
          : "Perfil de ataque"
      }
    >
      {!compact && (
        <p>
          {model.label} · Capacidad{" "}
          {attackSkill(current.fighter, model).capacity}%
        </p>
      )}
      {!compact && current.fighter.energy && (
        <p>
          Modo{" "}
          {current.fighter.energy.mode === "powered" ? "encendido" : "apagado"}{" "}
          · Energía {current.fighter.energy.remaining} /{" "}
          {current.fighter.energy.capacity}
        </p>
      )}
      {model.attackProfiles.profiles.map((profile) => {
        const available =
          !inactiveReason &&
          legal.some(
            (a) =>
              a.kind === kind &&
              a.weaponId === weaponId &&
              (a.kind !== "attack" || a.actionCost === cost) &&
              a.profile === profile.id,
          );
        const reason = available
          ? null
          : (inactiveReason ??
            (current.fighter.weapon.remaining === 0
              ? "Arma inutilizada"
              : !(cost === "minor" ? current.minor : current.major)
                ? "Acción utilizada"
                : current.fighter.vigor < profile.vigorCost
                  ? "Vigor insuficiente"
                  : profile.energyCost > 0 &&
                      (current.fighter.energy?.remaining ?? 0) <
                        profile.energyCost
                    ? "Energía insuficiente"
                    : "Sin objetivo visible y válido Cerca, o manos incompatibles"));
        const title =
          profile.id === "contained"
            ? "Ataque contenido · " +
              (pair ? "Dos dagas" : model.label.replace(" apagado", ""))
            : "Atacar con " + (pair ? "dos dagas" : model.label);
        const damage = `${profile.damage.toUpperCase()} | +${profile.halfExtra.toUpperCase()} | +${profile.quarterExtra.toUpperCase()}`;
        if (compact)
          return (
            <div className="attack-profile-card" key={profile.id}>
              <button
                type="button"
                className="attack-option-button"
                disabled={!available}
                aria-pressed={selected === profile.id}
                onClick={() => onSelect(profile.id)}
              >
                <span className="attack-option-heading">
                  <WeaponSprite
                    catalogId={model.id}
                    powered={model.attackProfiles?.mode === "powered"}
                    size={32}
                  />
                  <strong>
                    {cost === "minor" ? "◇" : "◆"} {title}
                  </strong>
                  <span className="attack-option-cost">
                    {profile.vigorCost} Vigor
                    {profile.energyCost > 0 && (
                      <small>+ {profile.energyCost} Energía</small>
                    )}
                  </span>
                </span>
                <span className="attack-option-info">
                  <span>
                    <span className="attack-option-label">Habilidad</span>
                    <strong>
                      {attackSkill(current.fighter, model).capacity}%
                    </strong>
                  </span>
                  <span>
                    <span className="attack-option-label">Daño</span>
                    <strong>{damage}</strong>
                  </span>
                </span>
                {pair && (
                  <span className="attack-option-note">
                    Dos golpes independientes · coste total por pareja
                  </span>
                )}
                {profile.id === "contained" && (
                  <span className="attack-option-note">
                    Sin efectos ni lesiones críticas
                  </span>
                )}
              </button>
              {reason && (
                <small className="attack-option-reason">{reason}</small>
              )}
            </div>
          );
        return (
          <div className="attack-profile-card" key={profile.id}>
            <button
              type="button"
              disabled={!available}
              aria-pressed={selected === profile.id}
              onClick={() => onSelect(profile.id)}
            >
              <strong>
                {cost === "minor" ? "◇" : "◆"}{" "}
                {compact
                  ? profile.id === "contained"
                    ? "Ataque contenido · " +
                      (pair ? "Dos dagas" : model.label.replace(" apagado", ""))
                    : "Atacar con " + (pair ? "dos dagas" : model.label)
                  : profile.label}
              </strong>
              <span>
                {compact && (
                  <>
                    Habilidad {attackSkill(current.fighter, model).capacity}%
                    ·{" "}
                  </>
                )}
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
      {!compact && selected && kind === "attack" && (
        <p role="status">
          Perfil elegido:{" "}
          {model.attackProfiles.profiles.find((p) => p.id === selected)?.label}.
          Seleccioná un enemigo en el mapa o en el panel lateral.
        </p>
      )}
    </section>
  );
}
