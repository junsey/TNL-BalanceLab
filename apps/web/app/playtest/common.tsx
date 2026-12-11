"use client";
import type { PlaytestCatalogItem } from "../../../../packages/engine/src/playtest-equipment.ts";
import {
  attackVigorCost,
  shieldVigorCost,
} from "../../../../packages/engine/src/attack.ts";
import type { usePlaytestProfile } from "./use-profile";
import { WeaponSprite } from "./weapon-sprite";
import { ItemSprite } from "./item-sprite";
export const itemKinds = {
  device: "Tecnología corporal",
  accessory: "Accesorios",
  weapon: "Armas",
  armor: "Armaduras",
  shield: "Escudos",
  consumable: "Consumibles",
  possession: "Otros",
};
const attributes = {
  strength: "Fuerza",
  dexterity: "Destreza",
  perception: "Percepción",
  will: "Voluntad",
  knowledge: "Conocimiento",
  presence: "Presencia",
};
const domains: Record<string, string> = {
  swords: "Espadas",
  daggers: "Dagas",
  axes: "Hachas",
  maces: "Mazas",
  heavy: "Armas pesadas",
  sabers: "Sables",
  spears: "Lanzas",
  manualTechnology: "Armas tecnológicas manuales",
  throwing: "Armas arrojadizas",
  bows: "Arco",
  firearms: "Armas de fuego",
  advancedTechnology: "Armas tecnológicas avanzadas",
};
export function ProfileFeedback({
  state,
}: {
  state: ReturnType<typeof usePlaytestProfile>;
}) {
  return (
    <>
      {state.loading && <p role="status">Cargando perfil…</p>}
      {state.error && (
        <p className="pt-error" role="alert">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="pt-success" role="status">
          {state.message}
        </p>
      )}
      {state.pending && (
        <div className="pt-notice">
          <p>
            Guardado sin confirmar. Se consultó el servidor; el reintento
            conserva el mismo ID y resultado.
          </p>
          <button disabled={state.busy} onClick={() => void state.retry()}>
            Reintentar guardado
          </button>
        </div>
      )}
      {state.data?.storage === "development-memory-bench" && (
        <p className="pt-muted">
          Ensayo local en memoria. Los personajes se pierden al reiniciar el
          servidor.
        </p>
      )}
    </>
  );
}
export function CatalogDetail({ item }: { item: PlaytestCatalogItem }) {
  const w = item.weapon,
    a = item.armor,
    s = item.shield;
  return (
    <section className="pt-detail" aria-label={"Detalle de " + item.label}>
      <p className="pt-eyebrow">
        {itemKinds[item.kind]} ·{" "}
        {item.status === "test"
          ? "Modelo de ensayo"
          : item.status === "pending"
            ? "Pendiente"
            : item.status === "historical"
              ? "Histórico"
              : "Fuente vigente"}
      </p>
      <h2 id={"catalog-detail-" + item.id} tabIndex={-1}>
        {item.label}
      </h2>
      <p>{item.description}</p>
      {item.device && (
        <p>
          Cargas máximas: {item.device.capacity} · Ranura corporal · Recarga
          solo en Home
        </p>
      )}
      {item.requiredLevel && (
        <p>Compra: completar Coliseo nivel {item.requiredLevel}</p>
      )}
      <ItemSprite item={item} />
      {item.weaponModes?.length > 0 && (
        <section className="pt-weapon-modes" aria-label="Modos de uso">
          <h3>Una sola arma · Modos de uso</h3>
          {item.weaponModes.map((mode) => (
            <div key={mode.id}>
              <WeaponSprite catalogId={mode.id} size={40} />
              <strong>{mode.energyPerAttack ? "Encendido" : "Apagado"}</strong>
              <p>
                {mode.damage.toUpperCase()} | +{mode.halfExtra.toUpperCase()} |
                +{mode.quarterExtra.toUpperCase()}
              </p>
              <p>
                {mode.energyPerAttack
                  ? mode.energyPerAttack + " Energía por ataque"
                  : "Sin gasto de Energía"}
              </p>
            </div>
          ))}
        </section>
      )}
      <dl className="pt-properties">
        {w && (
          <>
            <dt>Dominio</dt>
            <dd>
              {w.skill
                ? (domains[w.skill.domain] ?? w.skill.domain)
                : "Pendiente"}
            </dd>
            {w.skill && (
              <>
                <dt>Atributo</dt>
                <dd>{attributes[w.skill.attribute]}</dd>
              </>
            )}
            <dt>Tipo de arma</dt>
            <dd>
              {
                { light: "Ligera", medium: "Media", heavy: "Pesada" }[
                  w.category
                ]
              }
            </dd>
            <dt>Vigor por ataque</dt>
            <dd>{attackVigorCost(w)}</dd>
            <dt>Daño normal | mitad | cuarto</dt>
            <dd>
              {w.damage.toUpperCase()} | +{w.halfExtra.toUpperCase()} | +
              {w.quarterExtra.toUpperCase()}
            </dd>
            <dt>Alcance</dt>
            <dd>
              {{ short: "Corto", medium: "Medio", long: "Largo" }[w.reach]}
            </dd>
            <dt>Manos</dt>
            <dd>
              {w.twoHanded ? "Ambas manos, una misma instancia" : "Una mano"}
            </dd>
            <dt>Requisito</dt>
            <dd>
              Dominio 0 permitido. La Capacidad suma Bonificación del Atributo y
              Dominio, sin penalización adicional.
            </dd>
            <dt>Durabilidad</dt>
            <dd>{w.durability ?? "Sin valor definido"}</dd>
            {w.energyPerAttack > 0 && (
              <>
                <dt>Energía por ataque</dt>
                <dd>{w.energyPerAttack}</dd>
              </>
            )}
          </>
        )}
        {a && (
          <>
            <dt>Resistencia adicional</dt>
            <dd>+{a.resistanceBonus ?? a.protection}</dd>
            <dt>Reducción directa</dt>
            <dd>{a.directReduction ?? 0}</dd>
            <dt>Durabilidad</dt>
            <dd>{a.durability}</dd>
          </>
        )}
        {s && (
          <>
            <dt>Reacción</dt>
            <dd>Bloquear · {shieldVigorCost(s)} Vigor</dd>
            <dt>Resistencia temporal</dt>
            <dd>+{s.resistanceBonus}</dd>
            <dt>Durabilidad</dt>
            <dd>{s.durability ?? "Sin valor definido"}</dd>
          </>
        )}
        {item.consumable && (
          <>
            <dt>Uso</dt>
            <dd>Acción Menor, sobre uno mismo o aliado en la misma zona.</dd>
            <dt>Efecto</dt>
            <dd>{item.consumable.effect}</dd>
            <dt>Consumo</dt>
            <dd>Una unidad por aplicación.</dd>
          </>
        )}
        <dt>Precio</dt>
        <dd>
          {item.commercial && item.price !== null
            ? `${item.price} Fichas doradas`
            : "Sin venta habilitada"}
        </dd>
        <dt>Procedencia</dt>
        <dd>{item.source}</dd>
      </dl>
      {item.pending.length > 0 && (
        <div className="pt-notice">
          <strong>Pendiente</strong>
          <ul>
            {item.pending.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
