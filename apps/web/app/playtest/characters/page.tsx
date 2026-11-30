"use client";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
export default function CharactersPage() {
  const state = usePlaytestProfile(),
    p = state.data?.profile;
  async function select(characterId: string) {
    if (!p) return;
    const operationId = crypto.randomUUID();
    await state.submit(
      {
        action: "select",
        operationId,
        characterId,
        expectedRevision: p.revision,
      },
      operationId,
      "Personaje activo actualizado",
    );
  }
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <h1>Tus personajes</h1>
      <ProfileFeedback state={state} />
      {p?.activeEncounterId && (
        <p className="pt-notice">
          Concluí o abandoná tu encuentro antes de cambiar de personaje.
        </p>
      )}
      <div className="pt-character-list">
        {p?.characters.map((c) => (
          <article className="pt-card" key={c.id}>
            <div>
              <p className="pt-eyebrow">
                {c.id === p.activeCharacterId ? "Personaje activo" : "Guardado"}
              </p>
              <h2>{c.name}</h2>
              <p>
                {catalog.archetypes.find((a) => a.id === c.source.archetypeId)
                  ?.label ?? c.source.archetypeId}{" "}
                ·{" "}
                {catalog.cities.find((a) => a.id === c.source.cityId)?.label ??
                  c.source.cityId}
              </p>
              <p className="pt-muted">
                Creado el{" "}
                {new Date(c.createdAt).toLocaleDateString("es-AR", {
                  timeZone: "America/Buenos_Aires",
                })}{" "}
                · {c.rulesVersion}
              </p>
            </div>
            {c.id !== p.activeCharacterId && (
              <button
                aria-label={"Usar este personaje: " + c.name}
                disabled={
                  !!p.activeEncounterId || state.busy || !!state.pending
                }
                onClick={() => void select(c.id)}
              >
                Usar este personaje
              </button>
            )}
          </article>
        ))}
      </div>
      {p?.characters.length === 0 && <p>Todavía no guardaste personajes.</p>}
      {p && !p.activeEncounterId && (
        <a className="pt-primary" href="/playtest/create">
          Crear personaje nuevo
        </a>
      )}
    </>
  );
}
