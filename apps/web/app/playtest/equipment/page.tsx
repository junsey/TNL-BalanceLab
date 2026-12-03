"use client";
import { useState } from "react";
import { attackVigorCost } from "../../../../../packages/engine/src/attack.ts";
import { usePlaytestProfile } from "../use-profile";
import { CatalogDetail, ProfileFeedback, itemKinds } from "../common";
import { ItemSprite } from "../item-sprite";
export default function EquipmentPage() {
  const state = usePlaytestProfile(),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState<string | null>(null);
  const data = state.data,
    c = data?.profile.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    );
  const locked =
    !!data?.profile.activeEncounterId || state.busy || !!state.pending;
  const selection = c?.inventory.find((i) => i.id === selected),
    model = data?.catalog.find((d) => d.id === selection?.catalogId);
  const inventory =
    c?.inventory.filter((i) => filter === "all" || i.kind === filter) ?? [];
  const currentMain = c?.inventory.find((i) => i.id === c.equipment.mainHand);
  const currentMainModel = data?.catalog.find(
    (d) => d.id === currentMain?.catalogId,
  );
  async function equip(
    itemId: string | null,
    slot: "mainHand" | "offHand" | "armor",
  ) {
    if (!c) return;
    const operationId = crypto.randomUUID();
    await state.submit(
      {
        action: "equip",
        request: {
          operationId,
          characterId: c.id,
          expectedRevision: c.revision,
          itemId,
          slot,
        },
      },
      operationId,
      "Equipamiento guardado",
    );
  }
  const equipped = (id: string) =>
    !!c && Object.values(c.equipment).includes(id);
  const slots = [
    ["mainHand", "Mano principal"],
    ["offHand", "Mano secundaria"],
    ["armor", "Armadura"],
  ] as const;
  const shield = c?.inventory.find(
    (i) => i.kind === "shield" && equipped(i.id),
  );
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <div className="pt-page-heading">
        <div>
          <p className="pt-eyebrow">Preparación</p>
          <h1>Equipamiento</h1>
        </div>
        {c && (
          <p>
            {c.name}
            <br />
            <strong>{c.goldTokens} Fichas doradas</strong>
          </p>
        )}
      </div>
      <ProfileFeedback state={state} />
      {data?.profile.activeEncounterId && (
        <p className="pt-notice">
          Hay un encuentro activo. Reanudalo o abandonalo antes de cambiar
          equipo.
        </p>
      )}
      {!state.loading && !c && (
        <p>Elegí o creá un personaje para gestionar su equipo.</p>
      )}
      {c && (
        <div className="pt-equipment-grid">
          <aside className="pt-card">
            <h2>Equipo actual</h2>
            {slots.map(([slot, label]) => {
              const item = c.inventory.find((i) => i.id === c.equipment[slot]);
              return (
                <section className="pt-slot" key={slot}>
                  <h3>{label}</h3>
                  {item ? (
                    <>
                      <p>{item.label}</p>
                      <p className="pt-muted">
                        {itemKinds[item.kind]}
                        {slot === "offHand" && c.equipment.mainHand === item.id
                          ? " · misma instancia, dos manos"
                          : ""}
                      </p>
                      {item.durabilityMax !== null && (
                        <p>
                          Durabilidad {item.durability} / {item.durabilityMax}
                        </p>
                      )}
                      {item.energyMax !== null && (
                        <p>
                          Energía {item.energy} / {item.energyMax}
                        </p>
                      )}
                      <button
                        disabled={locked}
                        onClick={() => void equip(null, slot)}
                      >
                        Desequipar<span className="pt-sr-only"> {label}</span>
                      </button>
                    </>
                  ) : (
                    <p className="pt-muted">Sin equipar</p>
                  )}
                </section>
              );
            })}
            <section className="pt-slot">
              <h3>Escudo</h3>
              <p>
                {shield
                  ? shield.label + " · vinculado a su mano"
                  : "Sin equipar"}
              </p>
            </section>
            <section className="pt-slot">
              <h3>Consumibles disponibles</h3>
              {c.inventory.filter((i) => i.kind === "consumable").length ? (
                c.inventory
                  .filter((i) => i.kind === "consumable")
                  .map((i) => (
                    <p key={i.id}>
                      {i.label} × {i.quantity}
                    </p>
                  ))
              ) : (
                <p className="pt-muted">Sin consumibles poseídos.</p>
              )}
            </section>
            <a className="pt-link-button" href="/playtest/shop">
              Consultar catálogo
            </a>
          </aside>
          <section>
            <div className="pt-toolbar">
              <h2>Inventario</h2>
              <label>
                Tipo
                <select
                  aria-label="Tipo"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">Todos</option>
                  {Object.entries(itemKinds).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="pt-inventory">
              {inventory.map((i) => (
                <button
                  className="pt-inventory-row"
                  aria-pressed={selected === i.id}
                  key={i.id}
                  onClick={() => setSelected(i.id)}
                >
                  <strong>
                    {i.catalogId && (
                      <ItemSprite
                        item={{ kind: i.kind, id: i.catalogId }}
                        size={40}
                      />
                    )}{" "}
                    {i.label}
                  </strong>
                  <span>
                    {itemKinds[i.kind]} · ×{i.quantity}
                    {equipped(i.id) ? " · Equipado" : ""}
                    {i.kind === "possession"
                      ? " · Posesión narrativa"
                      : i.source === "bench"
                        ? " · Préstamo de ensayo"
                        : i.source === "purchase"
                          ? " · Comprado"
                          : " · Modelo de ensayo"}
                  </span>
                </button>
              ))}
            </div>
            {inventory.length === 0 && <p>No hay objetos de este tipo.</p>}
            {selection && (
              <section className="pt-card pt-selected">
                {model ? (
                  <CatalogDetail item={model} />
                ) : (
                  <>
                    <h2>{selection.label}</h2>
                    <p>
                      Posesión narrativa. No tiene un modelo de combate
                      confirmado y no puede equiparse como arma o armadura.
                    </p>
                  </>
                )}
                {model?.weapon &&
                  currentMainModel?.weapon &&
                  currentMain?.id !== selection.id && (
                    <p className="pt-notice">
                      Mano principal actual: {currentMainModel.label} ·{" "}
                      {currentMainModel.weapon.damage.toUpperCase()} ·{" "}
                      {attackVigorCost(currentMainModel.weapon)} Vigor.
                    </p>
                  )}
                <div className="pt-actions">
                  {!equipped(selection.id) &&
                  (selection.kind === "weapon" ||
                    selection.kind === "shield") ? (
                    <>
                      <button
                        disabled={locked}
                        onClick={() => void equip(selection.id, "mainHand")}
                      >
                        {c.equipment.mainHand
                          ? "Cambiar mano principal"
                          : "Equipar en mano principal"}
                      </button>
                      <button
                        disabled={locked}
                        onClick={() => void equip(selection.id, "offHand")}
                      >
                        {c.equipment.offHand
                          ? "Cambiar mano secundaria"
                          : "Equipar en mano secundaria"}
                      </button>
                    </>
                  ) : !equipped(selection.id) && selection.kind === "armor" ? (
                    <button
                      disabled={locked}
                      onClick={() => void equip(selection.id, "armor")}
                    >
                      {c.equipment.armor
                        ? "Cambiar armadura"
                        : "Equipar armadura"}
                    </button>
                  ) : null}
                  {equipped(selection.id) && (
                    <button
                      disabled={locked}
                      onClick={() =>
                        void equip(
                          null,
                          slots.find(
                            ([key]) => c.equipment[key] === selection.id,
                          )![0],
                        )
                      }
                    >
                      Desequipar objeto
                    </button>
                  )}
                </div>
                {model?.weapon?.twoHanded && (
                  <p className="pt-muted">
                    Ocupa ambas manos. Liberá la otra ranura antes de equiparlo.
                  </p>
                )}
              </section>
            )}
          </section>
        </div>
      )}
    </>
  );
}
