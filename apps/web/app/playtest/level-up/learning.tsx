"use client";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { CombatDialog } from "../../combat-view";
import type { usePlaytestProfile } from "../use-profile";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import { learningPreview } from "../../../../../packages/engine/src/current-learning.ts";
import { learningRequest } from "../../../../../packages/engine/src/playtest-learning.ts";
import {
  experienceCrystalSizes,
  experienceCrystalSides,
} from "../../../../../packages/engine/src/current-progression.ts";
const savedResult = z.object({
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
export function Learning({
  state,
}: {
  state: ReturnType<typeof usePlaytestProfile>;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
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
        d.specialized) &&
      d.label.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
      (filter === "all" ||
        (filter === "domains" && d.id.startsWith("dominio")) ||
        (filter === "specialized" && d.specialized) ||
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
          className="pt-upgrade-dialog"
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
                  Total {result.data.total} · Mínimo20 · Entrenamiento{" "}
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
              <label>
                Buscar habilidad
                <input
                  value={search}
                  disabled={busy}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <label>
                Tipo
                <select
                  aria-label="Tipo"
                  value={filter}
                  disabled={busy}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">Todas</option>
                  <option value="domains">Dominios</option>
                  <option value="specialized">Especializaciones</option>
                  <option value="seer">Facultades</option>
                  <option value="other">Otras</option>
                </select>
              </label>
              <label>
                Habilidad
                <select
                  aria-label="Habilidad"
                  value={selected}
                  disabled={busy || !!request}
                  onChange={(e) => {
                    setSelected(e.target.value);
                    setSpecialization("");
                  }}
                >
                  <option value="">Elegí una habilidad</option>
                  {options.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                      {d.seer ? " · Seer" : ""}
                    </option>
                  ))}
                </select>
              </label>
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
                  <p>Entrenamiento 0 · Objetivo mínimo 20</p>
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
                            setCounts({ ...counts, [size]: counts[size] - 1 })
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
                            setCounts({ ...counts, [size]: counts[size] + 1 })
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
                    Si el total es menor que20, perderás todos los cristales sin
                    aprender la habilidad.
                  </p>
                </>
              )}
              {(problem || preview?.reason) && (
                <p role="status">{problem || preview?.reason}</p>
              )}
              {stale && !busy && (
                <p role="alert">
                  El personaje cambió. Cerrá y volvé a seleccionar la habilidad.
                </p>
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
              <button
                className="primary"
                disabled={locked || !preview?.canConfirm || stale}
                onClick={() => void confirm()}
              >
                Confirmar aprendizaje
              </button>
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
