"use client";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { CombatDialog } from "../../combat-view";
import type { usePlaytestProfile } from "../use-profile";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import {
  learningPreview,
  minimumLearningTotal,
  learningResultMinimum,
} from "../../../../../packages/engine/src/current-learning.ts";
import { creationAttributeNames } from "../../creation-training";
import { learningRequest } from "../../../../../packages/engine/src/playtest-learning.ts";
import {
  experienceCrystalSizes,
  experienceCrystalSides,
} from "../../../../../packages/engine/src/current-progression.ts";
const savedResult = z.object({
  learningVersion: z.string().optional(),
  minimumTraining: z.number().int().positive().optional(),
  success: z.boolean(),
  total: z.number(),
  before: z.number(),
  after: z.number(),
  capacity: z.number(),
  skill: z.object({ label: z.string() }),
  rolls: z.array(z.object({ sides: z.number(), result: z.number() })),
  character: z.object({
    crystals: z.object({
      small: z.number(),
      medium: z.number(),
      large: z.number(),
    }),
  }),
});
const learningTypes = [
  { id: "domains", label: "Dominios" },
  { id: "specialized", label: "Especializaciones" },
  { id: "seer", label: "Facultades" },
  { id: "other", label: "Otras" },
] as const;
export function Learning({
  state,
}: {
  state: ReturnType<typeof usePlaytestProfile>;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] =
      useState<(typeof learningTypes)[number]["id"]>("domains"),
    [selected, setSelected] = useState(""),
    [specialization, setSpecialization] = useState(""),
    [counts, setCounts] = useState({ small: 0, medium: 0, large: 0 }),
    [request, setRequest] = useState<z.infer<typeof learningRequest> | null>(
      null,
    );
  const sending = useRef(false),
    restored = useRef(""),
    trigger = useRef<HTMLButtonElement>(null);
  const data = state.data,
    active = data?.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    ),
    busy = state.busy || !!state.pending,
    key = data ? "tnl.playtest.learning." + data.profile.id : "";
  useEffect(() => {
    if (!data || restored.current === data.profile.id) return;
    restored.current = data.profile.id;
    try {
      const text = localStorage.getItem(
        "tnl.playtest.learning." + data.profile.id,
      );
      if (text) {
        const r = learningRequest.parse(JSON.parse(text));
        setRequest(r);
        setSelected(r.catalogId);
        setSpecialization(r.specialization ?? "");
        setCounts(r.crystals);
        setOpen(true);
      }
    } catch {
      /* Server operations remain authoritative. */
    }
  }, [data]);
  const operation = data?.profile.operations.find(
      (o) => o.id === request?.operationId && o.kind === "learning",
    ),
    result = operation ? savedResult.safeParse(operation.result) : null;
  let preview: ReturnType<typeof learningPreview> | null = null,
    problem = "";
  if (active && selected)
    try {
      preview = learningPreview(
        active.progression,
        { catalogId: selected, specialization, crystals: counts },
        catalog,
      );
    } catch (e) {
      problem = e instanceof Error ? e.message : "Selección inválida";
    }
  const locked = busy || !!data?.profile.activeEncounterId,
    stale = !!request && request.expectedRevision !== active?.revision;
  function close() {
    if (busy) return;
    setOpen(false);
    setRequest(null);
    if (key) localStorage.removeItem(key);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  async function confirm() {
    if (
      !active ||
      !preview?.canConfirm ||
      locked ||
      sending.current ||
      operation ||
      stale
    )
      return;
    sending.current = true;
    try {
      const r =
        request ??
        learningRequest.parse({
          operationId: crypto.randomUUID(),
          characterId: active.id,
          expectedRevision: active.revision,
          catalogId: selected,
          specialization,
          crystals: counts,
        });
      localStorage.setItem(key, JSON.stringify(r));
      setRequest(r);
      await state.submit(
        { action: "learn", request: r },
        r.operationId,
        "Intento de aprendizaje guardado",
      );
    } finally {
      sending.current = false;
    }
  }
  const options = catalog.skills.filter(
    (d) =>
      d.trained &&
      (!d.seer || active?.progression.isSeer) &&
      (!active?.progression.skills.some(
        (s) => s.catalogId === d.id && s.training > 0,
      ) ||
        (d.specialized && !d.seer)) &&
      d.label.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
      ((filter === "domains" && d.id.startsWith("dominio")) ||
        (filter === "specialized" && d.specialized && !d.seer) ||
        (filter === "seer" && d.seer) ||
        (filter === "other" &&
          !d.specialized &&
          !d.seer &&
          !d.id.startsWith("dominio"))),
  );
  return (
    <>
      <button
        ref={trigger}
        className="primary"
        disabled={locked || !active}
        onClick={() => {
          setOpen(true);
          setRequest(null);
          setSelected("");
          setSearch("");
          setFilter("domains");
          setSpecialization("");
          setCounts({ small: 0, medium: 0, large: 0 });
        }}
      >
        Entrenar nueva habilidad
      </button>
      {data?.profile.operations.some(
        (o) => o.kind === "learning" && o.characterId === active?.id,
      ) && (
        <button
          disabled={busy}
          onClick={() => {
            const op = data!.profile.operations
              .filter(
                (o) => o.kind === "learning" && o.characterId === active?.id,
              )
              .at(-1)!;
            setRequest({
              operationId: op.id,
              characterId: op.characterId,
              expectedRevision: active!.revision,
              catalogId: "saved",
              crystals: { small: 0, medium: 0, large: 0 },
            });
            setOpen(true);
          }}
        >
          Ver último aprendizaje guardado
        </button>
      )}
      {!active?.progression.isSeer && (
        <p className="pt-muted">Las Facultades requieren condición Seer.</p>
      )}
      {open && (
        <CombatDialog
          title={
            operation
              ? "Resultado de aprendizaje"
              : selected
                ? "Aprender " +
                  (preview?.skill.label ??
                    catalog.skills.find((d) => d.id === selected)?.label)
                : "Entrenar nueva habilidad"
          }
          onClose={close}
          canClose={!busy}
          initialFocusTitle
          className="pt-upgrade-dialog pt-learning-dialog"
        >
          {operation ? (
            result?.success ? (
              <div role="status">
                <h3>
                  {result.data.skill.label}:{" "}
                  {result.data.success ? "Aprendida" : "Intento fallido"}
                </h3>
                <p>
                  {result.data.rolls
                    .map((d, i) => `Dado ${i + 1}: 1D${d.sides} = ${d.result}`)
                    .join(" · ")}
                </p>
                <p>
                  Total {result.data.total} · Mínimo{" "}
                  {learningResultMinimum(result.data)} · Entrenamiento{" "}
                  {result.data.before} → {result.data.after} · Capacidad{" "}
                  {result.data.capacity}%
                </p>
                <p>
                  Saldo: {result.data.character.crystals.small} pequeños ·{" "}
                  {result.data.character.crystals.medium} medianos ·{" "}
                  {result.data.character.crystals.large} grandes
                </p>
                <button onClick={close}>Cerrar resultado</button>
              </div>
            ) : (
              <p role="alert">
                El intento está guardado. Consultá tu ficha para ver el
                resultado.
              </p>
            )
          ) : (
            <>
              {!selected ? (
                <>
                  <label>
                    Buscar habilidad
                    <input
                      value={search}
                      disabled={busy}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <div
                    className="pt-learning-tabs"
                    role="tablist"
                    aria-label="Tipos de habilidad"
                  >
                    {learningTypes.map((type, index) => (
                      <button
                        key={type.id}
                        role="tab"
                        id={"learning-tab-" + type.id}
                        aria-selected={filter === type.id}
                        aria-controls="learning-skills-panel"
                        tabIndex={filter === type.id ? 0 : -1}
                        disabled={busy}
                        onClick={() => {
                          setFilter(type.id);
                          setSearch("");
                        }}
                        onKeyDown={(event) => {
                          const next =
                            event.key === "ArrowRight"
                              ? (index + 1) % learningTypes.length
                              : event.key === "ArrowLeft"
                                ? (index + learningTypes.length - 1) %
                                  learningTypes.length
                                : event.key === "Home"
                                  ? 0
                                  : event.key === "End"
                                    ? learningTypes.length - 1
                                    : null;
                          if (next !== null) {
                            event.preventDefault();
                            const type = learningTypes[next]!;
                            setFilter(type.id);
                            setSearch("");
                            document
                              .getElementById("learning-tab-" + type.id)
                              ?.focus();
                          }
                        }}
                      >
                        {type.label}
                      </button>
                    ))}
                  </div>
                  <section
                    role="tabpanel"
                    id="learning-skills-panel"
                    aria-labelledby={"learning-tab-" + filter}
                    tabIndex={0}
                  >
                    <p className="pt-muted">
                      {options.length} habilidades disponibles
                    </p>
                    <div className="pt-learning-skills">
                      {options.map((d) => (
                        <button
                          id={"learn-choice-" + d.id}
                          key={d.id}
                          className="pt-learning-choice"
                          disabled={busy || !!request}
                          onClick={() => {
                            setSelected(d.id);
                            setSpecialization("");
                            requestAnimationFrame(() =>
                              document
                                .getElementById("learning-selected-title")
                                ?.focus(),
                            );
                          }}
                        >
                          <strong>
                            <span className="pt-sr-only">Aprender </span>
                            {d.label}
                          </strong>
                          <span>
                            {creationAttributeNames[d.attribute]} ·
                            Entrenamiento 0
                          </span>
                          {d.specialized && !d.seer && (
                            <span>Elegí una especialización</span>
                          )}
                          {d.seer && <span>Requiere Seer</span>}
                        </button>
                      ))}
                    </div>
                    {!options.length && (
                      <p>
                        {filter === "seer" && !active?.progression.isSeer
                          ? "Las Facultades requieren condición Seer."
                          : "No hay habilidades pendientes que coincidan con esta búsqueda."}
                      </p>
                    )}
                  </section>
                </>
              ) : (
                <>
                  <button
                    disabled={busy || !!request}
                    onClick={() => {
                      const previous = selected;
                      setSelected("");
                      setSpecialization("");
                      setCounts({ small: 0, medium: 0, large: 0 });
                      requestAnimationFrame(() =>
                        document
                          .getElementById("learn-choice-" + previous)
                          ?.focus(),
                      );
                    }}
                  >
                    ← Cambiar habilidad
                  </button>
                  <h3 id="learning-selected-title" tabIndex={-1}>
                    {preview?.skill.label ??
                      catalog.skills.find((d) => d.id === selected)?.label}
                  </h3>
                  {catalog.skills.find((d) => d.id === selected)?.specialized &&
                    !catalog.skills.find((d) => d.id === selected)?.seer && (
                      <label>
                        Especialización
                        <input
                          maxLength={80}
                          value={specialization}
                          disabled={busy || !!request}
                          onChange={(e) => setSpecialization(e.target.value)}
                        />
                      </label>
                    )}
                  {selected && (
                    <>
                      <p>
                        Entrenamiento 0 · Objetivo mínimo {minimumLearningTotal}
                      </p>
                      {experienceCrystalSizes.map((size) => (
                        <div className="pt-upgrade-row" key={size}>
                          <span>
                            {size === "small"
                              ? "Pequeños"
                              : size === "medium"
                                ? "Medianos"
                                : "Grandes"}{" "}
                            · 1D{experienceCrystalSides[size]} · Disponibles{" "}
                            {active?.progression.crystals[size]}
                          </span>
                          <div className="pt-learning-counts">
                            <button
                              aria-label={"Quitar " + size}
                              disabled={busy || !!request || counts[size] === 0}
                              onClick={() =>
                                setCounts({
                                  ...counts,
                                  [size]: counts[size] - 1,
                                })
                              }
                            >
                              −
                            </button>
                            <output>{counts[size]}</output>
                            <button
                              aria-label={"Agregar " + size}
                              disabled={
                                busy ||
                                !!request ||
                                counts[size] >=
                                  (active?.progression.crystals[size] ?? 0)
                              }
                              onClick={() =>
                                setCounts({
                                  ...counts,
                                  [size]: counts[size] + 1,
                                })
                              }
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))}
                      <p>
                        Suma posible: {preview?.minimum ?? 0}–
                        {preview?.maximum ?? 0}
                      </p>
                      <p className="pt-notice">
                        Si el total es menor que {minimumLearningTotal},
                        perderás todos los cristales sin aprender la habilidad.
                      </p>
                    </>
                  )}
                  {(problem || preview?.reason) && (
                    <p role="status">{problem || preview?.reason}</p>
                  )}
                  {stale && !busy && (
                    <p role="alert">
                      El personaje cambió. Cerrá y volvé a seleccionar la
                      habilidad.
                    </p>
                  )}
                </>
              )}
              {state.error && <p role="alert">{state.error}</p>}
              {state.pending && (
                <button
                  disabled={state.busy}
                  onClick={() => void state.retry()}
                >
                  Recuperar intento
                </button>
              )}
              {selected && (
                <button
                  className="primary"
                  disabled={locked || !preview?.canConfirm || stale}
                  onClick={() => void confirm()}
                >
                  Confirmar aprendizaje
                </button>
              )}
              <button disabled={busy} onClick={close}>
                Cancelar
              </button>
            </>
          )}
        </CombatDialog>
      )}
    </>
  );
}
