"use client";
import { useState } from "react";
import { CreationCards } from "../../creation-route-steps";
import { creationAttributeNames } from "../../creation-training";
import { currentCreationCatalogData as catalog } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import {
  attributeBonus,
  currentAttributeGeneration,
} from "../../../../../packages/engine/src/current-rules.ts";
import {
  basicCreationAttributeRoll,
  type BasicCreationDraft,
  basicCreationPreview,
  basicChoiceGroupLabel,
} from "../../../lib/playtest-creation-wizard";
import type { CurrentCreationResult } from "../../../../../packages/engine/src/current-creation.ts";
import { currentCreationPossessionView } from "../../../../../packages/engine/src/current-creation.ts";
export { CreationCards, creationAttributeNames };
const categories = {
  very_favored: "Muy favorecido",
  favored: "Favorecido",
  normal: "Normal",
  harmed: "Perjudicado",
  very_harmed: "Muy perjudicado",
};
export function BasicAttributes({
  result,
  showValues = true,
}: {
  result: CurrentCreationResult;
  showValues?: boolean;
}) {
  const origin = catalog.socialOrigins.find(
    (o) => o.id === result.route.socialOriginId,
  );
  return (
    <>
      <div className="pt-attribute-rolls">
        {Object.entries(creationAttributeNames).map(([key, label]) => {
          const raw =
              result.attributes[key as keyof typeof creationAttributeNames],
            roll = basicCreationAttributeRoll(result, key),
            category =
              origin?.attributeCategories[
                key as keyof typeof creationAttributeNames
              ] ?? "normal";
          return (
            <article className="pt-card" key={key}>
              <h3>{label}</h3>
              <p className="pt-muted">
                {categories[category as keyof typeof categories]} ·{" "}
                {currentAttributeGeneration[
                  category as keyof typeof currentAttributeGeneration
                ].formula.toUpperCase()}
              </p>
              {showValues && raw !== undefined && roll && (
                <>
                  <p>
                    Dados: {roll.faces.join(" + ")} · total {roll.total}
                  </p>
                  <strong>
                    Valor {raw} · Bonificación +{attributeBonus(raw)}
                  </strong>
                </>
              )}
            </article>
          );
        })}
      </div>
      {showValues && result.reserves && (
        <p className="pt-notice">
          Salud {result.reserves.healthMax} · Salud Mental{" "}
          {result.reserves.mentalHealthMax} · Vigor {result.reserves.vigorMax}.
          Resistencia natural pendiente; se conserva el perfil autorizado de
          ensayo aparte.
        </p>
      )}
    </>
  );
}
export function BasicSkillChoices({
  draft,
  preview,
  onDecisions,
}: {
  draft: BasicCreationDraft;
  preview: ReturnType<typeof basicCreationPreview>;
  onDecisions: (value: BasicCreationDraft["decisions"]) => void;
}) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  return (
    <>
      {preview.groups.map((group) => {
        if (
          group.key.startsWith("archetype:") ||
          group.key.startsWith("additional:")
        )
          return (
            <label className="pt-card pt-choice-group" key={group.key}>
              {group.label}
              <input
                aria-label={group.label}
                maxLength={120}
                value={draft.decisions.specializations[group.key] ?? ""}
                onChange={(e) => {
                  onDecisions({
                    ...draft.decisions,
                    specializations: {
                      ...draft.decisions.specializations,
                      [group.key]: e.target.value,
                    },
                  });
                }}
              />
              <span className="pt-muted">
                Elegí una especialización concreta y diferente de las ya
                concedidas.
              </span>
            </label>
          );
        const key = group.key as
            "originFaculties" | "archetypeFaculties" | "additionalSkills",
          selected = draft.decisions[key],
          options = Array.from(new Set([...group.options, ...selected]));
        const additional = key === "additionalSkills";
        const formula = catalog.archetypes.find(
          (a) => a.id === preview.result.route.archetypeId,
        )?.additionalSkills?.formula;
        const visible = options.filter((id) => {
          const s = catalog.skills.find((s) => s.id === id);
          return (
            !additional ||
            (!!s &&
              s.label
                .toLocaleLowerCase("es")
                .includes(query.trim().toLocaleLowerCase("es")) &&
              (filter === "all" ||
                (filter === "general" && !s.trained) ||
                (filter === "trained" && s.trained) ||
                (filter === "domains" && s.id.startsWith("dominio_"))))
          );
        });
        const renderOption = (id: string) => {
          const skill = catalog.skills.find((s) => s.id === id);
          return (
            <label key={id}>
              <input
                aria-label={skill?.label ?? "Opción no disponible"}
                type="checkbox"
                checked={selected.includes(id)}
                disabled={
                  !selected.includes(id) &&
                  (selected.length >= group.count ||
                    !group.options.includes(id))
                }
                onChange={(e) => {
                  const specializations = {
                    ...draft.decisions.specializations,
                  };
                  if (additional && !e.target.checked)
                    delete specializations["additional:" + id];
                  onDecisions({
                    ...draft.decisions,
                    specializations,
                    [key]: e.target.checked
                      ? [...selected, id]
                      : selected.filter((value) => value !== id),
                  });
                }}
              />
              <span>
                <strong>{skill?.label ?? "Opción no disponible"}</strong>
                {skill && (
                  <small>
                    {creationAttributeNames[skill.attribute]}
                    {skill.trained ? " · Entrenada" : " · General"}
                    {skill.id.startsWith("dominio_") ? " · Dominio" : ""}
                    {skill.memory ? " · Memoria" : ""}
                    {skill.seer ? " · Facultad" : ""}
                    {additional && formula ? " · " + formula.toUpperCase() : ""}
                  </small>
                )}
              </span>
            </label>
          );
        };
        return (
          <fieldset className="pt-card pt-choice-group" key={group.key}>
            <legend>{basicChoiceGroupLabel(group)}</legend>
            <p role="status">
              Elegidas {selected.length} de {group.count}
            </p>
            {additional && (
              <>
                <p>
                  Podés elegir Generales, Entrenadas y Dominios. Las Facultades
                  conservan su elección específica para Seers. Las
                  especializaciones deben ser distintas de las ya otorgadas.
                </p>
                <div className="pt-toolbar">
                  <label>
                    Buscar habilidad
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <label>
                    Tipo de habilidad
                    <select
                      aria-label="Tipo de habilidad"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="all">Todas</option>
                      <option value="general">Generales</option>
                      <option value="trained">Entrenadas</option>
                      <option value="domains">Dominios</option>
                    </select>
                  </label>
                </div>
                {selected.length > 0 && (
                  <p>
                    Seleccionadas:{" "}
                    {selected
                      .map(
                        (id) =>
                          catalog.skills.find((s) => s.id === id)?.label ?? id,
                      )
                      .join(" · ")}
                  </p>
                )}
              </>
            )}
            <div className="pt-choice-options">
              {additional
                ? Object.entries(creationAttributeNames).map(
                    ([attribute, label]) => {
                      const ids = visible.filter(
                        (id) =>
                          catalog.skills.find((s) => s.id === id)?.attribute ===
                          attribute,
                      );
                      return ids.length ? (
                        <section
                          className="pt-skill-choice-attribute"
                          key={attribute}
                        >
                          <h3>{label}</h3>
                          {ids.map(renderOption)}
                        </section>
                      ) : null;
                    },
                  )
                : visible.map(renderOption)}
            </div>
            {additional && !visible.length && (
              <p>No hay habilidades que coincidan con el filtro.</p>
            )}
          </fieldset>
        );
      })}
      {preview.problems.map((problem) => (
        <p role="alert" className="pt-error" key={problem}>
          {problem}
        </p>
      ))}
    </>
  );
}
export function BasicSkills({ result }: { result: CurrentCreationResult }) {
  return (
    <>
      {Object.entries(creationAttributeNames).map(([key, label]) => {
        const skills = result.skills.filter((s) => s.attribute === key);
        return skills.length ? (
          <section className="pt-card pt-attribute-section" key={key}>
            <h3>{label}</h3>
            {skills.map((skill) => {
              const definition = catalog.skills.find(
                  (s) => s.id === skill.catalogId,
                )!,
                rolls = result.timeline.filter(
                  (r) =>
                    r.key.startsWith("training:") &&
                    r.key.endsWith(":" + skill.id),
                );
              return (
                <div className="pt-basic-skill" key={skill.id}>
                  <strong>{skill.label}</strong>
                  <span>
                    Entrenamiento {skill.training} · Capacidad {skill.normal}%
                  </span>
                  <small>
                    {definition.trained ? "Entrenada" : "General"}
                    {definition.memory ? " · Memoria" : ""}
                    {definition.seer ? " · Facultad" : ""}
                  </small>
                  {rolls.length > 0 && (
                    <details>
                      <summary>Dados del entrenamiento</summary>
                      {rolls.map((r) => (
                        <p key={r.key}>
                          {r.formula.toUpperCase()}: {r.faces.join(" + ")} →{" "}
                          {r.total}
                          {r.fixedMaximum
                            ? " · Primer dado al máximo por Veterano"
                            : ""}
                        </p>
                      ))}
                    </details>
                  )}
                </div>
              );
            })}
          </section>
        ) : null;
      })}
    </>
  );
}
export function BasicPossessions({
  result,
}: {
  result: CurrentCreationResult;
}) {
  return (
    <>
      <ul className="pt-possessions">
        {currentCreationPossessionView(result).map((p, index) => (
          <li key={index}>
            <strong>{p.text}</strong>
            {p.rolls.map((r, i) => (
              <p key={i}>
                {r.expression.toUpperCase()} → {r.total}
                {r.multiplier !== 1
                  ? ` × ${r.multiplier.toLocaleString("es-AR")} = ${r.value.toLocaleString("es-AR")} (valor comercial, no dinero líquido)`
                  : ""}
              </p>
            ))}
          </li>
        ))}
      </ul>
      <p className="pt-muted">
        Las posesiones narrativas no conceden estadísticas de combate. Podrás
        gestionar tu equipo después de crear la ficha.
      </p>
      <p>
        Fichas doradas de origen:{" "}
        {result.initialGoldTokens ?? "sin cantidad definida"}.
      </p>
      <p className="pt-notice">
        Recibirás 10 Cristales de Experiencia pequeños al confirmar el
        personaje. No se gastan durante la creación.
      </p>
    </>
  );
}
