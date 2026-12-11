"use client";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { usePlaytestProfile } from "../use-profile";
import { CatalogDetail, ProfileFeedback, itemKinds } from "../common";
import { ItemSprite } from "../item-sprite";
import { CombatDialog } from "../../combat-view";
import { isCommercialItem } from "../../../../../packages/engine/src/playtest-commerce.ts";
import "../level-up/level-up.css";
const markerSchema = z.strictObject({
  kind: z.enum(["purchase", "sale"]),
  id: z.string(),
  operationId: z.uuid(),
  characterId: z.uuid(),
  expectedRevision: z.number().int().positive(),
  quantity: z.number().int().min(1).max(1000),
  catalogVersion: z.string(),
});
const receiptSchema = z.object({
  label: z.string(),
  quantity: z.number(),
  unitPrice: z.number(),
  total: z.number(),
  before: z.number(),
  after: z.number(),
});
const categories = [
  { id: "weapon", label: "Armas" },
  { id: "armor", label: "Armaduras" },
  { id: "consumable", label: "Consumibles" },
] as const;
export default function ShopPage() {
  const state = usePlaytestProfile(),
    [tab, setTab] = useState<"purchase" | "sale">("purchase"),
    [filter, setFilter] = useState<(typeof categories)[number]["id"]>("weapon"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [trade, setTrade] = useState<z.infer<typeof markerSchema> | null>(null);
  const restored = useRef(""),
    sending = useRef(false),
    trigger = useRef<HTMLElement | null>(null),
    detailTrigger = useRef<HTMLElement | null>(null),
    data = state.data,
    character = data?.characters.find(
      (c) => c.id === data.profile.activeCharacterId,
    ),
    busy = state.busy || !!state.pending,
    locked = busy || !!data?.profile.activeEncounterId;
  const key = data ? "tnl.playtest.trade." + data.profile.id : "";
  useEffect(() => {
    if (!data || restored.current === data.profile.id) return;
    restored.current = data.profile.id;
    try {
      const text = localStorage.getItem(
        "tnl.playtest.trade." + data.profile.id,
      );
      if (text) setTrade(markerSchema.parse(JSON.parse(text)));
    } catch {
      /* Server log remains authoritative. */
    }
  }, [data]);
  const commercial = data?.catalog.filter(isCommercialItem) ?? [],
    detail = data?.catalog.find((i) => i.id === selected),
    operation = data?.profile.operations.find(
      (o) => o.id === trade?.operationId,
    ),
    receipt = operation ? receiptSchema.safeParse(operation.result) : null;
  const tradeCharacter = data?.characters.find(
      (c) => c.id === trade?.characterId,
    ),
    owned = tradeCharacter?.inventory.find((i) => i.id === trade?.id),
    tradeItem = commercial.find(
      (i) => i.id === (trade?.kind === "sale" ? owned?.catalogId : trade?.id),
    );
  const price = tradeItem?.price ?? 0,
    unit = trade?.kind === "sale" ? Math.floor(price / 2) : price,
    total = unit * (trade?.quantity ?? 0),
    balance = tradeCharacter?.goldTokens ?? 0,
    missing = trade?.kind === "purchase" ? Math.max(0, total - balance) : 0,
    stale = !!trade && trade.expectedRevision !== tradeCharacter?.revision,
    equipped =
      owned && Object.values(tradeCharacter!.equipment).includes(owned.id);
  const rows =
    tab === "purchase"
      ? commercial.map((item) => ({
          item,
          id: item.id,
          quantity: 1,
          equipped: false,
        }))
      : (character?.inventory.flatMap((i) => {
          const item = commercial.find((d) => d.id === i.catalogId);
          return item
            ? [
                {
                  item,
                  id: i.id,
                  quantity: i.quantity,
                  equipped: Object.values(character.equipment).includes(i.id),
                },
              ]
            : [];
        }) ?? []);
  const items = rows.filter(
    ({ item }) =>
      (item.kind === filter ||
        (filter === "weapon" && item.kind === "device") ||
        (filter === "armor" &&
          (item.kind === "shield" || item.kind === "accessory"))) &&
      item.label
        .toLocaleLowerCase("es")
        .includes(query.toLocaleLowerCase("es")),
  );
  function open(id: string, event: React.MouseEvent<HTMLButtonElement>) {
    if (!character || locked) return;
    trigger.current = event.currentTarget;
    setTrade({
      kind: tab,
      id,
      operationId: crypto.randomUUID(),
      characterId: character.id,
      expectedRevision: character.revision,
      quantity: 1,
      catalogVersion: commercial.find(
        (i) =>
          i.id ===
          (tab === "purchase"
            ? id
            : character.inventory.find((i) => i.id === id)?.catalogId),
      )!.version,
    });
  }
  function close() {
    if (busy) return;
    setTrade(null);
    if (key) localStorage.removeItem(key);
    requestAnimationFrame(() => {
      const target = trigger.current?.isConnected
        ? trigger.current
        : document.querySelector<HTMLElement>(".playtest-shell h1");
      target?.focus();
    });
  }
  async function confirm() {
    if (
      !trade ||
      !tradeItem ||
      locked ||
      stale ||
      missing ||
      equipped ||
      sending.current ||
      operation
    )
      return;
    sending.current = true;
    try {
      localStorage.setItem(key, JSON.stringify(trade));
      await state.submit(
        {
          action: trade.kind,
          request: {
            operationId: trade.operationId,
            characterId: trade.characterId,
            expectedRevision: trade.expectedRevision,
            quantity: trade.quantity,
            catalogVersion: trade.catalogVersion,
            ...(trade.kind === "purchase"
              ? { catalogId: trade.id }
              : { itemId: trade.id }),
          },
        },
        trade.operationId,
        trade.kind === "purchase" ? "Compra guardada" : "Venta guardada",
      );
    } finally {
      sending.current = false;
    }
  }
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <div className="pt-page-heading">
        <div>
          <p className="pt-eyebrow">Equipo y objetos</p>
          <h1 tabIndex={-1}>Tienda</h1>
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
        Comprá equipo y vendé objetos comerciales por la mitad del precio,
        redondeada hacia abajo por unidad. Equipá tus compras desde{" "}
        <a href="/playtest/equipment">Equipamiento</a>.
      </p>
      <ProfileFeedback state={state} />
      {data?.profile.activeEncounterId && (
        <p className="pt-notice">
          Terminá o abandoná tu encuentro antes de comerciar.
        </p>
      )}
      <div className="pt-actions" role="group" aria-label="Operación comercial">
        <button
          aria-pressed={tab === "purchase"}
          onClick={() => setTab("purchase")}
        >
          Comprar
        </button>
        <button aria-pressed={tab === "sale"} onClick={() => setTab("sale")}>
          Vender
        </button>
      </div>
      <div
        className="pt-shop-tabs"
        role="tablist"
        aria-label="Categorías de tienda"
      >
        {categories.map((category, index) => (
          <button
            key={category.id}
            role="tab"
            id={"shop-tab-" + category.id}
            aria-selected={filter === category.id}
            aria-controls="shop-category-panel"
            tabIndex={filter === category.id ? 0 : -1}
            onClick={() => {
              setFilter(category.id);
              setQuery("");
              setSelected(null);
            }}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % 3
                  : event.key === "ArrowLeft"
                    ? (index + 2) % 3
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? 2
                        : null;
              if (next !== null) {
                event.preventDefault();
                const chosen = categories[next]!;
                setFilter(chosen.id);
                setQuery("");
                setSelected(null);
                document.getElementById("shop-tab-" + chosen.id)?.focus();
              }
            }}
          >
            {category.label}
          </button>
        ))}
      </div>
      <div className="pt-toolbar">
        <label>
          Buscar por nombre
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {detail && (
        <div className="pt-selected">
          <button
            onClick={() => {
              setSelected(null);
              requestAnimationFrame(() => detailTrigger.current?.focus());
            }}
          >
            Cerrar detalle
          </button>
          <CatalogDetail item={detail} />
        </div>
      )}
      <div
        className="pt-shop-grid"
        role="tabpanel"
        id="shop-category-panel"
        aria-labelledby={"shop-tab-" + filter}
        tabIndex={0}
      >
        {items.map(({ item, id, quantity, equipped }) => (
          <article className="pt-card" key={id}>
            <ItemSprite item={item} />
            <p className="pt-eyebrow">{itemKinds[item.kind]} · Ensayo</p>
            <h2>{item.label}</h2>
            {item.weapon && (
              <p>
                {item.weapon.damage.toUpperCase()} ·{" "}
                {item.weapon.twoHanded ? "Dos manos" : "Una mano"}
              </p>
            )}
            {item.armor && <p>+{item.armor.resistanceBonus} Resistencia</p>}
            {item.shield && (
              <p>+{item.shield.resistanceBonus} Resistencia al bloquear</p>
            )}
            <p>
              {tab === "purchase" ? item.price : Math.floor(item.price! / 2)}{" "}
              Fichas doradas{tab === "sale" ? ` · ×${quantity}` : ""}
            </p>
            {equipped && (
              <p>
                Equipado ·{" "}
                <a href="/playtest/equipment">Desequipar antes de vender</a>
              </p>
            )}
            {tab === "purchase" &&
              item.requiredLevel &&
              !character?.completedLevels.includes(item.requiredLevel) && (
                <p>Bloqueado · Completá Coliseo nivel {item.requiredLevel}</p>
              )}
            <button
              id={"catalog-open-" + id}
              aria-expanded={selected === item.id}
              onClick={(event) => {
                detailTrigger.current = event.currentTarget;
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
            <button
              disabled={
                locked ||
                !character ||
                equipped ||
                (tab === "purchase" &&
                  !!item.requiredLevel &&
                  !character.completedLevels.includes(item.requiredLevel))
              }
              onClick={(e) => open(id, e)}
            >
              {tab === "purchase" ? "Comprar " : "Vender "}
              {item.label}
            </button>
          </article>
        ))}
      </div>
      {!state.loading && items.length === 0 && (
        <p>No hay objetos comerciales que coincidan con la búsqueda.</p>
      )}
      {trade && (
        <CombatDialog
          title={
            operation
              ? "Operación guardada"
              : (trade.kind === "purchase" ? "Comprar " : "Vender ") +
                (tradeItem?.label ?? "objeto")
          }
          onClose={close}
          canClose={!busy}
          initialFocusTitle
          className="pt-upgrade-dialog"
        >
          {operation ? (
            receipt?.success ? (
              <div role="status">
                <h3>
                  {trade.kind === "purchase"
                    ? "Compra completada"
                    : "Venta completada"}
                </h3>
                <p>
                  {receipt.data.label} ×{receipt.data.quantity}
                </p>
                <p>
                  Precio unitario {receipt.data.unitPrice} · Total{" "}
                  {receipt.data.total} Fichas doradas
                </p>
                <p>
                  Saldo {receipt.data.before} → {receipt.data.after}
                </p>
                <a href="/playtest/equipment">Ver Equipamiento</a>
                <button onClick={close}>Cerrar resultado</button>
              </div>
            ) : (
              <p>
                La operación está guardada. Consultá Equipamiento y tu saldo.
              </p>
            )
          ) : (
            <>
              <p>{tradeItem?.label}</p>
              <label>
                Cantidad
                <input
                  aria-label="Cantidad"
                  type="number"
                  min={1}
                  max={trade.kind === "sale" ? owned?.quantity : 1000}
                  value={trade.quantity}
                  disabled={busy}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (
                      Number.isInteger(n) &&
                      n >= 1 &&
                      n <=
                        Math.min(
                          1000,
                          trade.kind === "sale" ? (owned?.quantity ?? 0) : 1000,
                        )
                    )
                      setTrade({ ...trade, quantity: n });
                  }}
                />
              </label>
              <p>Precio unitario: {unit} Fichas doradas</p>
              <p>Total: {total} Fichas doradas</p>
              <p>
                Saldo posterior:{" "}
                {trade.kind === "sale" ? balance + total : balance - total}
              </p>
              {missing > 0 && (
                <p role="alert">Faltan {missing} Fichas doradas.</p>
              )}
              {stale && (
                <p role="alert">
                  El personaje cambió. Cerrá y volvé a seleccionar el objeto.
                </p>
              )}
              {state.error && <p role="alert">{state.error}</p>}
              {state.pending && (
                <button
                  disabled={state.busy}
                  onClick={() => void state.retry()}
                >
                  Recuperar operación
                </button>
              )}
              <button
                className="primary"
                disabled={
                  locked || !tradeItem || stale || !!missing || !!equipped
                }
                onClick={() => void confirm()}
              >
                Confirmar {trade.kind === "purchase" ? "compra" : "venta"}
              </button>
              <button disabled={busy} onClick={close}>
                Cancelar
              </button>
            </>
          )}
        </CombatDialog>
      )}
    </>
  );
}
