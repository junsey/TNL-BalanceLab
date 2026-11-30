"use client";
import { useState } from "react";
import {
  armorProfile,
  handLoadout,
  reserveWeapon,
  getLegalActions,
  attackSkill,
  combatSkill,
  bodyResistance,
  usesCurrentRules,
  totalBodyResistance,
  type TacticalState,
} from "../../../packages/engine/src/index.ts";
import { Conditions, PixelSprite, Resource } from "./combat-view";
type Actor = TacticalState["actors"][number];

export function PartyBar({
  actors,
  state,
  name,
  onSheet,
  paused,
  onSelect,
  selected,
  children,
  single = false,
  roleLabel,
}: {
  actors: readonly Actor[];
  state: TacticalState;
  name: (id: string) => string;
  onSheet: (id: string) => void;
  paused: boolean;
  onSelect?: (id: string) => void;
  selected?: string;
  children: React.ReactNode;
  single?: boolean;
  roleLabel?: string;
}) {
  const [toggle, setToggle] = useState<{ turn: string; open: boolean } | null>(
    null,
  );
  if (single && actors[0]) {
    const actor = actors[0],
      f = actor.fighter,
      hands = handLoadout(f);
    const itemName = (slot: typeof hands.right) =>
      slot === "weapon"
        ? f.weapon.model.label
        : slot === "reserve"
          ? reserveWeapon(f)?.model.label
          : slot === "shield"
            ? f.shield?.model.label
            : "Libre";
    return (
      <aside className="pt-player-panel pane" aria-label="Jugador">
        <div className="pt-player-stats">
          <div className="combat-identity">
            <PixelSprite player />
            <div>
              <h2>{name(f.id)}</h2>
              <p>{roleLabel ?? f.sheet?.role ?? "Personaje"}</p>
            </div>
          </div>
          <Resource
            label="Salud"
            value={f.health}
            max={f.healthMax}
            kind="hp"
          />
          {f.mentalHealth !== undefined && f.mentalHealthMax !== undefined && (
            <Resource
              label="Salud Mental"
              value={f.mentalHealth}
              max={f.mentalHealthMax}
              kind="mp"
            />
          )}
          <Resource label="Vigor" value={f.vigor} max={f.vigorMax} kind="vp" />
          <p>Resistencia {totalBodyResistance(f)}</p>
          <Conditions actor={actor} />
          <details>
            <summary>Equipo y Resistencia</summary>
            <p>Mano principal: {itemName(hands.right)}</p>
            <p>Mano secundaria: {itemName(hands.left)}</p>
            {f.armor && <p>Armadura: {f.armor.model.label}</p>}
            <p>
              Resistencia natural {bodyResistance(f).naturalResistance} +
              armadura {bodyResistance(f).armorBonus}
            </p>
            <p>
              Durabilidad del arma:{" "}
              {f.weapon.remaining === null ? "Pendiente" : f.weapon.remaining}
            </p>
            {f.energy && (
              <p>Energía: {f.energy.remaining ?? "Capacidad pendiente"}</p>
            )}
            {f.injections && (
              <p>
                Consumibles: {f.injections.medical} médicas ·{" "}
                {f.injections.stamina} estamina
              </p>
            )}
            <button onClick={() => onSheet(f.id)}>Ver ficha de combate</button>
          </details>
          <p className="pt-action-status">
            <span>
              {actor.major && !actor.ended
                ? "◆ Mayor disponible"
                : "◇ Mayor consumida"}
            </span>
            <span>
              {actor.minor && !actor.ended
                ? "◇ Menor disponible"
                : "· Menor consumida"}
            </span>
          </p>
        </div>
        {children}
      </aside>
    );
  }
  return (
    <aside className="party-bar" aria-label="Barra del grupo">
      {children}
      {Array.from({ length: 4 }, (_, index) => {
        const actor = actors[index];
        if (!actor)
          return (
            <div
              className="party-vacant"
              key={index}
              aria-label={"Espacio " + (index + 1) + " libre"}
            >
              Espacio libre
            </div>
          );
        const { fighter } = actor;
        const id = fighter.id;
        const active = !paused && getLegalActions(state, id).length > 0;
        const status =
          fighter.health <= 0
            ? "Incapacitado"
            : active
              ? "Tu turno"
              : actor.ended || (!actor.major && !actor.minor)
                ? "Turno utilizado"
                : "En espera";
        const turn = state.round + ":" + state.phase + ":" + id;
        const expanded = toggle?.turn === turn ? toggle.open : false;
        const armor = armorProfile(fighter);
        const hands = handLoadout(fighter);
        const handName = (slot: typeof hands.right) =>
          slot === "weapon"
            ? fighter.weapon.model.label
            : slot === "reserve"
              ? reserveWeapon(fighter)?.model.label
              : slot === "shield"
                ? fighter.shield?.model.label
                : "Libre";
        const durability = (
          item:
            | typeof fighter.weapon
            | typeof fighter.armor
            | typeof fighter.shield,
        ) =>
          item?.remaining != null && item.model.durability != null
            ? item.remaining + "/" + item.model.durability
            : "Pendiente";
        return (
          <article
            key={id}
            className={
              "party-slot " +
              (active ? "party-active " : "") +
              (expanded ? "party-expanded " : "") +
              (fighter.health <= 0 ? "party-down" : "")
            }
          >
            <div className="party-expand">
              <strong>{fighter.sheet?.role ?? "Combatiente"}</strong>
              <p>
                Mano derecha {handName(hands.right)} · Mano izquierda{" "}
                {handName(hands.left)} · Durabilidad{" "}
                {durability(fighter.weapon)}
              </p>
              {fighter.armor && (
                <p>
                  Armadura {fighter.armor.model.label} · Durabilidad{" "}
                  {durability(fighter.armor)}
                </p>
              )}
              {fighter.shield && (
                <p>
                  Escudo {fighter.shield.model.label} · Durabilidad{" "}
                  {durability(fighter.shield)}
                </p>
              )}
              {state.setup.rules.calculationVersion && (
                <p>
                  Resistencia natural{" "}
                  {bodyResistance(fighter).naturalResistance}
                  {" + "}
                  {bodyResistance(fighter).armorBonus} de armadura
                </p>
              )}
              {armor.reduction > 0 && (
                <p>Reducción directa {armor.reduction}</p>
              )}
              {fighter.energy && (
                <p>
                  Energía{" "}
                  {fighter.energy.remaining ??
                    (usesCurrentRules(fighter) ? "Pendiente" : "∞")}
                  {fighter.energy.capacity !== null &&
                    "/" + fighter.energy.capacity}
                </p>
              )}
              <p>
                Ataque{" "}
                {state.setup.rules.calculationVersion
                  ? attackSkill(fighter).capacity
                  : fighter.mastery}
                % · Esquivar{" "}
                {combatSkill(
                  fighter,
                  "dodge",
                  !!state.setup.rules.calculationVersion,
                )}
                % · Alerta{" "}
                {combatSkill(
                  fighter,
                  "alert",
                  !!state.setup.rules.calculationVersion,
                )}
                % · Aguante{" "}
                {combatSkill(
                  fighter,
                  "endurance",
                  !!state.setup.rules.calculationVersion,
                )}
                %
              </p>
              <button type="button" onClick={() => onSheet(id)}>
                Equipo y hoja
              </button>
            </div>
            <button
              type="button"
              className="party-toggle"
              aria-expanded={expanded}
              aria-current={selected === id ? "true" : undefined}
              onClick={() => {
                if (active) onSelect?.(id);
                setToggle({ turn, open: !expanded });
              }}
            >
              <PixelSprite player />
              <span>
                <strong>{name(id)}</strong>
                <small>{status}</small>
              </span>
              <span className="party-actions">
                <span
                  aria-label={
                    actor.major && !actor.ended
                      ? "Mayor disponible"
                      : "Mayor consumida"
                  }
                  data-used={!actor.major || actor.ended}
                >
                  Mayor
                </span>
                <span
                  aria-label={
                    actor.minor && !actor.ended
                      ? "Menor disponible"
                      : "Menor consumida"
                  }
                  data-used={!actor.minor || actor.ended}
                >
                  Menor
                </span>
              </span>
            </button>
            <div className="party-bars">
              <Resource
                label="Salud"
                value={fighter.health}
                max={fighter.healthMax}
                kind="hp"
              />
              <Resource
                label="Vigor"
                value={fighter.vigor}
                max={fighter.vigorMax}
                kind="vp"
              />
            </div>
            <Conditions actor={actor} />
          </article>
        );
      })}
    </aside>
  );
}
