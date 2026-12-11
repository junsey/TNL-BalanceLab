"use client";
import { useRef, useState } from "react";
import { z } from "zod";
import { attackVigorCost } from "../../../../../packages/engine/src/attack.ts";
import { previewPlaytestEquipment } from "../../../../../packages/engine/src/playtest-equipment.ts";
import { usePlaytestProfile } from "../use-profile";
import { CatalogDetail, ProfileFeedback, itemKinds } from "../common";
import { ItemSprite } from "../item-sprite";
const slots = [
  ["mainHand", "Mano principal"],
  ["offHand", "Mano secundaria"],
  ["armor", "Armadura"],
  ["device", "Dispositivo corporal"],
  ["accessory", "Protector"],
] as const;
type Slot = (typeof slots)[number][0];
type DropSlot = Slot | "shield";
const dragType = "application/x-tnl-equipment";
const dragPayload = z.strictObject({ characterId: z.uuid(), itemId: z.uuid() });
export default function EquipmentPage() {
  const state = usePlaytestProfile(),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState<string | null>(null),
    [dragging, setDragging] = useState<string | null>(null),
    [over, setOver] = useState<DropSlot | null>(null),
    [dropError, setDropError] = useState("");
  const sending = useRef(false),
    data = state.data,
    c = data?.profile.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    ),
    locked = !!data?.profile.activeEncounterId || state.busy || !!state.pending;
  const equipped = (id: string) =>
    !!c && Object.values(c.equipment).includes(id);
  const selection = c?.inventory.find((i) => i.id === selected),
    model = data?.catalog.find((d) => d.id === selection?.catalogId),
    inventory =
      c?.inventory.filter((i) => filter === "all" || i.kind === filter) ?? [],
    currentMain = c?.inventory.find((i) => i.id === c.equipment.mainHand),
    currentMainModel = data?.catalog.find(
      (d) => d.id === currentMain?.catalogId,
    ),
    shield = c?.inventory.find((i) => i.kind === "shield" && equipped(i.id));
  const shieldSlot: Slot =
    shield && c?.equipment.mainHand === shield.id ? "mainHand" : "offHand";
  async function equip(itemId: string | null, slot: Slot) {
    if (!c || locked || sending.current) return;
    sending.current = true;
    setDropError("");
    try {
      const operationId = crypto.randomUUID();
      const result = await state.submit(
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
      if (result && itemId === null)
        requestAnimationFrame(() =>
          document.getElementById("equipment-slot-" + slot)?.focus(),
        );
    } finally {
      sending.current = false;
    }
  }
  function dragReason(itemId: string, target: DropSlot) {
    if (locked || !c || !data) return "El equipamiento está bloqueado";
    const item = c.inventory.find((i) => i.id === itemId);
    if (!item) return "Objeto no poseído";
    if (target === "shield" && item.kind !== "shield")
      return "Esta ranura es para escudos";
    try {
      previewPlaytestEquipment(
        c,
        { itemId, slot: target === "shield" ? shieldSlot : target },
        data.catalog,
      );
      return "";
    } catch (e) {
      return e instanceof Error ? e.message : "Ranura incompatible";
    }
  }
  function dragHandlers(target: DropSlot) {
    return {
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (!dragging || dragReason(dragging, target)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setOver(target);
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOver(null);
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        event.preventDefault();
        setOver(null);
        try {
          const payload = dragPayload.parse(
            JSON.parse(event.dataTransfer.getData(dragType)),
          );
          if (payload.characterId !== c?.id || payload.itemId !== dragging)
            return;
          const reason = dragReason(payload.itemId, target);
          setDragging(null);
          if (reason) {
            setDropError(reason);
            return;
          }
          void equip(payload.itemId, target === "shield" ? shieldSlot : target);
        } catch {
          /* Ignore external files, text and other characters' drags. */
        }
      },
    };
  }
  function dropClass(slot: DropSlot) {
    return (
      "pt-slot pt-equipment-drop" +
      (dragging && !locked
        ? dragReason(dragging, slot)
          ? " is-incompatible"
          : " is-compatible"
        : "") +
      (over === slot ? " is-over" : "")
    );
  }
  function dropHint(slot: DropSlot) {
    if (!dragging || locked) return null;
    const reason = dragReason(dragging, slot);
    return (
      <p className="pt-drop-hint" title={reason}>
        {reason || "Soltá para equipar"}
      </p>
    );
  }
  function equippedCard(
    item: NonNullable<typeof selection>,
    slot: Slot,
    label: string,
  ) {
    return (
      <article className="pt-equipped-card" aria-label={item.label}>
        <button
          className="pt-slot-remove"
          aria-label={"Desequipar " + label}
          title={"Desequipar " + label}
          disabled={locked}
          onClick={() => void equip(null, slot)}
        >
          ×
        </button>
        <div className="pt-equipped-title">
          {item.catalogId && (
            <ItemSprite
              item={{ id: item.catalogId, kind: item.kind }}
              size={40}
            />
          )}
          <strong>{item.label}</strong>
        </div>
        <p className="pt-muted">
          {itemKinds[item.kind]}
          {slot === "offHand" && c?.equipment.mainHand === item.id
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
      </article>
    );
  }
  const actions = selection && (
    <div className="pt-actions pt-equipment-actions">
      {!equipped(selection.id) &&
      (selection.kind === "weapon" || selection.kind === "shield") ? (
        <>
          <button
            disabled={locked}
            onClick={() => void equip(selection.id, "mainHand")}
          >
            {c?.equipment.mainHand
              ? "Cambiar mano principal"
              : "Equipar en mano principal"}
          </button>
          <button
            disabled={locked}
            onClick={() => void equip(selection.id, "offHand")}
          >
            {c?.equipment.offHand
              ? "Cambiar mano secundaria"
              : "Equipar en mano secundaria"}
          </button>
        </>
      ) : !equipped(selection.id) && selection.kind === "armor" ? (
        <button
          disabled={locked}
          onClick={() => void equip(selection.id, "armor")}
        >
          {c?.equipment.armor ? "Cambiar armadura" : "Equipar armadura"}
        </button>
      ) : !equipped(selection.id) &&
        (selection.kind === "device" || selection.kind === "accessory") ? (
        <button
          disabled={locked}
          onClick={() =>
            void equip(selection.id, selection.kind as "device" | "accessory")
          }
        >
          Equipar{" "}
          {selection.kind === "device" ? "dispositivo corporal" : "protector"}
        </button>
      ) : null}
      {equipped(selection.id) && (
        <button
          disabled={locked}
          onClick={() =>
            void equip(
              null,
              slots.find(([key]) => c?.equipment[key] === selection.id)![0],
            )
          }
        >
          Desequipar objeto
        </button>
      )}
    </div>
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
      {dropError && (
        <p className="pt-error" role="alert">
          {dropError}
        </p>
      )}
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
            {c.inventory.some(
              (i) =>
                i.id === c.equipment.armor && i.catalogId === "exoskeleton",
            ) && (
              <p>
                Fuerza {c.progression.attributes.strength} +5 ={" "}
                {c.progression.attributes.strength + 5} · Destreza{" "}
                {c.progression.attributes.dexterity} +5 ={" "}
                {c.progression.attributes.dexterity + 5}. Capacidades asociadas
                +10; reservas naturales sin cambio. Sin bono si está roto.
              </p>
            )}
            <p className="pt-muted pt-drag-help">
              Arrastrá un arma, armadura o escudo a su ranura.
            </p>
            {slots.map(([slot, label]) => {
              const item = c.inventory.find((i) => i.id === c.equipment[slot]);
              return (
                <section
                  key={slot}
                  id={"equipment-slot-" + slot}
                  data-equipment-slot={slot}
                  className={dropClass(slot)}
                  aria-label={label}
                  tabIndex={-1}
                  {...dragHandlers(slot)}
                >
                  <h3>{label}</h3>
                  {item ? (
                    equippedCard(item, slot, label)
                  ) : (
                    <p className="pt-muted">Sin equipar</p>
                  )}
                  {dropHint(slot)}
                </section>
              );
            })}
            <section
              className={dropClass("shield")}
              data-equipment-slot="shield"
              aria-label="Escudo"
              {...dragHandlers("shield")}
            >
              <h3>Escudo</h3>
              {shield ? (
                equippedCard(shield, shieldSlot, "Escudo")
              ) : (
                <p className="pt-muted">Sin equipar</p>
              )}
              {shield && <p className="pt-muted">Vinculado a su mano</p>}
              {dropHint("shield")}
            </section>
            <section className="pt-slot">
              <h3>Consumibles disponibles</h3>
              {c.inventory.filter((i) => i.kind === "consumable").length ? (
                c.inventory
                  .filter((i) => i.kind === "consumable")
                  .map((i) => (
                    <div className="pt-equipped-consumable" key={i.id}>
                      {i.catalogId && (
                        <ItemSprite
                          item={{ id: i.catalogId, kind: i.kind }}
                          size={32}
                        />
                      )}
                      <span>
                        {i.label} × {i.quantity}
                      </span>
                    </div>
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
              {inventory.map((i) => {
                const definition = data?.catalog.find(
                    (d) => d.id === i.catalogId,
                  ),
                  draggable =
                    !locked &&
                    !equipped(i.id) &&
                    !!definition &&
                    (!!definition.weapon ||
                      !!definition.armor ||
                      !!definition.shield ||
                      !!definition.device ||
                      !!definition.accessory);
                return (
                  <button
                    className={
                      "pt-inventory-row" + (draggable ? " is-draggable" : "")
                    }
                    data-inventory-item={i.id}
                    aria-pressed={selected === i.id}
                    key={i.id}
                    draggable={draggable}
                    onClick={() => setSelected(i.id)}
                    onDragStart={(event) => {
                      if (!draggable) {
                        event.preventDefault();
                        return;
                      }
                      event.dataTransfer.setData(
                        dragType,
                        JSON.stringify({ characterId: c.id, itemId: i.id }),
                      );
                      event.dataTransfer.effectAllowed = "move";
                      setDragging(i.id);
                      setSelected(i.id);
                      setDropError("");
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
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
                );
              })}
            </div>
            {inventory.length === 0 && <p>No hay objetos de este tipo.</p>}
            {selection && (
              <section className="pt-card pt-selected">
                {actions}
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
