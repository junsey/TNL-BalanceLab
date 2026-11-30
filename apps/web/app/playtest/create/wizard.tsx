"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CombatDialog } from "../../combat-view";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import {
  basicCreationSteps,
  newBasicCreationDraft,
  restoreBasicCreationDraft,
  updateBasicCreationDraft,
  changeBasicCreationRoute,
  basicCreationPreview,
  basicCreationCanContinue,
  type BasicCreationDraft,
} from "../../../lib/playtest-creation-wizard";
import {
  CreationCards,
  BasicAttributes,
  BasicSkillChoices,
  BasicSkills,
  BasicPossessions,
} from "./steps";
import "../../creation-wizard.css";
import "./wizard.css";
type RoutePatch = Partial<
  Pick<BasicCreationDraft["input"], "mode" | "cityId" | "sex">
>;
const key = (owner: string) => "tnl-playtest-creation-v1." + owner;
export function BasicCreateWizard() {
  const state = usePlaytestProfile(),
    [draft, setDraft] = useState<BasicCreationDraft | null>(null),
    [error, setError] = useState(""),
    [storageError, setStorageError] = useState(""),
    [routePatch, setRoutePatch] = useState<RoutePatch | null>(null),
    [leaving, setLeaving] = useState(false);
  const initialized = useRef(""),
    allowLeave = useRef(false),
    creating = useRef(false),
    heading = useRef<HTMLHeadingElement>(null);
  const profile = state.data?.profile,
    preview = useMemo(
      () => (draft ? basicCreationPreview(draft) : null),
      [draft],
    );
  function home() {
    return (
      document
        .querySelector(".playtest-shell")
        ?.getAttribute("data-home-href") ?? "/playtest"
    );
  }
  function finish() {
    if (allowLeave.current) return;
    allowLeave.current = true;
    if (draft)
      try {
        localStorage.removeItem(key(draft.ownerId));
      } catch {
        /* Confirmation remains in the server operation log. */
      }
    window.location.assign(home());
  }
  useEffect(() => {
    if (
      !profile ||
      initialized.current === profile.id ||
      profile.activeEncounterId
    )
      return;
    initialized.current = profile.id;
    try {
      const raw = localStorage.getItem(key(profile.id));
      setDraft(
        raw
          ? restoreBasicCreationDraft(raw, profile.id)
          : newBasicCreationDraft(
              profile.id,
              crypto.randomUUID(),
              crypto.randomUUID(),
            ),
      );
    } catch {
      setError(
        "El borrador guardado no es compatible o no pudo leerse. No se creó ni modificó ningún personaje.",
      );
    }
  }, [profile]);
  useEffect(() => {
    if (!draft) return;
    try {
      localStorage.setItem(key(draft.ownerId), JSON.stringify(draft));
      setStorageError("");
    } catch {
      setStorageError(
        "No se pudo conservar el borrador en este navegador. No cierres la página antes de confirmar el personaje.",
      );
    }
  }, [draft]);
  useEffect(() => {
    if (
      draft &&
      profile?.operations.some(
        (o) => o.id === draft.operationId && o.kind === "creation",
      )
    )
      finish();
  }, [draft, profile]);
  const dirty =
    !!draft &&
    (draft.revealed.length > 0 || !!draft.input.cityId || !!draft.input.name);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (dirty && !allowLeave.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  useEffect(() => {
    heading.current?.focus();
  }, [draft?.step]);
  const locked = state.busy || !!state.pending;
  function update(patch: Parameters<typeof updateBasicCreationDraft>[1]) {
    if (!draft || locked) return;
    try {
      setDraft(updateBasicCreationDraft(draft, patch));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Elección inválida");
    }
  }
  function route(patch: RoutePatch) {
    if (!draft || locked) return;
    if (
      Object.entries(patch).every(
        ([k, v]) => draft.input[k as keyof RoutePatch] === v,
      )
    )
      return;
    const from = patch.mode !== undefined || patch.cityId !== undefined ? 0 : 1;
    if (draft.revealed.some((s) => s >= from)) setRoutePatch(patch);
    else setDraft(changeBasicCreationRoute(draft, patch));
  }
  function reveal() {
    if (draft)
      update({
        revealed: Array.from(new Set([...draft.revealed, draft.step])),
      });
  }
  async function confirm() {
    if (
      !draft ||
      !preview ||
      locked ||
      creating.current ||
      !basicCreationCanContinue(draft, preview)
    )
      return;
    creating.current = true;
    try {
      await state.submit(
        {
          action: "create",
          operationId: draft.operationId,
          input: preview.input,
        },
        draft.operationId,
        "Personaje creado",
      );
      const current = await state.load();
      if (
        current.profile.operations.some(
          (o) => o.id === draft.operationId && o.kind === "creation",
        )
      )
        finish();
    } catch {
      setError(
        "No se pudo recuperar la confirmación. Consultá el guardado pendiente antes de volver a intentar.",
      );
    } finally {
      creating.current = false;
    }
  }
  const result = preview?.result,
    city = catalog.cities.find((c) => c.id === result?.route.cityId),
    origin = catalog.socialOrigins.find(
      (o) => o.id === result?.route.socialOriginId,
    ),
    archetype = catalog.archetypes.find(
      (a) => a.id === result?.route.archetypeId,
    );
  const shown = !!draft?.revealed.includes(draft.step),
    needsSex =
      !!city &&
      catalog.socialOrigins.some((o) => o.cityId === city.id && o.sex !== null);
  return (
    <div className="pt-basic-wizard">
      <a
        className="pt-back"
        href="/playtest"
        onClick={(event) => {
          if (dirty && !allowLeave.current) {
            event.preventDefault();
            setLeaving(true);
          }
        }}
      >
        ← Volver a Home
      </a>
      <div className="pt-page-heading">
        <h1>Crear personaje</h1>
        {draft && (
          <p>
            Paso {draft.step + 1} de 7 · {basicCreationSteps[draft.step]}
          </p>
        )}
      </div>
      <ProfileFeedback state={state} />
      {error && (
        <p role="alert" className="pt-error">
          {error}
        </p>
      )}
      {storageError && (
        <p role="alert" className="pt-error">
          {storageError}
        </p>
      )}
      {!state.data && !state.loading && (
        <button onClick={() => void state.load().catch(() => {})}>
          Reintentar carga
        </button>
      )}
      {profile?.activeEncounterId ? (
        <p className="pt-notice">
          Concluí o abandoná tu encuentro antes de crear otro personaje. Tu
          borrador se conserva.
        </p>
      ) : !draft && profile && error ? (
        <button
          onClick={() => {
            setDraft(
              newBasicCreationDraft(
                profile.id,
                crypto.randomUUID(),
                crypto.randomUUID(),
              ),
            );
            setError("");
          }}
        >
          Descartar borrador incompatible e iniciar otro
        </button>
      ) : null}
      {draft && preview && result && !profile?.activeEncounterId && (
        <>
          <ol className="pt-wizard-progress" aria-label="Pasos de creación">
            {basicCreationSteps.map((label, index) => (
              <li key={label}>
                <button
                  aria-current={draft.step === index ? "step" : undefined}
                  disabled={
                    locked ||
                    (index > draft.step &&
                      !(index < 6
                        ? draft.revealed.includes(index)
                        : draft.revealed.includes(5) &&
                          result.status === "complete"))
                  }
                  onClick={() => update({ step: index })}
                >
                  {index + 1}. {label}
                </button>
              </li>
            ))}
          </ol>
          <fieldset className="pt-wizard-body" disabled={locked}>
            <legend className="pt-sr-only">
              {basicCreationSteps[draft.step]}
            </legend>
            <h2 ref={heading} tabIndex={-1}>
              {basicCreationSteps[draft.step]}
            </h2>
            {draft.step === 0 && (
              <>
                <p>
                  Elegí una procedencia desarrollada o dejá que las tablas
                  determinen el lugar de origen.
                </p>
                <CreationCards
                  legend="Ruta de procedencia"
                  rows={[
                    {
                      id: "assisted",
                      label: "Elegir procedencia",
                      description:
                        "Elegí una localidad. Origen y Arquetipo se determinan por sus tablas.",
                    },
                    {
                      id: "world",
                      label: "Sorteo mundial",
                      description:
                        "Respeta todas las rutas; algunas todavía están pendientes de desarrollo.",
                    },
                  ]}
                  value={draft.input.mode}
                  onChange={(mode) =>
                    route({ mode: mode as "world" | "assisted" })
                  }
                />
                {draft.input.mode === "assisted" && (
                  <CreationCards
                    legend="Localidad"
                    rows={catalog.cities
                      .filter((c) =>
                        catalog.coverage.completeCityIds.includes(c.id),
                      )
                      .map((c) => ({
                        id: c.id,
                        label: c.label,
                        description: c.description,
                      }))}
                    value={draft.input.cityId}
                    onChange={(cityId) => route({ cityId })}
                  />
                )}
                <button
                  disabled={
                    shown ||
                    (draft.input.mode === "assisted" && !draft.input.cityId)
                  }
                  onClick={reveal}
                >
                  {draft.input.mode === "world"
                    ? "Determinar procedencia"
                    : "Elegir procedencia"}
                </button>
                {shown && (
                  <section className="pt-card pt-step-result">
                    <h3>
                      {city?.label ??
                        catalog.areas.find((a) => a.id === result.route.areaId)
                          ?.label ??
                        "Procedencia pendiente"}
                    </h3>
                    {city?.description && <p>{city.description}</p>}
                    {!city ||
                    !catalog.coverage.completeCityIds.includes(city.id) ? (
                      <>
                        <p>{result.pending.join(". ")}</p>
                        <button onClick={() => route({ mode: "assisted" })}>
                          Elegir una localidad desarrollada
                        </button>
                      </>
                    ) : null}
                  </section>
                )}
              </>
            )}
            {draft.step === 1 && (
              <>
                <p>
                  {city?.label}. Determiná tu posición dentro de esta comunidad.
                </p>
                {needsSex && (
                  <CreationCards
                    legend="Sexo requerido por la tabla de origen"
                    rows={[
                      { id: "female", label: "Mujer" },
                      { id: "male", label: "Hombre" },
                    ]}
                    value={draft.input.sex}
                    onChange={(sex) => route({ sex: sex as "female" | "male" })}
                  />
                )}
                <button
                  disabled={shown || (needsSex && !draft.input.sex)}
                  onClick={reveal}
                >
                  Determinar origen social
                </button>
                {needsSex && !draft.input.sex && (
                  <p className="pt-muted">
                    La tabla de High Aerie requiere esta elección antes de
                    determinar el origen.
                  </p>
                )}
                {shown && origin && (
                  <section className="pt-card pt-step-result">
                    <h3>{origin.label}</h3>
                    <p>{origin.description}</p>
                    <BasicAttributes result={result} showValues={false} />
                    {result.traits.includes("ceguera_congenita") && (
                      <p>Ceguera congénita y lectura táctil según la fuente.</p>
                    )}
                  </section>
                )}
              </>
            )}
            {draft.step === 2 && (
              <>
                <p>
                  El Arquetipo se determina con la tabla correspondiente a tu
                  origen social.
                </p>
                <button disabled={shown} onClick={reveal}>
                  Determinar Arquetipo
                </button>
                {shown && archetype && (
                  <section className="pt-card pt-step-result">
                    <h3>{archetype.label}</h3>
                    <p>{archetype.rulesText.split("\n")[0]}</p>
                    {result.traits.includes("seer") && (
                      <p>Tu personaje es Seer.</p>
                    )}
                    {[
                      "praetorian_watchman",
                      "investigator_judge",
                      "chaperone_de_seers",
                    ]
                      .filter((t) => result.traits.includes(t))
                      .map((t) => (
                        <p key={t}>
                          Asignación:{" "}
                          {
                            (
                              {
                                praetorian_watchman: "Praetorian Watchman",
                                investigator_judge: "Investigator Judge",
                                chaperone_de_seers: "Chaperone de Seers",
                              } as Record<string, string>
                            )[t]
                          }
                          .
                        </p>
                      ))}
                    <details>
                      <summary>Leer el Arquetipo completo</summary>
                      <p className="pt-source-text">{archetype.rulesText}</p>
                    </details>
                  </section>
                )}
              </>
            )}
            {draft.step === 3 && (
              <>
                <p>
                  Los Atributos siguen las categorías de tu origen. Se conservan
                  al volver atrás.
                </p>
                <button disabled={shown} onClick={reveal}>
                  Generar Atributos
                </button>
                <BasicAttributes result={result} showValues={shown} />
              </>
            )}
            {draft.step === 4 && (
              <>
                <p>
                  Las habilidades de origen y Arquetipo ya tienen su
                  Entrenamiento reglamentario. Completá únicamente las
                  elecciones concedidas.
                </p>
                <button disabled={shown} onClick={reveal}>
                  Generar habilidades
                </button>
                {shown && (
                  <>
                    <details className="pt-notice">
                      <summary>Entrenada y Memoria</summary>
                      <p>
                        Entrenada requiere aprendizaje: normalmente no puede
                        utilizarse con Entrenamiento 0.
                      </p>
                      <p>
                        Memoria conserva el Entrenamiento cuando un Soñador
                        cambia de cuerpo; la Capacidad se recalcula con el
                        Atributo del cuerpo actual.
                      </p>
                    </details>
                    <BasicSkillChoices
                      draft={draft}
                      preview={preview}
                      onDecisions={(decisions) =>
                        update({
                          decisions,
                          revealed: draft.revealed.filter((s) => s < 5),
                        })
                      }
                    />
                    <BasicSkills result={result} />
                    {result.status !== "complete" && (
                      <p className="pt-notice">
                        Completá las especializaciones y los contadores de
                        elecciones para continuar. Entrenada y Memoria
                        identifican las propiedades de cada habilidad.
                      </p>
                    )}
                  </>
                )}
              </>
            )}
            {draft.step === 5 && (
              <>
                <p>
                  Estas son tus posesiones de origen. Una valoración comercial
                  no es dinero disponible.
                </p>
                <button disabled={shown} onClick={reveal}>
                  Ver posesiones iniciales
                </button>
                {shown && <BasicPossessions result={result} />}
              </>
            )}
            {draft.step === 6 && (
              <>
                <label className="pt-character-name">
                  Nombre del personaje
                  <input
                    required
                    maxLength={120}
                    autoComplete="off"
                    value={draft.input.name}
                    onChange={(e) =>
                      update({ input: { name: e.target.value } })
                    }
                  />
                </label>
                {!draft.input.name.trim() && (
                  <p className="pt-muted">
                    Elegí un nombre para confirmar la ficha.
                  </p>
                )}
                <section className="pt-card">
                  <h3>
                    {archetype?.label} · {city?.label} · {origin?.label}
                  </h3>
                  <p>
                    {result.traits.includes("seer") ? "Seer. " : ""}Cristales
                    iniciales: 10 pequeños · 0 medianos · 0 grandes.
                  </p>
                </section>
                <BasicAttributes result={result} />
                <details>
                  <summary>Revisar habilidades</summary>
                  <BasicSkills result={result} />
                </details>
                <details>
                  <summary>Revisar posesiones</summary>
                  <BasicPossessions result={result} />
                </details>
              </>
            )}
          </fieldset>
          <footer className="pt-wizard-footer">
            <button
              disabled={draft.step === 0 || locked}
              onClick={() => update({ step: draft.step - 1 })}
            >
              Anterior
            </button>
            {draft.step < 6 ? (
              <button
                disabled={locked || !basicCreationCanContinue(draft, preview)}
                onClick={() => update({ step: draft.step + 1 })}
              >
                Continuar
              </button>
            ) : (
              <button
                disabled={locked || !basicCreationCanContinue(draft, preview)}
                onClick={() => void confirm()}
              >
                {state.busy ? "Guardando personaje…" : "Crear personaje"}
              </button>
            )}
          </footer>
        </>
      )}
      {routePatch && draft && (
        <CombatDialog
          title="Cambiar elección de origen"
          onClose={() => setRoutePatch(null)}
        >
          <p>
            Se actualizarán los pasos que dependen de esta elección. Volver
            atrás conserva las tiradas; no concede recursos.
          </p>
          <button onClick={() => setRoutePatch(null)}>
            Conservar elección
          </button>
          <button
            onClick={() => {
              setDraft(changeBasicCreationRoute(draft, routePatch));
              setRoutePatch(null);
            }}
          >
            Cambiar y actualizar pasos
          </button>
        </CombatDialog>
      )}
      {leaving && (
        <CombatDialog
          title="Salir de la creación"
          onClose={() => setLeaving(false)}
        >
          <p>
            Tu personaje todavía no fue confirmado. Podés conservar el borrador
            y continuar después; tu personaje activo no cambia.
          </p>
          <button onClick={() => setLeaving(false)}>Seguir creando</button>
          <button
            onClick={() => {
              allowLeave.current = true;
              window.location.assign(home());
            }}
          >
            Conservar borrador y volver a Home
          </button>
        </CombatDialog>
      )}
    </div>
  );
}
