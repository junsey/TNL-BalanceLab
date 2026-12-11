"use client";

import { useEffect, useRef, useState } from "react";
import { AttackProfileOptions } from "./attack-profile-options";
import { WeaponSprite } from "./playtest/weapon-sprite";
import { enemySprites, pixelPalette as palette } from "../lib/enemy-sprites";
import type { AttackProfileId } from "../../../packages/engine/src/index.ts";
import { weaponControlLabels } from "../lib/combat-action-label";
export { weaponControlLabels } from "../lib/combat-action-label";
import {
  actionBlockReasons,
  attackSkill,
  bodyResistance,
  totalBodyResistance,
  tacticalDistance,
  combatSkill,
  describeDefense,
  armorProfile,
  attackCost,
  attackVigorCost,
  attackWeapon,
  getLegalActions,
  isPlayerTeam,
  equippedAttacks,
  usesDaggerPair,
  handLoadout,
  reserveWeapon,
  weaponControlCost,
  type Fighter,
  type TacticalState,
} from "../../../packages/engine/src/index.ts";

export type CombatAction = ReturnType<typeof getLegalActions>[number];
type Actor = TacticalState["actors"][number];
type Name = (id: string) => string;
function initiativeAlert(state: TacticalState, id: string) {
  const fighter = state.setup.participants.find(
    (p) => p.fighter.id === id,
  )?.fighter;
  return fighter
    ? combatSkill(fighter, "alert", !!state.setup.rules.calculationVersion)
    : "—";
}
export const actionCostLabels = {
  major: "Mayor",
  minor: "Menor",
  none: "Sin acción",
};
const damageTypes = {
  thermal: "Térmico (ensayo)",
  blunt: "Contundente",
  slashing: "Cortante",
  piercing: "Perforante",
};
const reach = { short: "Corto", medium: "Medio", long: "Largo" };
const phaseNames = [
  "Defensores anticipados",
  "Agresores",
  "Defensores restantes",
];
const durability = (
  item: Fighter["weapon"] | Fighter["armor"] | Fighter["shield"],
) =>
  item?.remaining == null || item.model.durability == null
    ? "Sin valor definido"
    : item.remaining + " / " + item.model.durability;

const sprites = {
  player: [
    ".......iiii.......",
    "......ikkmmi......",
    ".....ikmmmmki.....",
    "....ikmhhhmmki....",
    "....ikhttthhki....",
    "....ikhsstkki.....",
    ".....ihssshi......",
    "......ihhhi.......",
    "....iikkkkkii.....",
    "...ikhgggghkki....",
    "..ikmhttthmkkivi..",
    "..ihmgkggmkhivvi..",
    "..ihmkgkkmkhivvi..",
    "...ikmtttmkiivvi..",
    "....ikmmmmkiivvi..",
    "....ikghhgkiiivi..",
    "....ikggigkiiivi..",
    "....ihhiiihhiivi..",
    "...ikkki.ikkkiii..",
    "...iiii...iiii....",
  ],
  enemy: [
    "..................",
    "..i...........i...",
    "..ikii.....iiki...",
    "...ikkri.iirkki...",
    "...ikrrrkrrki.....",
    "....irhrrrhri.....",
    "....ikyhkykki.....",
    "....ikrrrrrki.....",
    "...ikrrbrrrkii....",
    "..ikkrrhhrkkkki...",
    "..ikrhhrrhhrkki...",
    "..ihrkrrrkhrhi....",
    ".ikrrhkkhrrkhi....",
    ".ikrkriirrkrrki...",
    "..ihhii.iihhi.....",
    "..ikhi...ihki.....",
    "..ikhi...ihki.....",
    ".ikii.....iiki....",
    ".iiii.....iiii....",
  ],
} as const;
export function PixelSprite({
  player,
  fighter,
}: {
  player: boolean;
  fighter?: Pick<Fighter, "profileId">;
}) {
  const variant = player
    ? "player"
    : fighter?.profileId && enemySprites[fighter.profileId]
      ? fighter.profileId
      : "enemy";
  const pattern =
    enemySprites[variant] ?? sprites[variant === "player" ? "player" : "enemy"];
  const columns = Math.max(...pattern.map((row) => row.length));
  return (
    <span
      className="pixel-sprite"
      data-sprite={variant}
      aria-hidden="true"
      style={{ gridTemplateColumns: "repeat(" + columns + ",1fr)" }}
    >
      {pattern
        .map((row) =>
          row
            .padStart(row.length + Math.floor((columns - row.length) / 2), ".")
            .padEnd(columns, "."),
        )
        .join("")
        .split("")
        .map((pixel, index) => (
          <i key={index} style={{ background: palette[pixel] }} />
        ))}
    </span>
  );
}

export function TacticalBoard({
  state,
  name,
  zone,
  onZone,
  destinations = [],
  targets = [],
  selectedTarget,
  onTarget,
  onPickup,
  fit = false,
  onInspect,
  acting,
}: {
  state: TacticalState;
  name: Name;
  zone: string | null;
  onZone: (zone: string) => void;
  destinations?: string[];
  targets?: string[];
  selectedTarget?: string | null;
  onTarget?: (id: string) => void;
  onPickup?: (actor: string, slot: "weapon" | "reserve") => void;
  fit?: boolean;
  onInspect?: (id: string) => void;
  acting?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!fit || !viewport.current) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setSize({ width: box.width, height: box.height });
    });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [fit]);
  const coordinates = state.setup.zones.map((cell) => ({
    ...cell,
    x: cell.q * 127 + cell.r * 63.5,
    y: cell.r * 108,
  }));
  const xmin = Math.min(...coordinates.map((cell) => cell.x)),
    ymin = Math.min(...coordinates.map((cell) => cell.y));
  const width = Math.max(...coordinates.map((cell) => cell.x)) - xmin + 124;
  const height = Math.max(...coordinates.map((cell) => cell.y)) - ymin + 142;
  const scale =
    fit && size.width && size.height
      ? Math.max(
          0.15,
          Math.min((size.width - 16) / width, (size.height - 16) / height, 1.3),
        )
      : 1;
  return (
    <section className="pane arena tactical-arena" aria-label="Mapa táctico">
      <header className="pane-head">
        <div>
          <h2>{state.setup.mapLabel ?? "Mapa del encuentro"}</h2>
          <span>{phaseNames[state.phase]}</span>
        </div>
        <span>Ronda {state.round}</span>
      </header>
      <div className="battlefield" ref={viewport}>
        <div
          className="hex-fit-stage"
          style={
            fit
              ? { width: width * scale, height: height * scale }
              : { display: "contents" }
          }
        >
          <div
            className="hex-map"
            style={{
              width,
              height,
              ...(fit
                ? {
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                    margin: 0,
                  }
                : {}),
            }}
          >
            {coordinates.map((cell) => {
              const occupants = state.actors
                .filter((actor) => actor.zone === cell.id)
                .sort(
                  (a, b) =>
                    Number(isPlayerTeam(state.setup, b.fighter.id)) -
                    Number(isPlayerTeam(state.setup, a.fighter.id)),
                );
              return (
                <div
                  className="hex-slot"
                  key={cell.id}
                  style={{ left: cell.x - xmin, top: cell.y - ymin }}
                >
                  <button
                    type="button"
                    key={cell.id}
                    aria-pressed={zone === cell.id}
                    className={
                      "hex " +
                      (zone === cell.id ? "selected " : "") +
                      (destinations.includes(cell.id) ? "reachable" : "")
                    }
                    data-ring={
                      fit
                        ? Math.max(
                            Math.abs(cell.q),
                            Math.abs(cell.r),
                            Math.abs(cell.q + cell.r),
                          )
                        : undefined
                    }
                    title={[
                      cell.terrain,
                      ...(cell.overlays ?? []),
                      ...occupants.map(({ fighter }) => name(fighter.id)),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    onClick={() => onZone(cell.id)}
                  >
                    <span
                      className="hex-inner"
                      data-terrain={cell.terrain ?? ""}
                    >
                      {!!cell.overlays?.length && (
                        <span className="zone-overlay" aria-hidden="true">
                          ◆
                        </span>
                      )}
                      <span className="zone-meta">
                        {cell.terrain ?? "Zona"} <span>{cell.id}</span>
                      </span>
                      <span className="zone-occupants">
                        {occupants.slice(0, 4).map(({ fighter, prepared }) => (
                          <span
                            key={fighter.id}
                            className={fighter.health <= 0 ? "down" : ""}
                          >
                            <PixelSprite
                              fighter={fighter}
                              player={isPlayerTeam(state.setup, fighter.id)}
                            />
                            {prepared && "weaponId" in prepared && (
                              <span
                                className="prepared-marker"
                                title={
                                  fighter.weapon.model.label +
                                  " / " +
                                  {
                                    incomingAttack:
                                      "Cuando un enemigo me ataca",
                                    enemyEnters:
                                      "Cuando un enemigo entra en mi zona",
                                    either:
                                      "Cuando un enemigo entra en mi zona o me ataca",
                                  }[prepared.trigger]
                                }
                                aria-label="Ataque preparado"
                              >
                                !
                              </span>
                            )}
                          </span>
                        ))}
                      </span>
                      <span className="zone-names">
                        {occupants.length
                          ? occupants
                              .slice(0, 2)
                              .map(({ fighter }) => name(fighter.id))
                              .join(" · ") +
                            (occupants.length > 2
                              ? " +" + (occupants.length - 2)
                              : "")
                          : cell.overlays?.join(" · ")}
                      </span>
                    </span>
                  </button>
                  {state.actors.flatMap(({ fighter }) =>
                    (fighter.groundWeapons ?? [])
                      .filter((entry) => entry.zone === cell.id)
                      .map((entry) => (
                        <button
                          type="button"
                          className="ground-weapon"
                          key={fighter.id + entry.slot}
                          onClick={() => onPickup?.(fighter.id, entry.slot)}
                          title="Recoger arma (Acción Menor)"
                        >
                          {entry.slot === "weapon"
                            ? fighter.weapon.model.label
                            : reserveWeapon(fighter)?.model.label}
                        </button>
                      )),
                  )}
                  {occupants.some(
                    ({ fighter }) =>
                      targets.includes(fighter.id) || !!onInspect,
                  ) && (
                    <div className="hex-targets">
                      {occupants
                        .filter(
                          ({ fighter }) =>
                            targets.includes(fighter.id) || !!onInspect,
                        )
                        .map(({ fighter }) => (
                          <button
                            type="button"
                            key={fighter.id}
                            title={name(fighter.id)}
                            aria-label={
                              (targets.includes(fighter.id)
                                ? "Apuntar a "
                                : "Ver ") + name(fighter.id)
                            }
                            aria-pressed={selectedTarget === fighter.id}
                            data-acting={acting === fighter.id || undefined}
                            onClick={() => {
                              onInspect?.(fighter.id);
                              if (targets.includes(fighter.id))
                                onTarget?.(fighter.id);
                            }}
                          >
                            <PixelSprite
                              fighter={fighter}
                              player={isPlayerTeam(state.setup, fighter.id)}
                            />
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <footer className="arena-foot">
        <span>
          <i className="legend player" /> Grupo jugador
        </span>
        <span>
          <i className="legend enemy" /> Enemigos
        </span>
        <span className="model-label">
          {state.setup.rules.calculationVersion
            ? "Resistencia · ensayo"
            : state.setup.rules.resistance
              ? "Histórico · Resistencia experimental"
              : "Modelo histórico anterior a Resistencia"}
        </span>
      </footer>
    </section>
  );
}

export function Resource({
  label,
  value,
  max,
  kind,
}: {
  label: string;
  value: number;
  max: number;
  kind: string;
}) {
  return (
    <div className={"combat-resource " + kind}>
      <span>{label}</span>
      <strong>
        {value} / {max}
      </strong>
      <progress
        value={Math.max(0, value)}
        max={Math.max(1, max)}
        aria-label={label}
      />
    </div>
  );
}
export function Conditions({ actor }: { actor: Actor }) {
  const { fighter } = actor;
  const states = [
    fighter.health <= 0
      ? actor.stabilized
        ? "Estabilizado"
        : "Incapacitado"
      : null,
    fighter.recovery === "none" ? null : "Tomando aliento",
    fighter.vigor === 0 && !fighter.vigorAbsent ? "Fatiga · 0 Vigor" : null,
    actor.preparation?.guardUntil
      ? "Guardia · hasta el siguiente turno propio"
      : null,
    actor.preparation?.aimTurn
      ? actor.preparation.aimTurn === actor.preparation.turn
        ? "Apuntar · disponible este turno, caduca al terminar"
        : "Apuntar · disponible el próximo turno propio"
      : null,
    ...(fighter.conditions?.map((condition) => condition.label) ?? []),
  ].filter(Boolean);
  return states.length ? (
    <p className="combat-conditions">{states.join(" · ")}</p>
  ) : null;
}
export function EnemyPanel({
  state,
  name,
  active,
  onSelect,
  selectable,
  targets = [],
  selectedTarget,
  onTarget,
  onInspect,
  detailed = false,
}: {
  state: TacticalState;
  name: Name;
  active: string;
  onSelect: (id: string) => void;
  selectable: boolean;
  targets?: string[];
  selectedTarget?: string | null;
  onTarget?: (id: string) => void;
  onInspect?: (id: string) => void;
  detailed?: boolean;
}) {
  return (
    <aside className="pane enemy-panel" aria-label="Enemigos">
      <header className="pane-head">
        <h2>Enemigos</h2>
      </header>
      <div className="combat-enemies">
        {state.actors
          .filter(({ fighter }) => !isPlayerTeam(state.setup, fighter.id))
          .map((actor) => {
            const { fighter, zone } = actor;
            const group = state.groups.findIndex((ids) =>
              ids.includes(fighter.id),
            );
            return (
              <article
                onClick={() => onInspect?.(fighter.id)}
                data-incapacitated={
                  (detailed && fighter.health <= 0) || undefined
                }
                data-inspected={
                  (detailed && selectedTarget === fighter.id) || undefined
                }
                key={fighter.id}
                className={
                  "combat-card " +
                  (fighter.id === active ? "combat-active " : "") +
                  (targets.includes(fighter.id) ? "targetable" : "")
                }
              >
                <div className="combat-identity">
                  <PixelSprite player={false} fighter={fighter} />
                  <div>
                    <h3>{name(fighter.id)}</h3>
                    <p>
                      Zona {zone} · Fase {group + 1}
                    </p>
                  </div>
                </div>
                <Resource
                  label="Salud"
                  value={fighter.health}
                  max={fighter.healthMax}
                  kind="hp"
                />
                {!(detailed && fighter.vigorAbsent) && (
                  <Resource
                    label="Vigor"
                    value={fighter.vigor}
                    max={fighter.vigorMax}
                    kind="vp"
                  />
                )}
                {detailed && (
                  <>
                    {fighter.mentalHealth !== undefined &&
                      fighter.mentalHealthMax !== undefined && (
                        <Resource
                          label="Salud Mental"
                          value={fighter.mentalHealth}
                          max={fighter.mentalHealthMax}
                          kind="mp"
                        />
                      )}
                    <p>Resistencia {totalBodyResistance(fighter)}</p>
                    <p>
                      {(() => {
                        const player = state.actors.find(
                          (a) => a.fighter.id === state.setup.player,
                        )!;
                        const distance = tacticalDistance(
                          state,
                          player.zone,
                          zone,
                        );
                        return distance === 0
                          ? "Cerca"
                          : distance === 1
                            ? "Lejos"
                            : "Muy Lejos";
                      })()}
                    </p>
                    {fighter.vigorAbsent && <p>Sin reserva de Vigor</p>}
                    {fighter.health <= 0 && <p>Fuera de combate</p>}
                    <button
                      aria-pressed={selectedTarget === fighter.id}
                      onClick={() => onInspect?.(fighter.id)}
                    >
                      Ver {name(fighter.id)}
                    </button>
                  </>
                )}
                <Conditions actor={actor} />
                {targets.includes(fighter.id) && (
                  <button
                    type="button"
                    aria-pressed={selectedTarget === fighter.id}
                    onClick={() => onTarget?.(fighter.id)}
                  >
                    {state.setup.rules.attackProfilesVersion
                      ? "Elegir objetivo"
                      : "Apuntar"}
                  </button>
                )}
                {selectable &&
                  getLegalActions(state, fighter.id).length > 0 && (
                    <button
                      type="button"
                      aria-pressed={active === fighter.id}
                      onClick={() => onSelect(fighter.id)}
                    >
                      Seleccionar
                    </button>
                  )}
              </article>
            );
          })}
      </div>
    </aside>
  );
}

const commands = [
  { id: "technology", label: "Tecnología" },
  { id: "attack", label: "Atacar" },
  { id: "equipHands", label: "Cambiar arma" },
  { id: "move", label: "Mover" },
  { id: "standUp", label: "Levantarse" },
  { id: "run", label: "Correr" },
  { id: "breathe", label: "Respirar" },
  { id: "recover", label: "Tomar aliento" },
  { id: "guard", label: "Adoptar Guardia (+2 Vigor)" },
  { id: "aim", label: "Apuntar (+2 Vigor)" },
  { id: "feint", label: "Amagar (+2 Vigor)" },
  { id: "prepareReactive", label: "Ataque" },
  { id: "prepareBreathe", label: "Preparar Respirar" },
  { id: "weaponControl", label: "Ajustar arma" },
  { id: "flee", label: "Escapar" },
  { id: "sneak", label: "Escabullirse" },
  { id: "throwWeapon", label: "Arrojar arma" },
  { id: "sweep", label: "Barrido" },
  { id: "kick", label: "Patear" },
  { id: "stabilize", label: "Estabilizar" },
  { id: "defend", label: "Defender" },
  { id: "opportunity", label: "Reaccionar" },
  { id: "end", label: "Terminar turno" },
] as const;
export type Command = (typeof commands)[number]["id"];

const commandAction: Partial<Record<Command, "major" | "minor">> = {
  attack: "major",
  equipHands: "minor",
  move: "minor",
  standUp: "minor",
  run: "major",
  breathe: "minor",
  recover: "major",
  guard: "major",
  aim: "major",
  feint: "major",
  prepareReactive: "major",
  prepareBreathe: "minor",
  flee: "major",
  sneak: "major",
  sweep: "major",
  throwWeapon: "major",
  kick: "minor",
  stabilize: "major",
};

function ActionIcon({ cost }: { cost?: "major" | "minor" | "none" }) {
  if (!cost || cost === "none") return null;
  return (
    <span
      className="command-action-icon"
      role="img"
      aria-label={actionCostLabels[cost]}
    >
      {cost === "major" ? "◆" : "◇"}
    </span>
  );
}

export function CommandMenu({
  state,
  active,
  manual,
  actionName,
  onAction,
  heading,
  category,
  onCategory,
  attackWeaponId,
  attackActionCost,
  attackProfile,
  returnToAttack = false,
}: {
  state: TacticalState;
  active: string;
  manual: boolean;
  actionName: (action: CombatAction) => string;
  onAction: (action: CombatAction) => void;
  heading: string;
  category: Command | null;
  onCategory: (
    command: Command | null,
    weaponId?: string,
    cost?: "minor",
    profile?: AttackProfileId,
  ) => void;
  attackProfile?: AttackProfileId;
  attackActionCost?: "minor";
  attackWeaponId?: string;
  returnToAttack?: boolean;
}) {
  const [proposedHands, setProposedHands] = useState<ReturnType<
    typeof handLoadout
  > | null>(null);
  const [technologyConfirmation, setTechnologyConfirmation] =
    useState<CombatAction | null>(null);
  const [groupIndex, setGroupIndex] = useState<number | null>(
    returnToAttack ? 0 : null,
  );
  const legal = getLegalActions(state, active);
  const current = state.actors.find((actor) => actor.fighter.id === active);
  const reason = actionBlockReasons(state, active);
  const reaction =
    !!state.pending ||
    !!state.feint ||
    !!state.counter ||
    !!state.opportunities?.continuation;
  const queuedReaction = state.opportunities?.continuation;
  const reachAdvantage =
    !state.counter &&
    (queuedReaction?.reason === "reach-advantage" ||
      queuedReaction?.action.kind === "attack");
  const provoking = state.actors.find(
    (a) => a.fighter.id === queuedReaction?.action.actor,
  )?.fighter;
  const incomingWeaponId =
    queuedReaction?.action.kind === "attack"
      ? queuedReaction.action.weaponId
      : undefined;
  const incomingWeapon =
    provoking && queuedReaction?.action.kind === "attack"
      ? incomingWeaponId
        ? equippedAttacks(provoking).find(
            (w) => w.weaponId === incomingWeaponId,
          )?.item.model
        : attackWeapon(provoking)
      : undefined;
  const reactingWeapon = current && attackWeapon(current.fighter);
  const describeAction = (action: CombatAction) =>
    action.kind === "opportunity" && state.counter
      ? action.accept
        ? "Ejecutar " +
          (state.counter.talent === "riposte"
            ? "Riposta"
            : "Contraataque Ágil") +
          " · " +
          attackVigorCost(
            equippedAttacks(current!.fighter).find(
              (e) => e.weaponId === state.counter?.weaponId,
            )!.item.model,
          ) +
          " Vigor"
        : "Pasar reacción"
      : action.kind === "opportunity" && reachAdvantage
        ? action.accept
          ? "Atacar primero" +
            (action.profile
              ? " · " +
                {
                  contained: "Contenido",
                  precise: "Preciso",
                  special: "Especial",
                }[action.profile]
              : "")
          : "Ceder ventaja"
        : actionName(action);
  const activeCategory =
    state.pending || state.feint
      ? "defend"
      : reaction
        ? "opportunity"
        : category;
  const editor =
    activeCategory === "equipHands" || activeCategory === "prepareReactive";
  function backFromEditor() {
    setProposedHands(null);
    onCategory(null);
    setGroupIndex(activeCategory === "equipHands" ? 0 : 4);
  }
  const [preparedWeapon, setPreparedWeapon] = useState<string | undefined>();
  const [onEntry, setOnEntry] = useState(false);
  const [onAttack, setOnAttack] = useState(false);
  const [injection, setInjection] = useState<"stamina" | "medical" | null>(
    null,
  );
  const injectionOptions = legal.filter(
    (action) => action.kind === "inject" && action.item === injection,
  );
  const options = legal.filter((action) => action.kind === activeCategory);
  const selectedPreparedWeapon = options.some(
    (action) =>
      action.kind === "prepareReactive" && action.weaponId === preparedWeapon,
  )
    ? preparedWeapon
    : options.find((action) => action.kind === "prepareReactive")?.kind ===
        "prepareReactive"
      ? (
          options.find(
            (action) => action.kind === "prepareReactive",
          ) as Extract<CombatAction, { kind: "prepareReactive" }>
        ).weaponId
      : undefined;
  const groups: { label: string; ids: Command[] }[] = reaction
    ? [
        {
          label: "Reacción",
          ids: [state.pending || state.feint ? "defend" : "opportunity"],
        },
      ]
    : [
        { label: "Ataque", ids: ["attack", "weaponControl", "equipHands"] },
        { label: "Movimiento", ids: ["move", "run", "standUp", "flee"] },
        {
          label: "Habilidades y maniobras",
          ids: [
            "sneak",
            "kick",
            "sweep",
            "throwWeapon",
            "stabilize",
            ...(state.setup.rules.preparationsVersion
              ? (["guard", "aim", "feint"] as const)
              : []),
          ],
        },
        { label: "Objetos", ids: [] },
        { label: "Preparar acción", ids: ["prepareReactive"] },
      ];
  const unavailable = (id: Command) => {
    if (
      !current?.major &&
      [
        "attack",
        "run",
        "recover",
        "guard",
        "aim",
        "feint",
        "prepareReactive",
        "stabilize",
        "flee",
      ].includes(id)
    )
      return "Acción Mayor utilizada";
    if (!current?.minor && ["move", "breathe"].includes(id))
      return "Acción Menor utilizada";
    if (id === "move" || id === "run") return "Sin destinos disponibles";
    if (id === "feint")
      return "Necesita un adversario visible Cerca con Intuición definida";
    if (
      (id === "prepareReactive" || id === "prepareBreathe") &&
      state.setup.disabled.preparedActions
    )
      return "Preparación desactivada";
    if (
      (id === "prepareReactive" || id === "prepareBreathe") &&
      current?.prepared
    )
      return "Ya hay una acción preparada";
    if (id === "throwWeapon")
      return state.setup.rules.weaponDomainPolicy
        ? "Requiere arma arrojadiza compatible, Resistencia configurada, Vigor y un blanco Cerca o Lejos"
        : "Requiere Arrojadiza, habilidad y Resistencia configuradas, Vigor y un blanco Cerca o Lejos";
    if (id === "sweep")
      return "Requiere un arma a dos manos, Vigor y un enemigo en la zona";
    if (
      id === "prepareReactive" &&
      current?.fighter.energy?.mode === "powered" &&
      state.setup.rules.attackProfilesVersion
    )
      return "Apagá el Diskos para preparar un ataque físico contenido o preciso";
    if (id === "stabilize")
      return "Requiere Primeros Auxilios y un blanco en Agonía";
    const label =
      id === "flee" ? "Huir" : commands.find((item) => item.id === id)?.label;
    return (
      reason.find((item) => item.action === label)?.reason ??
      (reaction
        ? "Hay una reacción pendiente"
        : "Acción no disponible en este turno")
    );
  };
  const choosingTarget =
    (activeCategory === "attack" &&
      (!state.setup.rules.attackProfilesVersion || !!attackProfile)) ||
    activeCategory === "throwWeapon" ||
    activeCategory === "feint" ||
    activeCategory === "technology";
  const choosingZone = activeCategory === "move" || activeCategory === "run";
  return (
    <details
      className="dock-commands"
      open={!choosingTarget && !choosingZone}
      key={heading}
    >
      <summary>
        {heading}
        {choosingTarget
          ? " · Elegí objetivo"
          : choosingZone
            ? " · Elegí destino"
            : ""}
      </summary>
      <section className="pane command-pane">
        {manual && !state.outcome && (
          <div className="command-body">
            {!reaction && (
              <p className="command-resources">
                <span data-used={!current?.major}>◆ Mayor</span>{" "}
                <span data-used={!current?.minor}>◇ Menor</span>
              </p>
            )}
            <div className="command-content">
              {!reaction && groupIndex === 0 && current?.fighter.technology && (
                <section
                  className="technology-commands"
                  aria-label="Dispositivo corporal"
                >
                  <strong>
                    {current.fighter.technology.model.kind === "dragon"
                      ? "Aliento de Dragón"
                      : "Bobina Eléctrica"}
                  </strong>
                  <small>
                    Cargas {current.fighter.technology.remaining}/
                    {current.fighter.technology.model.capacity}
                    {current.fighter.technology.model.kind === "coil"
                      ? current.fighter.technology.active
                        ? " · Activa"
                        : " · Apagada"
                      : " · Mayor · 2 Vigor · 1 carga"}
                  </small>
                  {current.fighter.technology.model.kind === "dragon" ? (
                    (["projection", "projectile"] as const).map((mode) => {
                      const model =
                        mode === "projection"
                          ? current.fighter.technology!.model.area
                          : current.fighter.technology!.model.projectile;
                      const action = legal.find(
                        (a) => a.kind === "technology" && a.mode === mode,
                      );
                      return (
                        <button
                          key={mode}
                          disabled={!action}
                          onClick={() => {
                            if (!action) return;
                            if (mode === "projection")
                              setTechnologyConfirmation(action);
                            else onCategory("technology");
                          }}
                        >
                          <span>
                            ◆{" "}
                            {mode === "projection"
                              ? "Proyección ígnea · Área Cerca"
                              : "Proyectil ígneo · Objetivo visible"}
                          </span>
                          {model && (
                            <small>
                              Habilidad{" "}
                              {attackSkill(current.fighter, model).capacity}% ·{" "}
                              {model.damage.toUpperCase()} | +
                              {model.halfExtra.toUpperCase()} | +
                              {model.quarterExtra.toUpperCase()}
                            </small>
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <button
                      disabled={!legal.some((a) => a.kind === "technology")}
                      onClick={() => {
                        const a = legal.find((a) => a.kind === "technology");
                        if (a) onAction(a);
                      }}
                    >
                      ◇{" "}
                      {current.fighter.technology.active
                        ? "Desactivar"
                        : "Activar"}{" "}
                      Bobina · 0 Vigor
                    </button>
                  )}
                  {current.fighter.technology.model.kind === "dragon" && (
                    <small>
                      La proyección afecta a aliados. Sin recarga durante el
                      intento.
                    </small>
                  )}
                </section>
              )}
              {!reaction &&
                groupIndex === 0 &&
                legal
                  .filter((a) => a.kind === "creatureArea")
                  .map((a) => (
                    <button key={JSON.stringify(a)} onClick={() => onAction(a)}>
                      ◆ Rodar · Área · 3 Vigor
                    </button>
                  ))}
              {technologyConfirmation && (
                <CombatDialog
                  title="Confirmar proyección ígnea"
                  initialFocusTitle
                  onClose={() => setTechnologyConfirmation(null)}
                >
                  <p>
                    Afectará a todos los demás ocupantes vivos de tu zona,
                    incluidos aliados. Cuesta una Mayor, 2 Vigor y 1 carga,
                    aunque falle.
                  </p>
                  <button
                    className="accent"
                    onClick={() => {
                      onAction(technologyConfirmation);
                      setTechnologyConfirmation(null);
                    }}
                  >
                    Proyectar fuego
                  </button>
                  <button onClick={() => setTechnologyConfirmation(null)}>
                    Cancelar
                  </button>
                </CombatDialog>
              )}
              {!editor && !reaction && (
                <nav className="command-list" aria-label="Comandos">
                  {groups.map((group, index) => (
                    <section key={group.label} className="command-group">
                      {!reaction && groupIndex === null && (
                        <button
                          type="button"
                          onClick={() => setGroupIndex(index)}
                        >
                          {group.label}
                        </button>
                      )}
                      {!reaction && groupIndex === index && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupIndex(null);
                            onCategory(null);
                          }}
                        >
                          ← Volver
                        </button>
                      )}
                      {(reaction || groupIndex === index) &&
                        commands
                          .filter((item) => group.ids.includes(item.id))
                          .sort((a, b) =>
                            group.label === "Ataque"
                              ? group.ids.indexOf(a.id) -
                                group.ids.indexOf(b.id)
                              : 0,
                          )
                          .map((item) => {
                            const matching = legal.filter(
                              (action) => action.kind === item.id,
                            );
                            if (item.id === "standUp" && !matching.length)
                              return null;
                            if (item.id === "throwWeapon" && current) {
                              const slots = ["weapon", "reserve"] as const;
                              return slots.map((slot) => {
                                const weapon =
                                  slot === "weapon"
                                    ? current.fighter.weapon
                                    : reserveWeapon(current.fighter);
                                if (!weapon?.model.throwable) return null;
                                const enabled = matching.some(
                                  (action) =>
                                    action.kind === "throwWeapon" &&
                                    action.slot === slot,
                                );
                                return (
                                  <button
                                    type="button"
                                    key={item.id + slot}
                                    disabled={!enabled}
                                    title={
                                      !enabled
                                        ? unavailable(item.id)
                                        : undefined
                                    }
                                    onClick={() =>
                                      onCategory("throwWeapon", slot)
                                    }
                                  >
                                    <ActionIcon cost="major" />
                                    Arrojar {weapon.model.label}
                                    <small>
                                      {attackCost[weapon.model.category]} Vigor
                                      · {weapon.model.damage.toUpperCase()} +
                                      1D6
                                    </small>
                                  </button>
                                );
                              });
                            }
                            if (item.id === "attack" && current) {
                              const { fighter } = current;
                              const weapons = equippedAttacks(fighter).flatMap(
                                ({ item, weaponId }) => [
                                  {
                                    model: item.model,
                                    id: weaponId,
                                    cost: undefined as "minor" | undefined,
                                  },
                                  ...(matching.some(
                                    (a) =>
                                      a.kind === "attack" &&
                                      a.weaponId === weaponId &&
                                      a.actionCost === "minor",
                                  )
                                    ? [
                                        {
                                          model: item.model,
                                          id: weaponId,
                                          cost: "minor" as const,
                                        },
                                      ]
                                    : []),
                                ],
                              );
                              if (state.setup.rules.attackProfilesVersion) {
                                return (
                                  <div
                                    key="flat-attacks"
                                    className="flat-weapon-attacks"
                                  >
                                    {weapons
                                      .filter(
                                        (w) =>
                                          !usesDaggerPair(fighter) ||
                                          (w.cost === "minor"
                                            ? handLoadout(fighter).left ===
                                              "weapon"
                                              ? !w.id
                                              : !!w.id
                                            : handLoadout(fighter).right ===
                                                "weapon"
                                              ? !w.id
                                              : !!w.id),
                                      )
                                      .flatMap(({ model, id, cost }) => {
                                        const modes =
                                          !id && fighter.energy?.fallback
                                            ? [
                                                fighter.energy.fallback,
                                                fighter.weapon.model,
                                              ]
                                            : [model];
                                        return modes.map((mode) => (
                                          <AttackProfileOptions
                                            key={
                                              mode.id +
                                              ":" +
                                              (id ?? "primary") +
                                              ":" +
                                              (cost ?? "major")
                                            }
                                            compact
                                            state={state}
                                            actor={active}
                                            weaponId={id}
                                            cost={cost}
                                            modelOverride={mode}
                                            selected={
                                              attackWeaponId === id &&
                                              attackActionCost === cost
                                                ? attackProfile
                                                : undefined
                                            }
                                            legal={legal}
                                            inactiveReason={
                                              mode.id === model.id
                                                ? undefined
                                                : mode.attackProfiles?.mode ===
                                                    "powered"
                                                  ? "Requiere encender el Diskos (◇ Menor)"
                                                  : "Requiere apagar el Diskos (◇ Menor)"
                                            }
                                            onSelect={(profile) =>
                                              onCategory(
                                                "attack",
                                                id,
                                                cost,
                                                profile,
                                              )
                                            }
                                          />
                                        ));
                                      })}
                                  </div>
                                );
                              }
                              const resistance =
                                state.setup.rules.resistance?.[fighter.id];
                              return weapons
                                .filter(
                                  (w) =>
                                    !usesDaggerPair(fighter) ||
                                    (w.cost === "minor"
                                      ? handLoadout(fighter).left === "weapon"
                                        ? !w.id
                                        : !!w.id
                                      : handLoadout(fighter).right === "weapon"
                                        ? !w.id
                                        : !!w.id),
                                )
                                .map(({ model, id, cost }) => {
                                  const weaponSkill =
                                    resistance?.weaponSkills?.[model.id];
                                  const skill = state.setup.rules
                                    .calculationVersion
                                    ? attackSkill(fighter, model).capacity
                                    : weaponSkill
                                      ? weaponSkill.attribute +
                                        weaponSkill.mastery
                                      : resistance
                                        ? resistance.associatedAttribute +
                                          resistance.mastery
                                        : fighter.mastery;
                                  const enabled = matching.some(
                                    (action) =>
                                      action.kind === "attack" &&
                                      action.weaponId === id &&
                                      action.actionCost === cost,
                                  );
                                  return (
                                    <button
                                      type="button"
                                      className="command-attack-option"
                                      key={
                                        model.id +
                                        ":" +
                                        (id ?? "primary") +
                                        ":" +
                                        (cost ?? "major")
                                      }
                                      aria-pressed={
                                        activeCategory === "attack" &&
                                        attackWeaponId === id &&
                                        attackActionCost === cost
                                      }
                                      disabled={!enabled}
                                      title={
                                        !enabled
                                          ? unavailable("attack")
                                          : undefined
                                      }
                                      onClick={() =>
                                        onCategory("attack", id, cost)
                                      }
                                    >
                                      <span>
                                        <span>
                                          <ActionIcon cost={cost ?? "major"} />
                                          {usesDaggerPair(fighter)
                                            ? "Atacar con dos dagas"
                                            : "Atacar con " + model.label}
                                        </span>
                                        <small>
                                          {state.setup.rules
                                            .attackProfilesVersion
                                            ? "Elegir perfil"
                                            : `${attackVigorCost(model)} Vigor`}
                                        </small>
                                      </span>
                                      <small className="command-attack-stats">
                                        <span>
                                          {state.setup.rules.weaponDomainPolicy
                                            ? "Dominio " +
                                              attackSkill(fighter, model)
                                                .mastery +
                                              " · Capacidad "
                                            : "Habilidad "}
                                          {skill}%
                                        </span>
                                        <span aria-label="Daño base, adicional a mitad y adicional a cuarto">
                                          {model.damage.toUpperCase()} | +
                                          {model.halfExtra.toUpperCase()} | +
                                          {model.quarterExtra.toUpperCase()}
                                        </span>
                                      </small>
                                    </button>
                                  );
                                });
                            }
                            if (
                              item.id === "weaponControl" &&
                              !current?.fighter.energy?.controls
                            )
                              return null;
                            if (
                              item.id === "weaponControl" &&
                              current?.fighter.energy?.controls
                            ) {
                              const energy = current.fighter.energy,
                                controls = energy.controls!;
                              const operations = [
                                energy.mode === "off" ? "powerOn" : "powerOff",
                                energy.extended ? "retract" : "extend",
                              ] as const;
                              return operations
                                .filter((operation) => controls[operation])
                                .map((operation) => {
                                  const action = matching.find(
                                    (a) =>
                                      a.kind === "weaponControl" &&
                                      a.operation === operation,
                                  );
                                  const control = controls[operation]!;
                                  const diskos =
                                    current.fighter.weapon.model.id.startsWith(
                                      "diskos-",
                                    );
                                  return (
                                    <button
                                      type="button"
                                      className="command-attack-option"
                                      key={operation}
                                      disabled={!action}
                                      title={
                                        !action
                                          ? operation === "powerOn" &&
                                            energy.remaining === 0
                                            ? "Sin Energía disponible"
                                            : !current[
                                                  control.action as
                                                    "minor" | "major"
                                                ]
                                              ? "Acción utilizada"
                                              : "Modo no disponible"
                                          : undefined
                                      }
                                      onClick={() => {
                                        if (action) onAction(action);
                                      }}
                                    >
                                      <span className="command-attack-title">
                                        <ActionIcon cost={control.action} />
                                        <span>
                                          {weaponControlLabels[operation]}
                                          {operation === "powerOn" ||
                                          operation === "powerOff"
                                            ? diskos
                                              ? " Diskos"
                                              : " arma"
                                            : ""}
                                        </span>
                                        {control.vigor > 0 && (
                                          <small>{control.vigor} Vigor</small>
                                        )}
                                      </span>
                                      {operation === "powerOn" && (
                                        <small className="command-attack-meta">
                                          Energía{" "}
                                          {energy.remaining ?? "sin límite"}
                                          {energy.capacity !== null
                                            ? ` / ${energy.capacity}`
                                            : ""}{" "}
                                          ·{" "}
                                          {
                                            current.fighter.weapon.model
                                              .energyPerAttack
                                          }{" "}
                                          por ataque encendido
                                        </small>
                                      )}
                                    </button>
                                  );
                                });
                            }
                            if (item.id === "equipHands") {
                              return (
                                <button
                                  type="button"
                                  className="command-attack-option"
                                  key={item.id}
                                  disabled={!matching.length}
                                  title={
                                    !matching.length
                                      ? !current?.minor
                                        ? "Acción Menor usada"
                                        : "Arma o equipo incompatible"
                                      : undefined
                                  }
                                  onClick={() => {
                                    setProposedHands(
                                      handLoadout(current!.fighter),
                                    );
                                    onCategory("equipHands");
                                  }}
                                >
                                  <ActionIcon cost="minor" />
                                  Cambiar arma
                                </button>
                              );
                            }
                            const blocked = !matching.length;
                            const weapon =
                              current && attackWeapon(current.fighter);
                            const cost =
                              item.id === "sneak"
                                ? state.setup.maneuvers?.sneakVigor + " Vigor"
                                : item.id === "kick"
                                  ? state.setup.maneuvers?.kickVigor + " Vigor"
                                  : item.id === "attack"
                                    ? weapon
                                      ? attackCost[weapon.category] + " Vigor"
                                      : null
                                    : item.id === "prepareReactive"
                                      ? "Vigor al activarse"
                                      : [
                                            "move",
                                            "run",
                                            "breathe",
                                            "recover",
                                            "flee",
                                            "prepareReactive",
                                            "prepareBreathe",
                                            "stabilize",
                                          ].includes(item.id)
                                        ? "0 Vigor"
                                        : null;
                            return (
                              <button
                                type="button"
                                key={item.id}
                                aria-pressed={item.id === activeCategory}
                                disabled={blocked}
                                title={
                                  blocked ? unavailable(item.id) : undefined
                                }
                                onClick={() => {
                                  if (
                                    matching.length === 1 &&
                                    ![
                                      "move",
                                      "run",
                                      "attack",
                                      "weaponControl",
                                      "prepareReactive",
                                    ].includes(item.id)
                                  ) {
                                    onAction(matching[0]!);
                                  } else {
                                    onCategory(item.id);
                                  }
                                }}
                              >
                                <span>
                                  <span>
                                    <ActionIcon cost={commandAction[item.id]} />
                                    {item.label}
                                  </span>
                                  {cost && <small>{cost}</small>}
                                </span>
                                {blocked && (
                                  <small className="command-block">
                                    {unavailable(item.id)}
                                  </small>
                                )}
                              </button>
                            );
                          })}
                    </section>
                  ))}
                </nav>
              )}
              {!reaction && groupIndex === 3 && (
                <div className="command-options">
                  {(["stamina", "medical"] as const).map((item) => {
                    const stock = current?.fighter.injections?.[item] ?? 0;
                    const choices = legal.filter(
                      (action) =>
                        action.kind === "inject" && action.item === item,
                    );
                    return (
                      <button
                        key={item}
                        type="button"
                        disabled={!choices.length}
                        title={
                          !stock
                            ? "Sin unidades"
                            : !current?.minor
                              ? "Acción Menor usada"
                              : undefined
                        }
                        onClick={() => {
                          if (choices.length === 1) onAction(choices[0]!);
                          else setInjection(item);
                        }}
                      >
                        {"◇ "}
                        {item === "stamina"
                          ? "Inyección de estamina"
                          : "Inyección médica"}{" "}
                        {"×"}
                        {stock}
                        <small>
                          {item === "stamina"
                            ? "Recupera todo el Vigor"
                            : "Recupera 2d6 + 4 Salud"}
                        </small>
                      </button>
                    );
                  })}
                  {injectionOptions.length > 1 &&
                    injectionOptions.map((action) => (
                      <button
                        type="button"
                        key={JSON.stringify(action)}
                        onClick={() => {
                          setInjection(null);
                          onAction(action);
                        }}
                      >
                        {describeAction(action)}
                      </button>
                    ))}
                </div>
              )}
              <div className="command-detail">
                {editor && (
                  <div className="command-level-heading">
                    <button type="button" onClick={backFromEditor}>
                      ← Volver
                    </button>
                    <h2 className="command-detail-heading">
                      {activeCategory === "equipHands"
                        ? "Cambiar arma"
                        : "Preparar ataque"}
                    </h2>
                  </div>
                )}
                {state.pending && (
                  <p>Impacto confirmado. El daño se tira después de decidir.</p>
                )}
                {activeCategory === "equipHands" && current ? (
                  <fieldset className="command-options">
                    <legend>Equipo de manos</legend>
                    {(["right", "left"] as const).map((hand) => (
                      <label key={hand}>
                        {hand === "right" ? "Mano derecha" : "Mano izquierda"}
                        <select
                          value={
                            (proposedHands ?? handLoadout(current.fighter))[
                              hand
                            ] ?? ""
                          }
                          onChange={(event) => {
                            const slot = (event.target.value ||
                              null) as ReturnType<typeof handLoadout>["right"];
                            const other = hand === "right" ? "left" : "right";
                            const previous =
                              proposedHands ?? handLoadout(current.fighter);
                            const item =
                              slot === "weapon"
                                ? current.fighter.weapon
                                : slot === "reserve"
                                  ? reserveWeapon(current.fighter)
                                  : null;
                            setProposedHands(
                              item?.model.twoHanded
                                ? { right: slot, left: slot }
                                : {
                                    ...previous,
                                    [hand]: slot,
                                    ...(previous.right === previous.left &&
                                    previous.right
                                      ? { [other]: null }
                                      : {}),
                                  },
                            );
                          }}
                        >
                          <option value="">Libre</option>
                          <option value="weapon">
                            {current.fighter.weapon.model.label}
                          </option>
                          {reserveWeapon(current.fighter) && (
                            <option value="reserve">
                              {reserveWeapon(current.fighter)!.model.label}
                            </option>
                          )}
                          {current.fighter.shield && (
                            <option value="shield">
                              {current.fighter.shield.model.label}
                            </option>
                          )}
                        </select>
                      </label>
                    ))}
                    <button
                      type="button"
                      disabled={
                        !options.some(
                          (action) =>
                            action.kind === "equipHands" &&
                            action.right === proposedHands?.right &&
                            action.left === proposedHands?.left,
                        )
                      }
                      onClick={() => {
                        const action = options.find(
                          (action) =>
                            action.kind === "equipHands" &&
                            action.right === proposedHands?.right &&
                            action.left === proposedHands?.left,
                        );
                        if (action) onAction(action);
                      }}
                    >
                      Equipar
                    </button>
                    <button type="button" onClick={backFromEditor}>
                      Cancelar
                    </button>
                  </fieldset>
                ) : activeCategory === "attack" ||
                  activeCategory === "feint" ||
                  activeCategory === "throwWeapon" ? (
                  <p>Seleccioná un enemigo en el mapa o en el panel lateral.</p>
                ) : activeCategory ? (
                  <>
                    {!editor && !reaction && (
                      <h2 className="command-detail-heading">
                        {
                          commands.find((item) => item.id === activeCategory)
                            ?.label
                        }
                      </h2>
                    )}
                    {activeCategory === "move" ||
                    activeCategory === "run" ||
                    activeCategory === "sneak" ? (
                      <p>
                        Elegí un destino resaltado. Salir del alcance enemigo
                        puede provocar ataques de oportunidad.
                      </p>
                    ) : activeCategory === "prepareReactive" ? (
                      <fieldset className="command-options">
                        <legend>Ataque preparado</legend>
                        {state.setup.rules.attackProfilesVersion && (
                          <AttackProfileOptions
                            state={state}
                            actor={active}
                            weaponId={selectedPreparedWeapon}
                            selected={attackProfile}
                            legal={legal}
                            kind="prepareReactive"
                            onSelect={(profile) =>
                              onCategory(
                                "prepareReactive",
                                selectedPreparedWeapon,
                                undefined,
                                profile,
                              )
                            }
                          />
                        )}
                        <label>
                          Arma
                          <select
                            value={selectedPreparedWeapon ?? ""}
                            onChange={(event) =>
                              setPreparedWeapon(event.target.value || undefined)
                            }
                          >
                            {equippedAttacks(current!.fighter)
                              .filter(({ weaponId }) =>
                                options.some(
                                  (action) =>
                                    action.kind === "prepareReactive" &&
                                    action.weaponId === weaponId,
                                ),
                              )
                              .map(({ item, weaponId }) => (
                                <option
                                  key={item.model.id}
                                  value={weaponId ?? ""}
                                >
                                  {item.model.label}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={onEntry}
                            onChange={(event) =>
                              setOnEntry(event.target.checked)
                            }
                          />{" "}
                          Cuando un enemigo entra en mi zona
                        </label>
                        <label>
                          <input
                            type="checkbox"
                            checked={onAttack}
                            onChange={(event) =>
                              setOnAttack(event.target.checked)
                            }
                          />{" "}
                          Cuando un enemigo me ataca
                        </label>
                        <button
                          type="button"
                          disabled={
                            !options.length ||
                            (!onEntry && !onAttack) ||
                            (!!state.setup.rules.attackProfilesVersion &&
                              !attackProfile)
                          }
                          onClick={() => {
                            const trigger =
                              onEntry && onAttack
                                ? "either"
                                : onEntry
                                  ? "enemyEnters"
                                  : "incomingAttack";
                            const action = options.find(
                              (item) =>
                                item.kind === "prepareReactive" &&
                                item.trigger === trigger &&
                                item.weaponId === selectedPreparedWeapon &&
                                (!state.setup.rules.attackProfilesVersion ||
                                  item.profile === attackProfile),
                            );
                            if (action) onAction(action);
                          }}
                        >
                          <ActionIcon cost="major" />
                          Preparar ataque
                        </button>
                      </fieldset>
                    ) : (
                      <>
                        {reaction &&
                          reachAdvantage &&
                          reactingWeapon &&
                          incomingWeapon && (
                            <p className="reaction-context">
                              <strong>
                                Ventaja de alcance ·{" "}
                                {reach[reactingWeapon.reach]} &gt;{" "}
                                {reach[incomingWeapon.reach]}
                              </strong>
                              <small>
                                {reactingWeapon.label}
                                {current?.fighter.energy?.extended
                                  ? " (mango extendido)"
                                  : ""}{" "}
                                frente a {incomingWeapon.label}
                              </small>
                            </p>
                          )}
                        <div
                          className={
                            "command-options" +
                            (reaction ? " reaction-options" : "")
                          }
                        >
                          {options.map((action) => {
                            const cost =
                              current && action.kind === "weaponControl"
                                ? weaponControlCost(
                                    current.fighter,
                                    action.operation,
                                  )
                                : null;
                            const reactionModel =
                              action.kind === "opportunity" && action.accept
                                ? equippedAttacks(current!.fighter).find(
                                    (w) =>
                                      w.weaponId === state.counter?.weaponId,
                                  )?.item.model
                                : undefined;
                            const reactionProfile =
                              action.kind === "opportunity"
                                ? reactionModel?.attackProfiles?.profiles.find(
                                    (p) => p.id === action.profile,
                                  )
                                : undefined;
                            return (
                              <button
                                type="button"
                                key={JSON.stringify(action)}
                                onClick={() => onAction(action)}
                              >
                                <span className="reaction-option-title">
                                  {reactionModel && (
                                    <WeaponSprite
                                      catalogId={reactionModel.id}
                                      size={24}
                                    />
                                  )}
                                  <ActionIcon
                                    cost={
                                      cost?.action ??
                                      commandAction[action.kind as Command]
                                    }
                                  />
                                  {describeAction(action)}
                                </span>
                                {reactionModel && reactionProfile && (
                                  <small>
                                    Capacidad{" "}
                                    {
                                      attackSkill(
                                        current!.fighter,
                                        reactionModel,
                                      ).capacity
                                    }
                                    % · {reactionProfile.vigorCost} Vigor ·{" "}
                                    {reactionProfile.damage.toUpperCase()} | +
                                    {reactionProfile.halfExtra.toUpperCase()} |
                                    +
                                    {reactionProfile.quarterExtra.toUpperCase()}
                                    {reactionProfile.id === "contained"
                                      ? " · Sin efectos ni lesiones críticas"
                                      : ""}
                                  </small>
                                )}
                                {cost && (
                                  <small>
                                    {cost.vigor} Vigor · {cost.energy} Energía
                                  </small>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </>
                ) : null}
              </div>
            </div>
            {!reaction && (
              <div className="command-shortcuts">
                {(["breathe", "recover", "end"] as const).map((kind) => {
                  const action = legal.find((item) => item.kind === kind);
                  return (
                    <button
                      key={kind}
                      type="button"
                      disabled={!action}
                      title={!action ? unavailable(kind) : undefined}
                      onClick={() => {
                        if (!action) return;
                        if (
                          kind === "recover" &&
                          !window.confirm(
                            "Tomar Aliento finalizará tu turno. Recuperarás Vigor al comenzar el siguiente",
                          )
                        )
                          return;
                        onAction(action);
                      }}
                    >
                      {
                        {
                          breathe: "◇ Respirar",
                          recover: "◆ Tomar Aliento",
                          end: "Pasar turno",
                        }[kind]
                      }
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </details>
  );
}

export function InitiativeSequence({
  state,
  name,
  onContinue,
  replay = false,
}: {
  state: TacticalState;
  name: Name;
  onContinue: () => void;
  replay?: boolean;
}) {
  const result = state.initiative;
  const aggressors = result?.aggressorRolls ?? [];
  const defenders = result?.defenderRolls ?? [];
  const last = result ? aggressors.length + defenders.length + 1 : 0;
  const [step, setStep] = useState(0);
  const finished = step >= last;
  useEffect(() => {
    if (finished) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const timer = window.setTimeout(
      () => setStep(reduced ? last : step + 1),
      reduced ? 0 : 520,
    );
    return () => window.clearTimeout(timer);
  }, [finished, last, step]);
  const portrait = (id: string) => (
    <>
      <PixelSprite
        player={isPlayerTeam(state.setup, id)}
        fighter={state.actors.find((a) => a.fighter.id === id)?.fighter}
      />
      <strong>
        {name(id)}
        {isPlayerTeam(state.setup, id) ? " (tu grupo)" : ""}
      </strong>
    </>
  );
  return (
    <div className="initiative-grid">
      <p>
        Inician la agresión:{" "}
        {state.setup.aggressor === "player" ? "grupo jugador" : "enemigos"}.
      </p>
      {finished ? (
        <>
          <ol className="initiative-order">
            {state.groups.map((group, index) => (
              <li key={index}>
                <strong>{phaseNames[index]}</strong>
                {group.length ? (
                  group.map((id) => (
                    <span className="initiative-portrait" key={id}>
                      {portrait(id)}
                    </span>
                  ))
                ) : (
                  <span>Ninguno</span>
                )}
              </li>
            ))}
          </ol>
          <details>
            <summary>Ver tiradas de iniciativa</summary>
            <Initiative state={state} name={name} showOrder={false} />
          </details>
          <footer className="initiative-footer">
            <button type="button" className="accent" onClick={onContinue}>
              {replay ? "Continuar replay" : "Comenzar combate"}
            </button>
          </footer>
        </>
      ) : (
        <>
          <div aria-live="polite">
            {aggressors.slice(0, step).map((entry) => (
              <p className="initiative-portrait" key={entry.id}>
                {portrait(entry.id)} <span>Tirada agresora {entry.roll}</span>
              </p>
            ))}
            {step >= aggressors.length && result && (
              <p>
                Umbral del bando <strong>{result.aggression}</strong>
              </p>
            )}
            {defenders
              .slice(0, Math.max(0, step - aggressors.length))
              .map((entry) => (
                <p className="initiative-portrait" key={entry.id}>
                  {portrait(entry.id)}
                  <span>
                    Alerta {initiativeAlert(state, entry.id)} · Tirada{" "}
                    {entry.roll} ·{" "}
                    {entry.anticipated ? "✓ Se anticipa" : "× No se anticipa"}
                  </span>
                </p>
              ))}
          </div>
          <button type="button" onClick={() => setStep(last)}>
            Saltar animación
          </button>
        </>
      )}
    </div>
  );
}

export function Initiative({
  state,
  name,
  showOrder = true,
}: {
  state: TacticalState;
  name: Name;
  showOrder?: boolean;
}) {
  const result = state.initiative;
  return (
    <div className="initiative-audit">
      <p>
        Semilla <code>{state.setup.seed}</code> ·{" "}
        {state.setup.mapLabel ?? "Mapa del escenario"} · Agresores{" "}
        {state.setup.aggressor === "player" ? "Grupo jugador" : "Enemigos"}
      </p>
      {result ? (
        <>
          <div>
            <h3>Tiradas de los agresores</h3>
            <ul>
              {result.aggressorRolls.map((roll) => (
                <li key={roll.id}>
                  {name(roll.id)} · d100 {roll.roll}
                </li>
              ))}
            </ul>
            <p>
              Umbral conservado <strong>{result.aggression}</strong>
            </p>
          </div>
          <div>
            <h3>Pruebas de Alerta</h3>
            <ul>
              {result.defenderRolls.map((roll) => (
                <li key={roll.id}>
                  {name(roll.id)} · Alerta {initiativeAlert(state, roll.id)}
                  {" · Tirada "}
                  {roll.roll} ·{" "}
                  {roll.anticipated
                    ? "Se anticipa"
                    : roll.roll >= result.aggression
                      ? "No superó el umbral del bando"
                      : "Falló Alerta"}
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <p>Las tiradas de apertura no están disponibles en este guardado.</p>
      )}
      {showOrder && (
        <ol className="initiative-order">
          {state.groups.map((group, index) => (
            <li key={index}>
              <strong>{phaseNames[index]}</strong>
              <span>{group.map(name).join(", ") || "—"}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function CombatDialog({
  title,
  onClose,
  children,
  className = "",
  canClose = true,
  initialFocusTitle = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  canClose?: boolean;
  initialFocusTitle?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current,
      previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    if (initialFocusTitle) dialog?.querySelector("h2")?.focus();
    return () => {
      if (initialFocusTitle) {
        dialog?.close();
        if (previous?.isConnected) previous.focus();
      }
    };
  }, [initialFocusTitle]);
  return (
    <dialog
      ref={ref}
      className={"combat-dialog " + className}
      aria-label={title}
      onKeyDown={(event) => {
        if (!initialFocusTitle || event.key !== "Tab") return;
        const controls = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex]:not([tabindex="-1"])',
          ) ?? [],
        ).filter((el) => el.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1),
          active = document.activeElement;
        if (!first) {
          event.preventDefault();
          ref.current?.querySelector("h2")?.focus();
        } else if (
          event.shiftKey &&
          (active === first || !controls.includes(active as HTMLElement))
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (active === last || !controls.includes(active as HTMLElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (canClose) onClose();
      }}
    >
      <header className="pane-head">
        <h2 tabIndex={initialFocusTitle ? -1 : undefined}>{title}</h2>
        <button type="button" disabled={!canClose} onClick={onClose}>
          Cerrar
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
const attributeNames = {
  strength: "Fuerza",
  dexterity: "Destreza",
  perception: "Percepción",
  will: "Voluntad",
  knowledge: "Conocimiento",
  presence: "Presencia",
};
export function CharacterSheet({
  actor,
  name,
  state,
}: {
  actor: Actor;
  name: Name;
  state: TacticalState;
}) {
  const { fighter } = actor;
  const armor = armorProfile(fighter);
  const stats = fighter.sheet;
  const skill = state.setup.rules.calculationVersion
    ? attackSkill(fighter)
    : null;
  const resistance = skill
    ? {
        ...bodyResistance(fighter),
        associatedAttribute: skill.attribute,
        mastery: skill.mastery,
      }
    : state.setup.rules.resistance?.[fighter.id];
  const armorBonus =
    fighter.armor && fighter.armor.remaining !== 0
      ? (resistance?.armorBonus ?? 0)
      : 0;
  return (
    <div className="sheet-layout">
      <section>
        <h3>{name(fighter.id)}</h3>
        <p>
          {stats?.role ?? "Combatiente"} · Zona {actor.zone}
        </p>
        <p>
          Salud {fighter.health}/{fighter.healthMax} · Vigor {fighter.vigor}/
          {fighter.vigorMax}
        </p>
        {fighter.energy && (
          <p>
            Energía{" "}
            {fighter.energy.capacity === null
              ? "infinita"
              : fighter.energy.remaining + " / " + fighter.energy.capacity}{" "}
            · {fighter.energy.mode === "powered" ? "Encendido" : "Apagado"}
          </p>
        )}
        <Conditions actor={actor} />
      </section>
      <section>
        <h3>Atributos</h3>
        {stats ? (
          <dl className="combat-values">
            {Object.entries(stats.attributes).map(([key, value]) => (
              <div key={key}>
                <dt>{attributeNames[key as keyof typeof attributeNames]}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>Esta ficha no incluye atributos base.</p>
        )}
      </section>
      <section>
        <h3>Habilidades y Dominio</h3>
        {stats && (
          <div className="sheet-training">
            <p>
              Entrenamientos{" "}
              {Object.entries(stats.training)
                .map(([key, value]) => key + " " + value)
                .join(" · ") || "—"}
            </p>
            <p>
              Dominios{" "}
              {Object.entries(stats.mastery)
                .map(([key, value]) => key + " " + value)
                .join(" · ") || "—"}
            </p>
          </div>
        )}
        <dl className="combat-values">
          {Object.entries({
            Aguante: combatSkill(
              fighter,
              "endurance",
              !!state.setup.rules.calculationVersion,
            ),
            Esquivar: combatSkill(
              fighter,
              "dodge",
              !!state.setup.rules.calculationVersion,
            ),
            Alerta: combatSkill(
              fighter,
              "alert",
              !!state.setup.rules.calculationVersion,
            ),
            Parar:
              describeDefense(fighter, "parry", state.setup.rules).target ?? 0,
            ...(resistance
              ? {
                  "Atributo del ataque":
                    ("weaponSkills" in resistance
                      ? resistance.weaponSkills?.[fighter.weapon.model.id]
                          ?.attribute
                      : undefined) ?? resistance.associatedAttribute,
                  "Dominio / valor de acción":
                    ("weaponSkills" in resistance
                      ? resistance.weaponSkills?.[fighter.weapon.model.id]
                          ?.mastery
                      : undefined) ?? resistance.mastery,
                }
              : { "Dominio equipado": fighter.mastery }),
            ...(fighter.firstAid !== undefined && {
              "Primeros Auxilios": fighter.firstAid,
            }),
          }).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3>Defensa</h3>
        {resistance ? (
          <p>
            Resistencia natural {resistance.naturalResistance} + armadura{" "}
            {armorBonus} ={" "}
            <strong>{resistance.naturalResistance + armorBonus}</strong>
          </p>
        ) : (
          <p>Resistencia sin configurar para este encuentro.</p>
        )}
        {resistance && (
          <p>
            Atributo {resistance.associatedAttribute} + Dominio{" "}
            {resistance.mastery} ={" "}
            <strong>
              {Math.min(
                100,
                skill?.capacity ??
                  resistance.associatedAttribute + resistance.mastery,
              )}
            </strong>{" "}
            de capacidad de ataque
          </p>
        )}
        {armor.reduction > 0 && (
          <p>Reducción directa de daño {armor.reduction}</p>
        )}
        <p>La Protección modifica la tirada de ataque.</p>
      </section>
      <section className="sheet-wide">
        <h3>Equipamiento</h3>
        {[
          fighter.weapon.model,
          ...(fighter.energy?.fallback ? [fighter.energy.fallback] : []),
        ].map((model, index) => (
          <p key={model.id}>
            <strong>{model.label}</strong> ·{" "}
            {index === 0 ? "Principal" : "Modo de reserva"} ·{" "}
            {damageTypes[model.damageType]} · {reach[model.reach]} ·{" "}
            {attackCost[model.category]} Vigor
            <br />
            Daño {model.damage} · Mitad +{model.halfExtra} · Cuarto +
            {model.quarterExtra} · Durabilidad {durability(fighter.weapon)}
            {model.parryCapacity !== null &&
              " · Capacidad de parada " + model.parryCapacity}
            {model.perk && " · Rasgo de ensayo " + model.perk}
          </p>
        ))}
        {fighter.armor && (
          <p>
            <strong>{fighter.armor.model.label}</strong> · Protección{" "}
            {fighter.armor.model.protection} · Durabilidad{" "}
            {durability(fighter.armor)}
            {fighter.armor.model.directReduction > 0 &&
              " · Reducción directa " + fighter.armor.model.directReduction}
          </p>
        )}
        {fighter.shield && (
          <p>
            <strong>{fighter.shield.model.label}</strong> · Absorción{" "}
            {fighter.shield.model.absorption ?? "pendiente"} · Durabilidad{" "}
            {durability(fighter.shield)}
          </p>
        )}
        {fighter.technology && (
          <p>
            <strong>
              {fighter.technology.model.kind === "dragon"
                ? "Aliento de Dragón"
                : "Bobina Eléctrica"}
            </strong>{" "}
            · Cargas {fighter.technology.remaining}/
            {fighter.technology.model.capacity} ·{" "}
            {fighter.technology.active ? "Activo" : "Apagado"} · Ranura corporal
          </p>
        )}
        {fighter.electricProtector && <p>Protector contra Bobina equipado</p>}
        {fighter.armor?.model.attributeBonuses &&
          fighter.armor.remaining !== 0 &&
          fighter.sheet && (
            <p>
              Fuerza {fighter.sheet.attributes.strength} +5 ={" "}
              {fighter.sheet.attributes.strength + 5}; Destreza{" "}
              {fighter.sheet.attributes.dexterity} +5 ={" "}
              {fighter.sheet.attributes.dexterity + 5}. Capacidades asociadas
              +10; reservas naturales.
            </p>
          )}
      </section>
      {!!fighter.conditions?.length && (
        <section className="sheet-wide">
          <h3>Lesiones y efectos</h3>
          {fighter.conditions.map((condition, index) => (
            <p key={condition.id + index}>
              {condition.label} ·{" "}
              {condition.duration.unit === "persistent"
                ? "Persistente"
                : condition.duration.remaining +
                  " " +
                  {
                    turn: "turno(s)",
                    round: "ronda(s)",
                    encounter: "encuentro(s)",
                  }[condition.duration.unit]}
              {condition.blocksActions && " · Bloquea acciones"}
              {condition.id === "bleeding" &&
                " · Pierde 1 Salud antes de cada Acción Mayor; requiere tratamiento médico"}
              {condition.blocksReactions && " · Bloquea reacciones"}
              {condition.roundHealthLoss > 0 &&
                " · Pierde " + condition.roundHealthLoss + " Salud por ronda"}
              {!!condition.turnVigorLoss &&
                " · Pierde " +
                  condition.turnVigorLoss +
                  " Vigor al terminar el turno"}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
