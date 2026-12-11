"use client";
import { usePlaytestProfile } from "../use-profile";
import { usePlaytestStart } from "../use-start";
import { ProfileFeedback } from "../common";
import { playtestLevels } from "../../../../../packages/engine/src/playtest-encounters.ts";
export function ColiseumSelector() {
  const state = usePlaytestProfile(),
    start = usePlaytestStart(state),
    data = state.data,
    c = data?.profile.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    );
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <h1>Coliseo</h1>
      <ProfileFeedback state={state} />
      {c && data ? (
        <>
          <h2>{c.name}</h2>
          <p>{c.completedLevels.length} de 5 niveles superados</p>
          <progress
            value={c.completedLevels.length}
            max={5}
            aria-label="Progreso del Coliseo"
          />
          <p className="pt-notice">
            Composiciones de ensayo. Los niveles sin configuración aprobada
            permanecen pendientes. Cada nivel premia solo su primera victoria
            por personaje; podés repetirlo para practicar.
          </p>
          {data.profile.activeEncounterId && (
            <a
              className="pt-primary"
              href={"/playtest/combat/" + data.profile.activeEncounterId}
            >
              Continuar combate
            </a>
          )}
          <div className="pt-shop-grid pt-levels">
            {playtestLevels(c, data.levels).map((l) => (
              <article className="pt-card" key={l.id}>
                <p className="pt-eyebrow">Dificultad ordinal {l.order} / 5</p>
                <h2>{l.label}</h2>
                {l.waveCount && (
                  <p>
                    {l.waveCount} oleadas · Vigor se recupera entre combates
                  </p>
                )}
                <p>
                  Desbloquea compra de{" "}
                  {
                    [
                      "armadura avanzada",
                      "Diskos",
                      "Aliento de Dragón",
                      "exoesqueleto",
                      "Bobina Eléctrica",
                    ][l.id - 1]
                  }
                  .
                </p>
                {l.completed && <p>Repetición sin recompensas.</p>}
                <strong>
                  {l.status === "pending"
                    ? "Configuración pendiente"
                    : l.completed
                      ? "Superado"
                      : l.unlocked
                        ? "Disponible"
                        : "🔒 Bloqueado"}
                </strong>
                {!l.unlocked && <p>Superá el nivel anterior.</p>}
                <p className="pt-muted">{l.notes}</p>
                <button
                  disabled={
                    !l.unlocked ||
                    l.status === "pending" ||
                    !!data.profile.activeEncounterId ||
                    state.busy ||
                    !!state.pending
                  }
                  onClick={() => void start("coliseum", l.id).catch(() => {})}
                >
                  {state.busy
                    ? "Preparando encuentro…"
                    : l.completed
                      ? "Repetir"
                      : "Comenzar"}
                </button>
              </article>
            ))}
          </div>
        </>
      ) : (
        !state.loading &&
        data && <p>Elegí un personaje para ver sus desafíos.</p>
      )}
    </>
  );
}
