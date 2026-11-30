"use client";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import { playtestLevels } from "../../../../../packages/engine/src/playtest-encounters.ts";
export default function ColiseumPage() {
  const state = usePlaytestProfile(),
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
      <p className="pt-notice">
        El selector y la presentación de combate se completan en la etapa11. Los
        niveles conservan su estado real; esta vista no inicia encuentros.
      </p>
      {c && data ? (
        <div className="pt-shop-grid">
          {playtestLevels(c, data.levels).map((l) => (
            <article className="pt-card" key={l.id}>
              <h2>{l.label}</h2>
              <p>
                {l.status === "pending"
                  ? "Composición pendiente"
                  : l.completed
                    ? "Completado"
                    : l.unlocked
                      ? "Desbloqueado · ensayo"
                      : "Bloqueado"}
              </p>
              <p className="pt-muted">{l.notes}</p>
            </article>
          ))}
        </div>
      ) : (
        !state.loading &&
        data && <p>Elegí un personaje para ver sus desafíos.</p>
      )}
    </>
  );
}
