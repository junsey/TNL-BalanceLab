"use client";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
const attributes = {
  strength: "Fuerza",
  dexterity: "Destreza",
  perception: "Percepción",
  will: "Voluntad",
  knowledge: "Conocimiento",
  presence: "Presencia",
} as const;
export default function CharacterPage() {
  const state = usePlaytestProfile(),
    c = state.data?.characters.find(
      (c) => c.id === state.data!.profile.activeCharacterId,
    );
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <h1>{c?.name ?? "Ficha de personaje"}</h1>
      <ProfileFeedback state={state} />
      {!state.loading && state.data && !c && (
        <p>Elegí un personaje guardado para ver su ficha.</p>
      )}
      {c && (
        <>
          <p>
            {
              catalog.archetypes.find((a) => a.id === c.source.archetypeId)
                ?.label
            }{" "}
            · {catalog.cities.find((a) => a.id === c.source.cityId)?.label} ·{" "}
            {
              catalog.socialOrigins.find(
                (a) => a.id === c.source.socialOriginId,
              )?.label
            }
            {c.progression.isSeer ? " · Seer" : ""}
          </p>
          <section className="pt-card">
            <h2>Reservas y recursos</h2>
            <p>
              Salud {c.resources.health} / {c.resources.healthMax} · Vigor{" "}
              {c.resources.vigor} / {c.resources.vigorMax} · Salud Mental{" "}
              {c.resources.mentalHealth} / {c.resources.mentalHealthMax}
            </p>
            <p>
              Fichas doradas: {c.goldTokens}. Cristales:{" "}
              {c.progression.crystals.small} pequeños ·{" "}
              {c.progression.crystals.medium} medianos ·{" "}
              {c.progression.crystals.large} grandes.
            </p>
            <p className="pt-muted">
              Resistencia natural humana: pendiente de regla. El encuentro usa
              el perfil autorizado de ensayo con Resistencia4, sin modificar
              esta ficha.
            </p>
          </section>
          {Object.entries(attributes).map(([key, label]) => (
            <section className="pt-card pt-attribute-section" key={key}>
              <div className="pt-page-heading">
                <h2>{label}</h2>
                <p>
                  Valor{" "}
                  {c.progression.attributes[key as keyof typeof attributes]} ·
                  Bonificación +{c.bonuses[key]}
                </p>
              </div>
              <div className="pt-skill-list">
                {c.skills
                  .filter((s) => s.attribute === key)
                  .map((s) => (
                    <div className="pt-skill-row" key={s.id}>
                      <div>
                        <strong>{s.label}</strong>
                        {s.seer && (
                          <span className="pt-muted"> · Facultad</span>
                        )}
                        {s.trained && s.training === 0 && (
                          <p className="pt-muted">
                            {s.catalogId.startsWith("dominio")
                              ? "Sin aprender · arma utilizable con Dominio0"
                              : "Sin aprender · requiere Aprender antes de usar"}
                          </p>
                        )}
                      </div>
                      <span>Entrenamiento {s.training}</span>
                      <span>
                        Capacidad {s.normal}% · {s.half}% · {s.quarter}%
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          ))}
          <section className="pt-card pt-attribute-section">
            <h2>Rasgos</h2>
            {c.source.traits.length ? (
              <ul>
                {c.source.traits.map((t) => (
                  <li key={t}>
                    {(
                      {
                        seer: "Seer",
                        veteran: "Veterano",
                        ceguera_congenita: "Ceguera congénita",
                        praetorian_watchman: "Praetorian Watchman",
                      } as Record<string, string>
                    )[t] ?? t.replaceAll("_", " ")}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Sin rasgos adicionales.</p>
            )}
            <h2>Posesiones</h2>
            <ul>
              {c.inventory.map((i) => (
                <li key={i.id}>
                  {i.label} ×{i.quantity}
                  {Object.values(c.equipment).includes(i.id)
                    ? " · Equipado"
                    : ""}
                </li>
              ))}
            </ul>
          </section>
          <div className="pt-actions">
            <a className="pt-link-button" href="/playtest/level-up">
              Mejorar personaje
            </a>
            <a className="pt-link-button" href="/playtest/equipment">
              Equipamiento
            </a>
          </div>
        </>
      )}
    </>
  );
}
