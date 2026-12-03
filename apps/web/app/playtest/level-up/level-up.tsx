"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { CombatDialog } from "../../combat-view";
import { creationAttributeNames } from "../../creation-training";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import {
  currentImprovementTarget,
  currentImprovementSelectionView,
  currentImprovementResultView,
  experienceCrystalSizes,
  experienceCrystalSides,
} from "../../../../../packages/engine/src/current-progression.ts";
import { experienceCrystals } from "../../../../../packages/schemas/src/current-rules.ts";
import { improvementRequest } from "../../../../../packages/engine/src/playtest-profile.ts";
import "./level-up.css";
import { Learning } from "./learning";
const markerSchema = z.strictObject({
  version: z.literal(1),
  operationId: z.uuid(),
  characterId: z.uuid(),
  expectedRevision: z.number().int().positive().safe(),
  kind: z.enum(["skill", "attribute"]),
  targetId: z.string().min(1).max(160),
  counts: experienceCrystals,
  submitted: z.boolean(),
});
type Marker = z.infer<typeof markerSchema>;
const labels = { small: "Pequeños", medium: "Medianos", large: "Grandes" },
  singular = { small: "pequeño", medium: "mediano", large: "grande" },
  reserveNames = {
    healthMax: "Salud máxima",
    mentalHealthMax: "Salud Mental máxima",
    vigorMax: "Vigor máximo",
  };
function targetLabel(kind: Marker["kind"], id: string, label: string) {
  return kind === "attribute"
    ? creationAttributeNames[id as keyof typeof creationAttributeNames]
    : label;
}
const storageKey = (id: string) => "tnl.playtest.upgrade." + id;
export function LevelUp() {
  const state = usePlaytestProfile(),
    [section, setSection] = useState<Marker["kind"]>("skill"),
    [context, setContext] = useState<Marker | null>(null),
    [restoredOwner, setRestoredOwner] = useState(""),
    [error, setError] = useState("");
  const trigger = useRef<HTMLElement | null>(null),
    sending = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    data = state.data,
    active = data?.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    );
  const character = data?.characters.find(
      (c) => c.id === (context?.characterId ?? active?.id),
    ),
    operation = data?.profile.operations.find(
      (o) => o.id === context?.operationId && o.kind === "improvement",
    );
  const result = useMemo(() => {
    if (!operation) return { view: null, error: "" };
    try {
      return {
        view: currentImprovementResultView(operation.result),
        error: "",
      };
    } catch {
      return {
        view: null,
        error:
          "La mejora está guardada, pero no se pudo mostrar esta versión del resultado. Consultá la ficha antes de realizar otra operación.",
      };
    }
  }, [operation]);
  const preview = useMemo(() => {
    if (!context || !character) return null;
    try {
      return currentImprovementSelectionView(
        character.progression,
        context.kind,
        context.targetId,
        context.counts,
      );
    } catch {
      return null;
    }
  }, [context, character]);
  useEffect(() => {
    if (!data || restoredOwner === data.profile.id) return;
    let restored: Marker | null = null;
    try {
      const text = localStorage.getItem(storageKey(data.profile.id));
      if (text) restored = markerSchema.parse(JSON.parse(text));
    } catch {
      setError(
        "No se pudo recuperar el borrador del diálogo. Los recursos confirmados siguen guardados en servidor.",
      );
    }
    if (!restored && state.pending) {
      const pending = z
        .object({ action: z.literal("improve"), request: improvementRequest })
        .safeParse(state.pending.body);
      if (pending.success) {
        const { crystals, ...request } = pending.data.request;
        restored = {
          version: 1,
          ...request,
          counts: crystals,
          submitted: true,
        };
      }
    }
    if (
      restored &&
      data.profile.characters.some((c) => c.id === restored!.characterId)
    ) {
      setContext(restored);
      setSection(restored.kind);
    }
    setRestoredOwner(data.profile.id);
  }, [data, restoredOwner, state.pending]);
  useEffect(() => {
    if (!data || restoredOwner !== data.profile.id) return;
    try {
      if (context)
        localStorage.setItem(
          storageKey(data.profile.id),
          JSON.stringify(context),
        );
      else localStorage.removeItem(storageKey(data.profile.id));
    } catch {
      setError(
        "No se pudo guardar el borrador local del diálogo. Conservá esta página abierta hasta confirmar el resultado.",
      );
    }
  }, [context, data, restoredOwner]);
  useEffect(() => {
    if (operation)
      document.querySelector<HTMLElement>(".pt-upgrade-dialog h2")?.focus();
  }, [operation]);
  useEffect(() => {
    if (state.busy)
      document.querySelector<HTMLElement>(".pt-upgrade-dialog h2")?.focus();
  }, [state.busy]);
  const busy = state.busy || !!state.pending,
    locked = busy || !!data?.profile.activeEncounterId,
    stale =
      !!context &&
      !!character &&
      context.expectedRevision !== character.revision;
  function close() {
    if (busy) return;
    if (data)
      try {
        localStorage.removeItem(storageKey(data.profile.id));
      } catch {
        /* The authoritative result remains in the server operation log. */
      }
    const row = context
      ? document.getElementById(
          "upgrade-" + context.kind + "-" + context.targetId,
        )
      : null;
    setContext(null);
    setError("");
    requestAnimationFrame(() => {
      const destination = trigger.current?.isConnected
        ? trigger.current
        : row?.isConnected
          ? row
          : heading.current;
      destination?.focus();
    });
  }
  function open(
    kind: Marker["kind"],
    targetId: string,
    event: React.MouseEvent<HTMLButtonElement>,
  ) {
    if (!active || locked) return;
    trigger.current =
      event.currentTarget.closest<HTMLElement>(".pt-upgrade-row");
    setError("");
    setContext({
      version: 1,
      operationId: crypto.randomUUID(),
      characterId: active.id,
      expectedRevision: active.revision,
      kind,
      targetId,
      counts: { small: 0, medium: 0, large: 0 },
      submitted: false,
    });
  }
  async function confirm() {
    if (
      !context ||
      !preview?.canConfirm ||
      busy ||
      stale ||
      sending.current ||
      operation
    )
      return;
    sending.current = true;
    setContext({ ...context, submitted: true });
    try {
      await state.submit(
        {
          action: "improve",
          request: {
            characterId: context.characterId,
            expectedRevision: context.expectedRevision,
            operationId: context.operationId,
            kind: context.kind,
            targetId: context.targetId,
            crystals: context.counts,
          },
        },
        context.operationId,
        "Mejora guardada",
      );
    } finally {
      sending.current = false;
    }
  }
  function change(
    size: (typeof experienceCrystalSizes)[number],
    amount: number,
  ) {
    if (!context || busy || operation) return;
    setContext({
      ...context,
      counts: { ...context.counts, [size]: context.counts[size] + amount },
      submitted: false,
    });
  }
  const label = result.view
    ? targetLabel(
        result.view.selection.kind,
        result.view.selection.targetId,
        result.view.targetAfter.label,
      )
    : preview
      ? targetLabel(
          preview.target.kind,
          preview.target.targetId,
          preview.target.label,
        )
      : "personaje";
  const renderSkill = (skill: NonNullable<typeof active>["skills"][number]) => {
    if (!active) return null;
    const target = currentImprovementTarget(
        active.progression,
        "skill",
        skill.id,
      ),
      definition = catalog.skills.find((d) => d.id === skill.catalogId);
    return (
      <article
        className="pt-upgrade-row"
        id={"upgrade-skill-" + skill.id}
        tabIndex={-1}
        key={skill.id}
        aria-label={skill.label}
      >
        <div>
          <h3>{skill.label}</h3>
          <p className="pt-muted">
            {skill.trained ? "Entrenada" : "General"}
            {definition?.memory ? " · Memoria" : ""}
            {skill.seer ? " · Facultad" : ""}
          </p>
          <p>
            Entrenamiento {skill.training} / 100 · Capacidad {skill.normal}%
          </p>
          <p className="pt-muted">
            Normal {skill.normal}% · Desafiante {skill.half}% · Difícil{" "}
            {skill.quarter}%
          </p>
          {target.reason && <p className="pt-muted">{target.reason}</p>}
        </div>
        <button
          aria-label={"Mejorar " + skill.label}
          disabled={locked || !!target.reason}
          onClick={(e) => open("skill", skill.id, e)}
        >
          Mejorar
        </button>
      </article>
    );
  };
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <h1 ref={heading} tabIndex={-1}>
        Mejorar personaje
      </h1>
      <p className="pt-muted">Level Up · utiliza Cristales de Experiencia</p>
      <ProfileFeedback state={state} />
      {error && !context && (
        <p className="pt-error" role="alert">
          {error}
        </p>
      )}
      {active && (
        <>
          <h2>{active.name}</h2>
          <div
            className="pt-crystal-balances"
            aria-label="Cristales disponibles"
            role="region"
          >
            {experienceCrystalSizes.map((size) => (
              <div key={size}>
                <span>
                  ◇ {labels[size]} · 1d{experienceCrystalSides[size]}
                </span>
                <strong>{active.progression.crystals[size]}</strong>
              </div>
            ))}
          </div>
          {data?.profile.activeEncounterId && (
            <p className="pt-notice">
              Concluí o abandoná tu encuentro antes de gastar cristales.
            </p>
          )}
          <div
            className="pt-actions"
            role="group"
            aria-label="Objetivos de mejora"
          >
            <button
              aria-pressed={section === "skill"}
              onClick={() => setSection("skill")}
            >
              Habilidades
            </button>
            <button
              aria-pressed={section === "attribute"}
              onClick={() => setSection("attribute")}
            >
              Atributos
            </button>
          </div>
          {section === "attribute" ? (
            <section className="pt-card">
              {Object.entries(creationAttributeNames).map(([key, name]) => {
                const target = currentImprovementTarget(
                  active.progression,
                  "attribute",
                  key,
                );
                return (
                  <article
                    className="pt-upgrade-row"
                    id={"upgrade-attribute-" + key}
                    tabIndex={-1}
                    aria-label={name}
                    key={key}
                  >
                    <div>
                      <h3>{name}</h3>
                      <p>
                        Valor {target.before} / 30 · Bonificación +
                        {target.bonus}
                      </p>
                      {target.reason && (
                        <p className="pt-muted">Máximo humano alcanzado</p>
                      )}
                    </div>
                    <button
                      aria-label={"Mejorar " + name}
                      disabled={locked || !!target.reason}
                      onClick={(e) => open("attribute", key, e)}
                    >
                      Mejorar
                    </button>
                  </article>
                );
              })}
            </section>
          ) : (
            <>
              <Learning state={state} />
              {Object.entries(creationAttributeNames).map(([key, name]) => {
                const skills = active.skills.filter(
                  (s) =>
                    s.attribute === key &&
                    !s.seer &&
                    (!s.trained || s.training > 0),
                );
                return skills.length ? (
                  <section className="pt-card pt-upgrade-section" key={key}>
                    <h2>{name}</h2>
                    {skills.map(renderSkill)}
                  </section>
                ) : null;
              })}
              {active.progression.isSeer &&
                active.skills.some((s) => s.seer && s.training > 0) && (
                  <section className="pt-card pt-upgrade-section">
                    <h2>Facultades</h2>
                    {active.skills
                      .filter((s) => s.seer && s.training > 0)
                      .map(renderSkill)}
                  </section>
                )}
            </>
          )}
          {data?.profile.operations.some(
            (o) => o.kind === "improvement" && o.characterId === active.id,
          ) && (
            <button
              className="pt-last-upgrade"
              onClick={(event) => {
                trigger.current = event.currentTarget;
                const op = data.profile.operations
                  .filter(
                    (o) =>
                      o.kind === "improvement" && o.characterId === active.id,
                  )
                  .at(-1)!;
                try {
                  const saved = currentImprovementResultView(op.result);
                  setContext({
                    version: 1,
                    operationId: op.id,
                    characterId: op.characterId,
                    expectedRevision: active.revision,
                    kind: saved.selection.kind,
                    targetId: saved.selection.targetId,
                    counts: saved.selection.crystals,
                    submitted: true,
                  });
                } catch {
                  setError(
                    "El resultado anterior no es compatible con esta vista. La mejora ya está guardada.",
                  );
                }
              }}
            >
              Ver última mejora guardada
            </button>
          )}
        </>
      )}
      {!state.loading && data && !active && (
        <p>Elegí un personaje para consultar sus mejoras.</p>
      )}
      {context && character && (
        <CombatDialog
          title={(operation ? "Resultado · " : "Mejorar ") + label}
          onClose={close}
          canClose={!busy}
          initialFocusTitle
          className="pt-upgrade-dialog"
        >
          <p className="pt-muted">{character.name}</p>
          {state.error && (
            <p className="pt-error" role="alert">
              {state.error}
            </p>
          )}
          {error && (
            <p className="pt-error" role="alert">
              {error}
            </p>
          )}
          {state.pending && (
            <div className="pt-notice">
              <p>
                El guardado no está confirmado. Se consultó su estado; el
                reintento conserva la misma operación.
              </p>
              <button disabled={state.busy} onClick={() => void state.retry()}>
                Reintentar guardado
              </button>
            </div>
          )}
          {operation ? (
            result.view ? (
              <>
                <div
                  className="pt-dice-results"
                  aria-label="Tiradas de la mejora"
                  role="region"
                >
                  {result.view.rolls.map((die, i) => (
                    <div key={i}>
                      <span>
                        {labels[die.size]} · 1d{die.sides}
                      </span>
                      <strong>{die.result}</strong>
                      {result.view!.selection.kind === "attribute" && (
                        <small>
                          Umbral {die.threshold} ·{" "}
                          {die.success ? "Éxito" : "Fallo"}
                          <br />
                          {die.before} → {die.after} (+{die.increment})
                        </small>
                      )}
                    </div>
                  ))}
                </div>
                {result.view.applied === 0 && (
                  <p className="pt-notice">Sin mejora en esta ocasión</p>
                )}
                {result.view.selection.kind === "skill" ? (
                  <>
                    <p>
                      Total obtenido: <strong>{result.view.total}</strong>
                    </p>
                    <p>
                      Entrenamiento:{" "}
                      <strong>
                        {result.view.before} → {result.view.after} (+
                        {result.view.applied})
                      </strong>
                    </p>
                    {result.view.excess > 0 && (
                      <p className="pt-notice">
                        Excedente perdido: {result.view.excess}
                      </p>
                    )}
                    <p>
                      Capacidad: {result.view.targetBefore.capacity}% →{" "}
                      {result.view.targetAfter.capacity}%
                    </p>
                    <p>
                      Normal {result.view.targetAfter.thresholds?.normal}% ·
                      Desafiante {result.view.targetAfter.thresholds?.half}% ·
                      Difícil {result.view.targetAfter.thresholds?.quarter}%
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Valor:{" "}
                      <strong>
                        {result.view.before} → {result.view.after} (+
                        {result.view.applied})
                      </strong>
                    </p>
                    <p>
                      Bonificación: +{result.view.targetBefore.bonus} → +
                      {result.view.targetAfter.bonus}
                    </p>
                    {result.view.reservesChanged.map((r) => (
                      <p key={r.key}>
                        {reserveNames[r.key]}: {r.before} → {r.after}
                      </p>
                    ))}
                    {result.view.skillsChanged.length > 0 && (
                      <details>
                        <summary>Ver Capacidades modificadas</summary>
                        {result.view.skillsChanged.map((s) => (
                          <p key={s.id}>
                            {s.label}: {s.before}% → {s.after}% ·{" "}
                            {s.thresholds.normal}/{s.thresholds.half}/
                            {s.thresholds.quarter}
                          </p>
                        ))}
                      </details>
                    )}
                  </>
                )}
                <p>
                  Cristales consumidos:{" "}
                  {experienceCrystalSizes
                    .map(
                      (s) =>
                        `${result.view!.selection.crystals[s]} ${labels[s].toLowerCase()}`,
                    )
                    .join(" · ")}
                </p>
                <p>
                  Saldo actual:{" "}
                  {experienceCrystalSizes
                    .map(
                      (s) =>
                        `${character.progression.crystals[s]} ${labels[s].toLowerCase()}`,
                    )
                    .join(" · ")}
                </p>
                <button
                  className="pt-modal-primary"
                  disabled={busy}
                  onClick={close}
                >
                  Aceptar
                </button>
              </>
            ) : (
              <>
                <p className="pt-error" role="alert">
                  {result.error}
                </p>
                <button onClick={close}>Aceptar</button>
              </>
            )
          ) : preview ? (
            <>
              <p>
                {context.kind === "skill"
                  ? `Entrenamiento ${preview.target.before} → ? / 100 · Capacidad ${preview.target.capacity}%`
                  : `Valor ${preview.target.before} → ? / 30 · Bonificación +${preview.target.bonus}`}
              </p>
              {context.kind === "attribute" && (
                <p>
                  Umbral inicial: {preview.target.threshold} o más. Cada intento
                  es independiente y consume el cristal incluso si falla.
                  Primero medianos y luego grandes.
                </p>
              )}
              <p>Seleccioná los cristales a consumir.</p>
              <div className="pt-crystal-picker">
                {experienceCrystalSizes.map((size) => (
                  <div className="pt-crystal-row" key={size}>
                    <div>
                      <strong>◇ {labels[size]}</strong>
                      <span>
                        1d{experienceCrystalSides[size]} ·{" "}
                        {character.progression.crystals[size]} disponibles
                      </span>
                    </div>
                    <button
                      aria-label={"Quitar cristal " + singular[size]}
                      disabled={busy || context.counts[size] === 0}
                      onClick={() => change(size, -1)}
                    >
                      −
                    </button>
                    <output
                      aria-label={
                        "Cantidad de cristales " + labels[size].toLowerCase()
                      }
                    >
                      {context.counts[size]}
                    </output>
                    <button
                      aria-label={"Añadir cristal " + singular[size]}
                      disabled={busy || !preview.canAdd[size]}
                      onClick={() => change(size, 1)}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
              {context.kind === "attribute" && (
                <p className="pt-muted">
                  Los pequeños no permiten mejorar Atributos. Máximo{" "}
                  {preview.target.maxAttempts} intentos seleccionables.
                </p>
              )}
              <p>Seleccionados: {preview.count}</p>
              {context.kind === "skill" && preview.count > 0 && (
                <p>
                  Mejora efectiva posible: {preview.effectiveMinimum}–
                  {preview.effectiveMaximum} puntos.
                </p>
              )}
              {preview.overflowPossible && (
                <p className="pt-notice">
                  Los puntos por encima de 100 se pierden.
                </p>
              )}
              {preview.mayCross25 && (
                <p className="pt-notice">
                  El umbral se recalcula después de cada éxito al pasar de 24 a
                  25.
                </p>
              )}
              {stale && (
                <p className="pt-error" role="alert">
                  La ficha cambió mientras el diálogo estaba abierto. Cerrá y
                  revisá los valores antes de volver a elegir.
                </p>
              )}
              {preview.target.reason && (
                <p className="pt-notice">{preview.target.reason}</p>
              )}
              <p className="pt-muted">
                Los cristales se consumen al confirmar.
              </p>
              {state.busy && <p role="status">Lanzando dados…</p>}
              <div className="pt-actions">
                <button disabled={busy} onClick={close}>
                  Cancelar
                </button>
                <button
                  className="pt-modal-primary"
                  disabled={busy || stale || !preview.canConfirm}
                  onClick={() => void confirm()}
                >
                  {state.busy ? "Lanzando dados…" : "Confirmar y lanzar"}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="pt-error">
                El objetivo ya no está disponible. Consultá tu ficha; no se
                envió otra mejora.
              </p>
              <button disabled={busy} onClick={close}>
                Cerrar diálogo
              </button>
            </>
          )}
        </CombatDialog>
      )}
    </>
  );
}
