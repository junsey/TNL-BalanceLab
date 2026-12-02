"use client";
import { useState } from "react";
import { usePlaytestProfile } from "../use-profile";
import { CatalogDetail, ProfileFeedback, itemKinds } from "../common";
import { WeaponSprite } from "../weapon-sprite";
export default function ShopPage() {
  const state = usePlaytestProfile(),
    [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string | null>(null);
  const character = state.data?.profile.characters.find(
    (c) => c.id === state.data!.profile.activeCharacterId,
  );
  const items =
    state.data?.catalog.filter(
      (i) =>
        (filter === "all" || i.kind === filter) &&
        i.label.toLocaleLowerCase("es").includes(query.toLocaleLowerCase("es")),
    ) ?? [];
  const detail = state.data?.catalog.find((i) => i.id === selected);
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <div className="pt-page-heading">
        <div>
          <p className="pt-eyebrow">Equipo y objetos</p>
          <h1>Tienda</h1>
        </div>
        {character && (
          <p>
            {character.name}
            <br />
            <strong>{character.goldTokens} Fichas doradas</strong>
          </p>
        )}
      </div>
      <p>
        Catálogo de equipo. Los precios y las compras se habilitarán más
        adelante.
      </p>
      <ProfileFeedback state={state} />
      <div className="pt-toolbar">
        <label>
          Buscar por nombre
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label>
          Tipo
          <select
            aria-label="Tipo"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Todos</option>
            {Object.entries(itemKinds).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {detail && (
        <div className="pt-selected">
          <button
            onClick={() => {
              const id = selected;
              setSelected(null);
              requestAnimationFrame(() =>
                document.getElementById("catalog-open-" + id)?.focus(),
              );
            }}
          >
            Cerrar detalle
          </button>
          <CatalogDetail item={detail} />
        </div>
      )}
      <div className="pt-shop-grid">
        {items.map((item) => (
          <article className="pt-card" key={item.id}>
            {item.kind === "weapon" ? (
              <WeaponSprite catalogId={item.id} />
            ) : (
              <span className="pt-item-symbol" aria-hidden="true">
                {item.kind === "armor" || item.kind === "shield" ? "◇" : "□"}
              </span>
            )}
            <p className="pt-eyebrow">
              {itemKinds[item.kind]} ·{" "}
              {item.status === "pending"
                ? "Pendiente"
                : item.status === "test"
                  ? "Ensayo"
                  : "Fuente vigente"}
            </p>
            <h2>{item.label}</h2>
            {item.weapon && (
              <p>
                {item.weapon.damage.toUpperCase()} ·{" "}
                {item.weapon.twoHanded ? "Dos manos" : "Una mano"}
              </p>
            )}
            {item.armor && <p>+{item.armor.resistanceBonus} Resistencia</p>}
            <p className="pt-muted">Precio pendiente</p>
            <button
              id={"catalog-open-" + item.id}
              aria-expanded={selected === item.id}
              onClick={() => {
                setSelected(item.id);
                requestAnimationFrame(() => {
                  document
                    .getElementById("catalog-detail-" + item.id)
                    ?.focus({ preventScroll: true });
                  document
                    .querySelector(".pt-selected")
                    ?.scrollIntoView({ block: "start", behavior: "instant" });
                });
              }}
            >
              Ver detalles<span className="pt-sr-only"> de {item.label}</span>
            </button>
          </article>
        ))}
      </div>
      {!state.loading && items.length === 0 && (
        <p>No hay objetos que coincidan con la búsqueda.</p>
      )}
    </>
  );
}
