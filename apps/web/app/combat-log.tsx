"use client";
import { useMemo, useState } from "react";
import {
  capacityThresholds as thresholds,
  type TacticalState,
  type TacticalDetail,
  type resolveAction,
} from "../../../packages/engine/src/index.ts";
import {
  Initiative,
  actionCostLabels,
  weaponControlLabels,
  type CombatAction,
} from "./combat-view";

type Event = ReturnType<typeof resolveAction>["event"] & { reason?: string };
type Actor = TacticalState["actors"][number];
type Name = (id: string) => string;
const grades: Record<string, string> = {
  critical: "01 · Crítico",
  quarter: "Éxito a un cuarto",
  half: "Éxito a mitad",
  normal: "Éxito normal",
  miss: "Fallo",
  fumble: "100 · Pifia",
};
const defenses: Record<string, string> = {
  none: "Sin defensa",
  dodge: "Esquivar",
  parry: "Parar",
  block: "Bloquear",
};
const reasons: Record<string, string> = {
  "defense-priority": "Prioridad de defensa",
  "opportunity-policy": "Política de oportunidades",
  "approach-visible-target": "Acercarse al objetivo visible",
  nearest: "Objetivo más cercano",
  lowestHealth: "Objetivo con menos Salud",
  breathe: "Recuperar Vigor",
  recover: "Tomar aliento",
  end: "Terminar turno",
  flee: "Huir",
  stabilize: "Estabilizar",
  powerOn: "Encender el arma",
  extend: "Extender el mango",
};
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function print(value: unknown) {
  return typeof value === "number" || typeof value === "string"
    ? String(value)
    : "—";
}
function dice(value: unknown) {
  if (!Array.isArray(value)) return "";
  return value
    .map((row) => {
      const die = record(row);
      if (!die) return "";
      const faces = Array.isArray(die.faces)
        ? die.faces.map(print).join(", ")
        : "—";
      return print(die.expression) + " [" + faces + "] = " + print(die.total);
    })
    .filter(Boolean)
    .join(" · ");
}
export function Detail({
  detail,
  name,
}: {
  detail: TacticalDetail;
  name: Name;
}) {
  switch (detail.kind) {
    case "ACTIVE_RECOVERY":
      return (
        <p>
          {name(print(detail.actor))} ·{" "}
          {(
            {
              guard: "Adoptar Guardia",
              aim: "Apuntar",
              feint: "Amagar",
            } as Record<string, string>
          )[print(detail.method)] ?? print(detail.method)}{" "}
          · recuperó {print(detail.amount)} Vigor (reserva {print(detail.vigor)}
          ).
        </p>
      );
    case "GUARD_ADOPTED":
      return (
        <p>
          {name(print(detail.actor))}: Guardia hasta el inicio del siguiente
          turno propio.
        </p>
      );
    case "AIM_PREPARED":
      return (
        <p>
          {name(print(detail.actor))}: Apuntar disponible en el siguiente turno
          propio.
        </p>
      );
    case "GUARD_EXPIRED":
    case "AIM_EXPIRED":
    case "AIM_CONSUMED":
      return (
        <p>
          {name(print(detail.actor))} ·{" "}
          {detail.kind === "GUARD_EXPIRED"
            ? "Guardia finalizada"
            : detail.kind === "AIM_EXPIRED"
              ? "Apuntar caducó sin uso"
              : "Apuntar utilizado"}
          .
        </p>
      );
    case "FEINT":
      return (
        <div>
          <p>
            {name(print(detail.actor))} amaga a {name(print(detail.target))}.{" "}
            {detail.winner
              ? "Vence " + name(print(detail.winner))
              : "Ninguno vence"}
            .
          </p>
          {Array.isArray(detail.rolls) &&
            detail.rolls.map((value, i) => {
              const r = record(value);
              return (
                r && (
                  <p key={i}>
                    {name(print(r.actor))} · Capacidad {print(r.capacity)} ·
                    d100 {print(r.roll)} · {r.success ? "Éxito" : "Fallo"}
                  </p>
                )
              );
            })}
        </div>
      );
    case "FEINT_REACTION":
      return (
        <p>
          {name(print(detail.actor))} cayó en un amago: eligió{" "}
          {defenses[print(detail.defense)] ?? print(detail.defense)} y pagó{" "}
          {print(detail.cost)} Vigor. Sin impacto ni daño.
        </p>
      );
    case "AI_DECISION":
      return (
        <div className="ai-decision-detail">
          <p>
            <strong>
              IA · {typeof detail.actor === "string" ? name(detail.actor) : ""}
            </strong>
            {" · "}
            {detail.source === "directive"
              ? "Directiva " +
                print(detail.directiveId) +
                " · " +
                (detail.mode === "mandatory" ? "Obligatoria" : "Preferencia") +
                " · Prioridad " +
                print(detail.priority)
              : "Comportamiento base"}
            {" · "}
            {print(detail.reason)}
            {Array.isArray(detail.draws) && detail.draws.length > 0
              ? " · " + detail.draws.length + " desempate(s) por sorteo"
              : ""}
          </p>
          <details>
            <summary>Ver sorteo y candidatos</summary>
            <pre>
              {JSON.stringify(
                {
                  candidates: detail.candidates,
                  draws: detail.draws,
                  selectedAction: detail.selectedAction,
                },
                null,
                2,
              )}
            </pre>
          </details>
        </div>
      );
    case "IMPACT":
    case "ATTACK_FAILED": {
      const resistance = typeof detail.resistance === "number";
      const limit =
        !resistance && typeof detail.target === "number"
          ? thresholds(detail.target)
          : null;
      return (
        <p>
          <strong>
            {typeof detail.actor === "string" ? name(detail.actor) + " → " : ""}
            {typeof detail.targetActor === "string"
              ? name(detail.targetActor) + " · "
              : ""}
            d100 {print(detail.roll)} ·{" "}
            {grades[print(detail.grade)] ?? print(detail.grade)}
          </strong>
          {record(detail.profile) && (
            <span>Perfil {print(record(detail.profile)!.label)} · </span>
          )}
          {record(detail.aim) && (
            <span>
              d20 Apuntar {print(record(detail.aim)!.roll)} · Capacidad{" "}
              {print(record(detail.aim)!.baseCapacity)} +{" "}
              {print(record(detail.aim)!.roll)} ={" "}
              {print(record(detail.aim)!.totalCapacity)}.{" "}
            </span>
          )}
          {resistance ? (
            <span>
              {print(detail.weapon)} ({print(detail.target)}) ·{" "}
              {print(detail.cost)} Vigor. Atributo{" "}
              {print(detail.associatedAttribute)} + Dominio{" "}
              {print(detail.mastery)}. Tirada {print(detail.roll)} + Resistencia{" "}
              {print(detail.resistance)} = {print(detail.modifiedRoll)} contra{" "}
              {print(detail.target)}.
              {typeof detail.naturalResistance === "number" && (
                <>
                  {" "}
                  Resistencia natural {print(detail.naturalResistance)} +
                  armadura {print(detail.armorResistance)}.
                </>
              )}
              {typeof detail.target === "number" && (
                <>
                  {" "}
                  Umbrales normal {detail.target} · mitad{" "}
                  {Math.floor(detail.target / 2)} · cuarto{" "}
                  {Math.floor(detail.target / 4)}.
                </>
              )}
            </span>
          ) : (
            <span>
              {print(detail.weapon) !== "—" ? print(detail.weapon) + " · " : ""}
              {print(detail.cost)} Vigor ·{" "}
              {typeof detail.mastery === "number"
                ? "Dominio " +
                  detail.mastery +
                  " + Vulnerabilidad " +
                  print(detail.vulnerability) +
                  " → "
                : ""}
              Umbral {print(detail.target)} · Impacto{" "}
              {print(
                detail.probability ??
                  (typeof detail.target === "number"
                    ? Math.max(1, Math.min(99, detail.target))
                    : null),
              )}
              %
            </span>
          )}
          {limit && (
            <span>
              Umbrales normal {limit.normal} · mitad {limit.half} · cuarto{" "}
              {limit.quarter}
            </span>
          )}
        </p>
      );
    }
    case "DEFENSE": {
      const damage = record(detail.damage);
      const bleeding = record(detail.bleeding);
      const shield = record(detail.shieldCheck);
      const limit =
        typeof detail.target === "number" ? thresholds(detail.target) : null;
      return (
        <p>
          {record(detail.guard) && (
            <span>
              Guardia d20 {print(record(detail.guard)!.roll)} ·{" "}
              {record(detail.guard)!.appliedTo === "shieldResistance"
                ? "Resistencia temporal de escudo"
                : "Capacidad"}{" "}
              {print(record(detail.guard)!.base)} +{" "}
              {print(record(detail.guard)!.roll)} ={" "}
              {print(record(detail.guard)!.total)}.{" "}
            </span>
          )}
          <strong>
            {typeof detail.actor === "string" && name(detail.actor) + " · "}
            {defenses[print(detail.defense)] ?? print(detail.defense)} ·{" "}
            {print(detail.cost)} Vigor
          </strong>
          {typeof detail.roll === "number" && (
            <span>
              d100 {detail.roll} / {print(detail.target)} ·{" "}
              {grades[print(detail.grade)] ?? print(detail.grade)}
            </span>
          )}
          {shield ? (
            <span>
              Tirada original {print(shield.natural)} + Resistencia{" "}
              {print(shield.resistance)}
              {" = "}
              {print(shield.modified)} contra {print(shield.capacity)}.
              {detail.success
                ? " Impacto anulado."
                : " El impacto se mantiene."}
            </span>
          ) : (
            detail.defense === "block" && <span>Bloqueo automático</span>
          )}
          {limit && (
            <span>
              Umbrales normal {limit.normal} · mitad {limit.half} · cuarto{" "}
              {limit.quarter}
            </span>
          )}
          {damage ? (
            <>
              <span>
                Dados {dice(damage.dice)} · Total{" "}
                {typeof damage.intercepted === "number" &&
                typeof damage.residual === "number"
                  ? damage.intercepted + damage.residual
                  : "—"}
              </span>
              <span>
                Intercepción {print(damage.intercepted)} · Reducción directa{" "}
                {print(damage.reduction)} ·{" "}
                <strong>Daño a Salud {print(damage.effective)}</strong>
              </span>
            </>
          ) : detail.defense === "dodge" && detail.success === true ? (
            <span>Esquiva exitosa. Impacto anulado antes de tirar daño.</span>
          ) : null}
          {Array.isArray(detail.gradeEffects) &&
            detail.gradeEffects.map((e, i) => {
              const effect = record(e);
              return effect ? (
                <span key={"grade-" + i}>
                  Efecto de grado:{" "}
                  {effect.kind === "knocked_down"
                    ? "Derribado"
                    : effect.kind === "stunned"
                      ? "Aturdido"
                      : "Ignora reducción directa de armadura"}
                  .
                </span>
              ) : null;
            })}
          {bleeding?.triggered === true && (
            <span>
              Hemorragia
              {bleeding.multiplier === 2
                ? " repetida · daño del golpe ×2 antes de armadura"
                : " aplicada"}
              .
            </span>
          )}
          {Array.isArray(detail.consequences) &&
            detail.consequences.map((entry, index) => {
              const consequence = record(entry);
              return consequence ? (
                <span key={index}>
                  Consecuencia {print(consequence.key)} ·{" "}
                  {print(consequence.row)} · Tirada {print(consequence.roll)}
                </span>
              ) : null;
            })}
        </p>
      );
    }
    case "SNEAK":
      return (
        <p>
          {name(print(detail.actor))} intentó escabullirse. Tirada{" "}
          {print(detail.roll)} contra Esquivar {print(detail.target)}.{" "}
          {grades[print(detail.grade)]}. Coste {print(detail.cost)} Vigor.
        </p>
      );
    case "STAND_UP":
      return (
        <p>{name(print(detail.actor))} se levantó · Acción Menor · 0 Vigor.</p>
      );
    case "STUN_CONSUMED":
      return (
        <p>
          {name(print(detail.actor))} perdió su próxima Acción Menor por
          Aturdido. El estado terminó.
        </p>
      );
    case "KICK":
      return (
        <p>
          {name(print(detail.actor))} pateó a {name(print(detail.target))}.
          Coste {print(detail.cost)} Vigor.
        </p>
      );
    case "INJECTION":
      return (
        <p>
          {name(print(detail.actor))} usó una inyección de{" "}
          {detail.item === "medical" ? "Salud" : "Vigor"} en{" "}
          {name(print(detail.target))}. {print(detail.before)} {"→"}{" "}
          {print(detail.after)}.
          {Array.isArray(detail.faces) &&
            detail.faces.length > 0 &&
            " Dados: " + detail.faces.join(" + ") + " + 4."}
          {" Quedan "}
          {print(detail.remaining)}.
        </p>
      );
    case "WEAPON_THROWN":
      return (
        <p>
          {name(print(detail.actor))} arrojó {print(detail.weapon)} a la zona{" "}
          {print(detail.zone)}.
        </p>
      );
    case "WEAPON_PICKED_UP":
      return <p>{name(print(detail.actor))} recogió su arma.</p>;
    case "EQUIP_HANDS":
      return (
        <p>{name(print(detail.actor))} cambió el equipo de ambas manos.</p>
      );
    case "SWAP_WEAPON":
      return (
        <p>
          {name(print(detail.actor))} cambió de {print(detail.from)} a{" "}
          {print(detail.to)}.
        </p>
      );
    case "MOVE":
      return (
        <p>
          Movimiento · {print(detail.from)} → {print(detail.zone)}
        </p>
      );
    case "DODGE_MOVE":
      return (
        <p>
          {name(print(detail.actor))} · Esquiva experimental ·{" "}
          {print(detail.from)} → {print(detail.zone)}
        </p>
      );
    case "WEAPON_CONTROL":
      return (
        <p>
          {weaponControlLabels[
            print(detail.operation) as keyof typeof weaponControlLabels
          ] ?? "Ajuste de arma"}{" "}
          ·{" "}
          {
            actionCostLabels[
              print(detail.actionCost) as keyof typeof actionCostLabels
            ]
          }{" "}
          · {print(detail.vigorCost)} Vigor · {print(detail.energyCost)} Energía
        </p>
      );
    case "OPPORTUNITY_WINDOW":
      return (
        <p>
          Provocó oportunidad
          {Array.isArray(detail.waiting) &&
            " · " + detail.waiting.map((id) => name(print(id))).join(", ")}
        </p>
      );
    case "REACH_ADVANTAGE_WINDOW":
      return (
        <p>
          Ventaja de alcance:{" "}
          {Array.isArray(detail.waiting)
            ? detail.waiting.map((id) => name(String(id))).join(", ")
            : ""}{" "}
          puede atacar primero.
        </p>
      );
    case "COIL_DISCHARGE":
      return (
        <p>
          ⚡ Bobina de {name(print(detail.actor))} →{" "}
          {name(print(detail.targetActor))}: 1D6 ({print(detail.roll)}) −{" "}
          {print(detail.reduction)} armadura = {print(detail.damage)} daño.
          Cargas {print(detail.before)} → {print(detail.remaining)}.
        </p>
      );
    case "TECHNOLOGY_DECLARED":
      return (
        <p>
          {name(print(detail.actor))} usa{" "}
          {detail.mode === "projection"
            ? "Proyección ígnea"
            : "Proyectil ígneo"}
          : 2 Vigor, 1 carga. Cargas restantes {print(detail.remaining)}.
        </p>
      );
    case "DAGGER_PAIR":
      return (
        <p>
          {name(print(detail.actor))} inicia una pareja de ataques de daga · 1
          Vigor.
        </p>
      );
    case "TALENT_WINDOW":
      return (
        <p>
          {name(print(detail.actor))} puede usar{" "}
          {detail.talent === "riposte" ? "Riposta" : "Contraataque Ágil"} ·
          nivel {print(detail.level)}.
        </p>
      );
    case "TALENT_DECISION":
      return (
        <p>
          {name(print(detail.actor))}{" "}
          {detail.accepted ? "activa" : "deja pasar"}{" "}
          {detail.talent === "riposte" ? "Riposta" : "Contraataque Ágil"}.
        </p>
      );
    case "OPPORTUNITY_DECISION":
      return (
        <p>
          {name(print(detail.actor))} ·{" "}
          {detail.reason === "reach-advantage"
            ? detail.accepted
              ? "Atacó primero por ventaja de alcance"
              : "Cedió la ventaja de alcance"
            : detail.accepted
              ? "Atacó de oportunidad"
              : "Dejó pasar la oportunidad"}
        </p>
      );
    case "RECOVERY":
      return (
        <p>
          {name(print(detail.actor))} recuperó {print(detail.amount)} Vigor
          {typeof detail.roll === "number" && " · dado " + print(detail.roll)}
        </p>
      );
    case "AGONY":
      return (
        <p>
          {name(print(detail.actor))} perdió {print(detail.roll)} Salud por
          Agonía.
        </p>
      );
    case "BLEEDING_MAJOR":
      return (
        <p>
          {name(print(detail.actor))} pierde 1 Salud por Hemorragia antes de su
          Acción Mayor.
        </p>
      );
    case "FIRST_AID":
      return (
        <p>
          Primeros Auxilios · d100 {print(detail.roll)} ·{" "}
          {grades[print(detail.grade)] ?? print(detail.grade)}
        </p>
      );
    case "UNRESOLVED_RULE":
      return <p className="notice">Regla pendiente · {print(detail.rule)}</p>;
    case "CONDITION_TICK":
      return (
        <p>
          Efecto · {name(print(detail.actor))} · Pérdida de Salud{" "}
          {print(detail.healthLoss)}
          {typeof detail.vigorLoss === "number" &&
            detail.vigorLoss > 0 &&
            " · Pérdida de Vigor " + detail.vigorLoss}
          {Array.isArray(detail.expired) &&
            detail.expired.length > 0 &&
            " · Expiró " + detail.expired.join(", ")}
        </p>
      );
    case "PREPARED_BREATHE":
      return (
        <p>
          Reservó Acción Menor para Respirar ante {name(print(detail.target))}.
        </p>
      );
    case "PREPARED_RECOVERY":
      return (
        <p>
          {name(print(detail.actor))} recuperó {print(detail.amount)} Vigor con
          Respirar preparado.
        </p>
      );
    case "PREPARED_ATTACK":
      return detail.weaponId ? (
        <p>
          {name(print(detail.actor))} preparó un ataque con{" "}
          {print(detail.weaponId)}.
        </p>
      ) : (
        <p>Reservó Acción Mayor contra {name(print(detail.target))}.</p>
      );
    case "PREPARATION_TRIGGERED":
      return (
        <p>
          {name(print(detail.actor))} ·{" "}
          {detail.executed
            ? "Ejecutó la acción preparada"
            : "No pudo ejecutar la acción preparada"}
        </p>
      );
    case "PREPARATION_EXPIRED":
      return <p>Expiró la preparación de {name(print(detail.actor))}.</p>;
    case "ACTION_INTERRUPTED":
      return (
        <p>
          Acción interrumpida ·{" "}
          {detail.reason === "incapacitated"
            ? "Incapacidad"
            : detail.reason === "target_out_of_reach"
              ? "Objetivo fuera de alcance"
              : detail.reason === "destination_out_of_reach"
                ? "Destino fuera de alcance"
                : "Ataque no disponible"}
          .
        </p>
      );
    case "CONSEQUENCE":
      return (
        <p>
          Consecuencia · {print(detail.key)} · {print(detail.row)}
        </p>
      );
    default:
      return null;
  }
}
export function changes(before: Actor, after: Actor) {
  const list: string[] = [];
  const compare = (label: string, a: unknown, b: unknown) => {
    if (a !== b && (a != null || b != null))
      list.push(label + " " + print(a) + " → " + print(b));
  };
  const prev = before.fighter,
    next = after.fighter;
  compare("Salud", prev.health, next.health);
  compare("Vigor", prev.vigor, next.vigor);
  compare("Energía", prev.energy?.remaining, next.energy?.remaining);
  compare("Durabilidad del arma", prev.weapon.remaining, next.weapon.remaining);
  compare(
    "Durabilidad de armadura",
    prev.armor?.remaining,
    next.armor?.remaining,
  );
  compare(
    "Durabilidad del escudo",
    prev.shield?.remaining,
    next.shield?.remaining,
  );
  if (JSON.stringify(prev.conditions) !== JSON.stringify(next.conditions))
    list.push(
      "Estados " +
        (next.conditions?.map((item) => item.label).join(", ") || "ninguno"),
    );
  return list;
}

export function CombatLog({
  initial,
  events,
  cursor,
  name,
  actionName,
}: {
  initial: TacticalState;
  events: Event[];
  cursor: number | null;
  name: Name;
  actionName: (action: CombatAction) => string;
}) {
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(20);
  const rows = useMemo(() => {
    const actors = new Map(
      initial.actors.map((actor) => [actor.fighter.id, actor]),
    );
    return events.map((event) => {
      const resources = event.changes.actors.flatMap((next) => {
        const id = next.fighter.id;
        const before = actors.get(id);
        actors.set(id, next);
        if (!before) return [];
        const delta = changes(before, next);
        return delta.length ? [{ id, delta }] : [];
      });
      return { event, resources };
    });
  }, [events, initial]);
  const visible = rows
    .slice(0, cursor ?? rows.length)
    .filter(
      ({ event }) =>
        filter === "all" ||
        (filter === "movement" &&
          (["move", "run", "opportunity"].includes(event.action.kind) ||
            event.details.some((detail) => detail.kind === "DODGE_MOVE"))) ||
        (filter === "combat" &&
          event.details.some((detail) =>
            ["IMPACT", "ATTACK_FAILED", "DEFENSE"].includes(detail.kind),
          )),
    );
  return (
    <>
      <details className="log-initiative">
        <summary>Apertura del encuentro</summary>
        <Initiative state={initial} name={name} />
      </details>
      <div className="log-filters">
        <label>
          Mostrar
          <select
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setLimit(20);
            }}
          >
            <option value="all">Todas las acciones</option>
            <option value="combat">Ataques y defensas</option>
            <option value="movement">Movimiento y oportunidades</option>
          </select>
        </label>
      </div>
      {!visible.length && (
        <p className="empty">No hay acciones en esta vista.</p>
      )}
      <ol className="structured-log">
        {visible
          .slice(-limit)
          .reverse()
          .map(({ event, resources }, index, entries) => (
            <li key={event.sequence}>
              {entries[index - 1]?.event.round !== event.round && (
                <h3 className="log-round">Ronda {event.round}</h3>
              )}
              <details>
                <summary>
                  <span className="seq">
                    #{event.sequence} · R{event.round} F{event.phase + 1}
                  </span>
                  <strong>{name(event.action.actor)}</strong>
                  <span>{actionName(event.action)}</span>
                  {event.reason && event.reason !== "manual" && (
                    <small>IA · {reasons[event.reason] ?? event.reason}</small>
                  )}
                </summary>
                <div>
                  {event.details.map((detail, index) => (
                    <Detail key={index} detail={detail} name={name} />
                  ))}
                </div>
                {resources.map(({ id, delta }) => (
                  <p className="log-delta" key={id}>
                    {name(id)} · {delta.join(" · ")}
                  </p>
                ))}
              </details>
            </li>
          ))}
      </ol>
      {visible.length > limit && (
        <button
          className="log-more"
          type="button"
          onClick={() => setLimit(limit + 20)}
        >
          Ver acciones anteriores
        </button>
      )}
    </>
  );
}
export function LatestResolution({
  events,
  cursor,
  name,
}: {
  events: Event[];
  cursor: number | null;
  name: Name;
}) {
  const last = events
    .slice(0, cursor ?? events.length)
    .findLast((event) =>
      event.details.some((detail) =>
        [
          "IMPACT",
          "ATTACK_FAILED",
          "DEFENSE",
          "ACTIVE_RECOVERY",
          "FEINT",
          "FEINT_REACTION",
          "AIM_CONSUMED",
          "AIM_EXPIRED",
          "GUARD_EXPIRED",
        ].includes(detail.kind),
      ),
    );
  if (!last) return null;
  return (
    <section className="pane latest-resolution" aria-live="polite">
      <h2>Última resolución</h2>
      {last.details
        .filter((detail) =>
          [
            "IMPACT",
            "ATTACK_FAILED",
            "DEFENSE",
            "ACTIVE_RECOVERY",
            "FEINT",
            "FEINT_REACTION",
            "AIM_CONSUMED",
            "AIM_EXPIRED",
            "GUARD_EXPIRED",
          ].includes(detail.kind),
        )
        .map((detail, index) => (
          <Detail key={index} detail={detail} name={name} />
        ))}
    </section>
  );
}
