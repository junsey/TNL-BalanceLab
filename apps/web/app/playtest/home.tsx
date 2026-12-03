"use client";
import { useState } from "react";
import { usePlaytestProfile } from "./use-profile";
import { usePlaytestStart } from "./use-start";
import { ProfileFeedback } from "./common";
import { playtestFeatures } from "./features";
import { currentCreationCatalogData as catalog } from "../../../../packages/fixtures/src/current-creation-catalog.ts";
export function PlaytestHome() {
  const state = usePlaytestProfile(),
    [abandon, setAbandon] = useState(false),
    data = state.data;
  const start = usePlaytestStart(state);
  const character = data?.characters.find(
    (c) => c.id === data.profile.activeCharacterId,
  );
  const encounter = data?.profile.encounters.find(
    (e) => e.id === data.profile.activeEncounterId,
  );
  const locked = state.busy || !!state.pending;
  async function abandonEncounter() {
    if (!encounter) return;
    const operationId = crypto.randomUUID();
    await state.submit(
      {
        action: "abandon",
        request: {
          operationId,
          encounterId: encounter.id,
          expectedRevision: encounter.revision,
          confirmed: true,
        },
      },
      operationId,
      "Encuentro abandonado. Recursos de ensayo restituidos.",
    );
    setAbandon(false);
  }
  return (
    <>
      <ProfileFeedback state={state} />
      {!data && !state.loading && (
        <button onClick={() => void state.load().catch(() => {})}>
          Reintentar carga
        </button>
      )}
      {data && !character && (
        <section className="pt-empty pt-card">
          <p className="pt-eyebrow">Tu próxima expedición</p>
          <h1>Crea tu personaje</h1>
          <p>
            Elegí su procedencia y descubrí el origen y el arquetipo de quien se
            adentra en The Night Land.
          </p>
          <a className="pt-primary" href="/playtest/create">
            Crear personaje
          </a>
          {data.profile.characters.length > 0 && (
            <a className="pt-link-button" href="/playtest/characters">
              Elegir personaje guardado
            </a>
          )}
        </section>
      )}
      {character && (
        <>
          <div
            className="pt-balances"
            role="region"
            aria-label="Recursos del personaje"
          >
            <div>
              <span>◇ Cristales pequeños</span>
              <strong>{character.progression.crystals.small}</strong>
            </div>
            <div>
              <span>◇ Cristales medianos</span>
              <strong>{character.progression.crystals.medium}</strong>
            </div>
            <div>
              <span>◇ Cristales grandes</span>
              <strong>{character.progression.crystals.large}</strong>
            </div>
            <div className="pt-gold">
              <span>◉ Fichas doradas</span>
              <strong>{character.goldTokens}</strong>
            </div>
          </div>
          <section className="pt-card pt-active-character">
            <p className="pt-eyebrow">
              Personaje activo{character.progression.isSeer ? " · Seer" : ""}
            </p>
            <h1>{character.name}</h1>
            <p>
              {catalog.archetypes.find(
                (a) => a.id === character.source.archetypeId,
              )?.label ?? character.source.archetypeId}{" "}
              ·{" "}
              {catalog.cities.find((c) => c.id === character.source.cityId)
                ?.label ?? character.source.cityId}{" "}
              ·{" "}
              {catalog.socialOrigins.find(
                (o) => o.id === character.source.socialOriginId,
              )?.label ?? character.source.socialOriginId}
            </p>
            <div className="pt-reserves">
              <div>
                <span>Salud</span>
                <strong>
                  {character.resources.health} / {character.resources.healthMax}
                </strong>
              </div>
              <div>
                <span>Vigor</span>
                <strong>
                  {character.resources.vigor} / {character.resources.vigorMax}
                </strong>
              </div>
              <div>
                <span>Salud Mental</span>
                <strong>
                  {character.resources.mentalHealth} /{" "}
                  {character.resources.mentalHealthMax}
                </strong>
              </div>
            </div>
            <div className="pt-actions">
              <a className="pt-link-button" href="/playtest/character">
                Ver ficha
              </a>
              {encounter ? (
                <>
                  <span className="pt-disabled">Mejorar personaje</span>
                  <span className="pt-disabled">Equipamiento</span>
                </>
              ) : (
                <>
                  <a className="pt-link-button" href="/playtest/level-up">
                    Mejorar personaje
                  </a>
                  <a className="pt-link-button" href="/playtest/equipment">
                    Equipamiento
                  </a>
                </>
              )}
            </div>
            {!encounter && (
              <div className="pt-secondary">
                <a href="/playtest/characters">Cambiar personaje</a>
                <a href="/playtest/create">Crear personaje nuevo</a>
              </div>
            )}
          </section>
          {encounter && (
            <section className="pt-notice" aria-label="Encuentro activo">
              <h2>Tenés un encuentro en curso</h2>
              <p>
                Tu estado está guardado. Continuá el combate o abandonalo para
                volver al descanso de ensayo.
              </p>
              <div className="pt-actions">
                <a
                  className="pt-primary"
                  href={"/playtest/combat/" + encounter.id}
                >
                  Continuar combate
                </a>
                <button disabled={locked} onClick={() => setAbandon(true)}>
                  Abandonar combate
                </button>
              </div>
              {abandon && (
                <div
                  className="pt-card"
                  role="group"
                  aria-label="Confirmar abandono"
                >
                  <p>
                    ¿Abandonar este encuentro? Se conservará el resultado como
                    abandono y no desbloqueará niveles.
                  </p>
                  <div className="pt-actions">
                    <button disabled={locked} onClick={() => setAbandon(false)}>
                      Seguir en combate
                    </button>
                    <button
                      disabled={locked}
                      onClick={() => void abandonEncounter()}
                    >
                      Confirmar abandono
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          <div className="pt-activities">
            <section className="pt-card">
              <p className="pt-eyebrow">Una incursión</p>
              <h2>Combate aleatorio</h2>
              <p>Un encuentro de ensayo con tu personaje y su equipo.</p>
              <button
                className="pt-primary"
                disabled={locked || !!encounter || !playtestFeatures.combat}
                aria-describedby="random-availability"
                onClick={() => void start("random", null).catch(() => {})}
              >
                {state.busy ? "Preparando encuentro…" : "Combate aleatorio"}
              </button>
              <p
                className="pt-muted pt-random-availability"
                id="random-availability"
              >
                {encounter
                  ? "Concluí tu encuentro actual para comenzar otro."
                  : playtestFeatures.combat
                    ? "Encuentro de ensayo con modelos compatibles y recompensa por victoria. Si falta un arma, gestioná Equipamiento."
                    : "La presentación de combate se conecta en la etapa11. Tu ficha y equipo ya se conservan."}
              </p>
            </section>
            <section className="pt-card">
              <p className="pt-eyebrow">Cinco desafíos</p>
              <h2>Coliseo</h2>
              <p>Superá desafíos y conservá el progreso de este personaje.</p>
              {encounter ? (
                <span className="pt-disabled">Coliseo · encuentro activo</span>
              ) : (
                <a className="pt-primary" href="/playtest/coliseum">
                  Entrar al Coliseo
                </a>
              )}
            </section>
          </div>
          <a className="pt-card pt-shop-entry" href="/playtest/shop">
            <div>
              <p className="pt-eyebrow">Prepará tu equipo</p>
              <h2>Tienda</h2>
              <p>Comprá o vendé armas, armaduras, escudos y consumibles.</p>
            </div>
            <span aria-hidden="true">→</span>
          </a>
        </>
      )}
    </>
  );
}
