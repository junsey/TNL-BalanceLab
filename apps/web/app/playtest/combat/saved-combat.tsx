"use client";
import { useMemo, useRef, useState } from "react";
import { usePlaytestProfile } from "../use-profile";
import { ProfileFeedback } from "../common";
import {
  decodePlaytestCombat,
  playtestOutcomeNames,
  type SavedPlaytestEncounter,
} from "../../../lib/playtest-combat-view";
import { combatActionName } from "../../../lib/combat-action-label";
import {
  getLegalActions,
  type TacticalState,
} from "../../../../../packages/engine/src/tactical.ts";
import { currentCreatureCatalog } from "../../../../../packages/fixtures/src/coliseum.ts";
import { currentCreationCatalogData } from "../../../../../packages/fixtures/src/current-creation-catalog.ts";
import { CombatLayout } from "../../combat-layout";
import {
  CombatDialog,
  CharacterSheet,
  type CombatAction,
  type Command,
  Initiative,
  PixelSprite,
} from "../../combat-view";
import { CombatLog, LatestResolution } from "../../combat-log";
import { CombatExchange } from "../../combat-presentation";
import { useSavedPresentation } from "./use-saved-presentation";
import "./combat.css";

export function SavedCombat({ id }: { id: string }) {
  const state = usePlaytestProfile();
  const encounter = state.data?.profile.encounters.find((e) => e.id === id);
  const decoded = useMemo(() => {
    try {
      return encounter
        ? { combat: decodePlaytestCombat(encounter), error: "" }
        : null;
    } catch (e) {
      return {
        combat: null,
        error: e instanceof Error ? e.message : "No se pudo leer el encuentro",
      };
    }
  }, [encounter]);
  return (
    <div className="pt-combat">
      <ProfileFeedback state={state} />
      {state.error && !state.busy && (
        <button onClick={() => void state.load().catch(() => {})}>
          Reintentar carga
        </button>
      )}
      {decoded?.error && (
        <p role="alert" className="pt-error">
          {decoded.error}
        </p>
      )}
      {!encounter && state.data && (
        <>
          <h1>Encuentro no disponible</h1>
          <p>Este perfil no tiene ese encuentro.</p>
          <a href="/playtest">Volver a Home</a>
        </>
      )}
      {encounter && decoded?.combat && (
        <CombatSession
          key={id + ":" + (encounter.waves?.current ?? 0)}
          encounter={encounter}
          combat={decoded.combat}
          profileState={state}
        />
      )}
    </div>
  );
}

function TurnTracker({
  state,
  name,
  acting,
  phase,
}: {
  state: TacticalState;
  name: (id: string) => string;
  acting?: string;
  phase: number;
}) {
  const reacting =
    state.pending?.defender ??
    state.feint?.defender ??
    state.counter?.actor ??
    state.opportunities?.continuation?.waiting[0];
  const cycle = [
    ...state.groups.slice(phase).flat(),
    ...state.groups.slice(0, phase).flat(),
  ];
  const alive = cycle.filter((id) =>
    state.actors.some((a) => a.fighter.id === id && a.fighter.health > 0),
  );
  const actingId = state.actors.some(
    (a) => a.fighter.id === acting && !a.ended && a.fighter.health > 0,
  )
    ? acting
    : undefined;
  const current = state.outcome
    ? undefined
    : (reacting ??
      actingId ??
      alive.find(
        (id) => !state.actors.find((a) => a.fighter.id === id)!.ended,
      ));
  const order = [
    ...new Set([
      ...(current ? [current] : []),
      ...alive.filter(
        (id) =>
          id !== current &&
          !state.actors.find((a) => a.fighter.id === id)!.ended,
      ),
      ...alive.filter(
        (id) =>
          id !== current &&
          state.actors.find((a) => a.fighter.id === id)!.ended,
      ),
    ]),
  ];
  return (
    <section className="pt-tracker" aria-label="Orden de turnos">
      <span className="pt-round" aria-live="polite">
        Ronda {state.round}
      </span>
      <ol tabIndex={0} aria-label="Turnos de combate">
        {order.map((id) => {
          const actor = state.actors.find((a) => a.fighter.id === id)!;
          return (
            <li
              className="pt-turn-token"
              key={id}
              data-actor={id}
              data-current={id === current}
              data-completed={actor.ended}
              aria-current={id === current ? "step" : undefined}
            >
              <PixelSprite
                player={(
                  state.setup.playerTeam ?? [state.setup.player]
                ).includes(id)}
                fighter={actor.fighter}
              />
              <span>
                <strong title={name(id)}>{name(id)}</strong>
                {id === current && (
                  <small>{reacting ? "Reacción" : "En turno"}</small>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function CombatSession({
  encounter: e,
  combat,
  profileState: s,
}: {
  encounter: SavedPlaytestEncounter;
  combat: ReturnType<typeof decodePlaytestCombat>;
  profileState: ReturnType<typeof usePlaytestProfile>;
}) {
  const [category, setCategory] = useState<Command | null>(null),
    [attackProfile, setAttackProfile] =
      useState<
        import("../../../../../packages/engine/src/index.ts").AttackProfileId
      >(),
    [weaponId, setWeaponId] = useState<string>(),
    [actionCost, setActionCost] = useState<"minor">(),
    [inspected, setInspected] = useState<string | null>(null),
    [sheet, setSheet] = useState<string | null>(null),
    [abandon, setAbandon] = useState(false),
    [resultOpen, setResultOpen] = useState(true),
    [pickup, setPickup] = useState<"weapon" | "reserve" | null>(null);
  const sending = useRef(false);
  const {
    p,
    cursor,
    setCursor,
    displayed: d,
    initialized,
    speed,
    setSpeed,
    paused,
    setPaused,
    autoContinue,
    setAutoContinue,
  } = useSavedPresentation(
    combat,
    s.busy || !!s.pending,
    !!sheet || abandon || !!pickup,
  );
  const player = d.setup.player;
  const c = s.data!.profile.characters.find((c) => c.id === e.characterId)!;
  const enemyIds = combat.initial.actors
    .filter((a) => a.fighter.id !== player)
    .map((a) => a.fighter.id);
  const name = (id: string) => {
    if (id === player) return c.name;
    const f = d.actors.find((a) => a.fighter.id === id)?.fighter;
    return (
      "E" +
      (enemyIds.indexOf(id) + 1) +
      " · " +
      (f?.sheet?.name ??
        currentCreatureCatalog.find((p) => p.id === f?.profileId)?.name ??
        "Enemigo")
    );
  };
  const allowed =
    initialized &&
    cursor === null &&
    !p.hold &&
    !s.busy &&
    !s.pending &&
    !e.finalizedAt &&
    !sending.current;
  async function take(action: CombatAction) {
    if (!allowed || action.actor !== player || sending.current) return;
    sending.current = true;
    const operationId = crypto.randomUUID();
    try {
      await s.submit(
        {
          action: "act",
          request: {
            operationId,
            encounterId: e.id,
            expectedRevision: e.revision,
            action,
          },
        },
        operationId,
        "Acción guardada",
      );
      setCategory(null);
      setAttackProfile(undefined);
      setWeaponId(undefined);
      setActionCost(undefined);
      setPickup(null);
    } finally {
      sending.current = false;
    }
  }
  const legal = allowed ? getLegalActions(d, player) : [];
  const choices =
    !d.pending && category
      ? legal.filter(
          (a) =>
            a.kind === category &&
            (a.kind !== "technology" || a.mode === "projectile") &&
            (a.kind !== "attack" ||
              (a.weaponId === weaponId &&
                a.actionCost === actionCost &&
                (!d.setup.rules.attackProfilesVersion ||
                  a.profile === attackProfile))) &&
            (a.kind !== "throwWeapon" || a.slot === weaponId),
        )
      : [];
  const destinations = choices.flatMap((a) =>
    a.kind === "move" || a.kind === "run" || a.kind === "sneak" ? [a.zone] : [],
  );
  const targets = choices.flatMap((a) =>
    a.kind === "attack" ||
    a.kind === "kick" ||
    a.kind === "throwWeapon" ||
    a.kind === "feint" ||
    a.kind === "technology"
      ? [a.target]
      : [],
  );
  function target(id: string) {
    setInspected(id);
    const a = choices.find(
      (a) =>
        (a.kind === "attack" ||
          a.kind === "kick" ||
          a.kind === "feint" ||
          a.kind === "technology" ||
          a.kind === "throwWeapon") &&
        a.target === id,
    );
    if (a) void take(a);
  }
  const acting = p.frame?.actor as string | undefined;
  const resultReady = !!e.finalizedAt && cursor === null && !p.frame;
  const transitionReady =
    e.waves?.phase === "between_waves" && cursor === null && !p.frame;
  const playerFighter = d.actors.find((a) => a.fighter.id === player)!.fighter;
  const title =
    e.kind === "coliseum"
      ? "Coliseo · Nivel " +
        e.level +
        (e.waves ? ` · Oleada ${e.waves.current}/${e.waves.total}` : "")
      : "Combate aleatorio";
  const sheetActor = d.actors.find((a) => a.fighter.id === sheet);
  // A visible exchange has its own frame-specific disclosure. Do not expose
  // later damage through the background log while that exchange is playing.
  const logCursor = p.frame
    ? Math.max(0, (cursor ?? combat.events.length) - 1)
    : cursor;
  return (
    <>
      <header className="pt-battle-header">
        <div>
          <p className="pt-eyebrow">The Night Land RPG</p>
          <h1>{title}</h1>
        </div>
        <a href="/playtest">Guardar y volver a Home</a>
        {!e.finalizedAt && (
          <button
            disabled={s.busy || !!s.pending || cursor !== null || !!p.frame}
            onClick={() => setAbandon(true)}
          >
            Abandonar encuentro
          </button>
        )}
      </header>
      {resultReady && !resultOpen && (
        <button className="pt-primary" onClick={() => setResultOpen(true)}>
          Ver resultado del encuentro
        </button>
      )}
      {transitionReady && (
        <CombatDialog
          title="Oleada superada"
          canClose={false}
          onClose={() => {}}
          initialFocusTitle
        >
          <h2>
            Oleada {e.waves!.current}/{e.waves!.total} superada
          </h2>
          <p>
            Salud {playerFighter.health}/{playerFighter.healthMax} · Mental{" "}
            {playerFighter.mentalHealth}/{playerFighter.mentalHealthMax}
          </p>
          <p>
            Próxima oleada: Vigor {playerFighter.vigorMax}/
            {playerFighter.vigorMax}. Se conservan Salud, equipo, estados
            persistentes y consumibles.
          </p>
          {playerFighter.energy && (
            <p>
              Energía Diskos: {playerFighter.energy.remaining}/
              {playerFighter.energy.capacity}
            </p>
          )}
          {playerFighter.technology && (
            <p>
              Cargas corporales: {playerFighter.technology.remaining}/
              {playerFighter.technology.model.capacity}
            </p>
          )}
          <p>
            Inyecciones: médicas {playerFighter.injections?.medical ?? 0} ·
            estamina {playerFighter.injections?.stamina ?? 0}
          </p>
          {e.waves!.rewardEligible ? (
            <p>
              Premio provisional, aún sin acreditar:{" "}
              {(e.waves!.rewards ?? []).reduce((n, r) => n + r.goldTokens, 0)}{" "}
              Fichas; cristales P/M/G:{" "}
              {(["small", "medium", "large"] as const)
                .map((k) =>
                  (e.waves!.rewards ?? []).reduce(
                    (n, r) => n + r.crystals[k],
                    0,
                  ),
                )
                .join(" / ")}
              . Se pierde si no completás el nivel.
            </p>
          ) : (
            <p>Repetición sin premios.</p>
          )}
          <div className="pt-actions">
            <button
              className="accent"
              disabled={s.busy || !!s.pending}
              onClick={() => {
                const operationId = crypto.randomUUID();
                void s.submit(
                  {
                    action: "continue-wave",
                    request: {
                      operationId,
                      encounterId: e.id,
                      expectedRevision: e.revision,
                    },
                  },
                  operationId,
                  "Siguiente oleada preparada",
                );
              }}
            >
              Continuar a oleada {e.waves!.current + 1}
            </button>
            <button
              disabled={s.busy || !!s.pending}
              onClick={() => setAbandon(true)}
            >
              Abandonar intento
            </button>
          </div>
        </CombatDialog>
      )}
      {resultReady && resultOpen && combat.metrics && (
        <CombatDialog
          title="Resultado del encuentro"
          className="pt-result-dialog"
          initialFocusTitle
          onClose={() => setResultOpen(false)}
        >
          <section
            className="pt-card pt-result"
            aria-label="Resultado del encuentro"
          >
            <h2>
              {playtestOutcomeNames[e.outcome ?? ""] ?? "Encuentro finalizado"}
            </h2>
            {e.waves && (
              <div>
                {e.waves.rewardsState === "credited" ? (
                  <>
                    <h3>Premios del nivel</h3>
                    <ul>
                      {e.waves.rewards?.map((r) => (
                        <li key={r.wave}>
                          Oleada {r.wave}: {r.goldTokens} Fichas · P/M/G{" "}
                          {r.crystals.small}/{r.crystals.medium}/
                          {r.crystals.large}
                        </li>
                      ))}
                    </ul>
                    <p>
                      Lote final: {e.waves.finalReward?.goldTokens ?? 0} Fichas
                      · P/M/G {e.waves.finalReward?.crystals.small ?? 0}/
                      {e.waves.finalReward?.crystals.medium ?? 0}/
                      {e.waves.finalReward?.crystals.large ?? 0}
                    </p>
                    <p>
                      Compra desbloqueada:{" "}
                      {
                        [
                          "armadura avanzada",
                          "Diskos",
                          "Aliento de Dragón",
                          "exoesqueleto",
                          "Bobina Eléctrica",
                        ][e.level! - 1]
                      }
                      .
                    </p>
                  </>
                ) : (
                  <p>
                    {e.waves.rewardEligible
                      ? "Los lotes provisionales se descartaron. Un reintento empieza en oleada 1."
                      : "Repetición sin premios."}
                  </p>
                )}
              </div>
            )}
            {e.kind === "coliseum" && e.outcome === "won_encounter" && (
              <p>
                Nivel {e.level} superado.{" "}
                {e.level === 5
                  ? "Coliseo completo"
                  : `Nivel ${e.level! + 1} desbloqueado`}
                {e.level !== 5 &&
                s.data!.levels.find((l) => l.id === e.level! + 1)?.status ===
                  "pending"
                  ? " · Configuración pendiente"
                  : ""}
                .
              </p>
            )}
            <dl className="pt-result-metrics">
              <div>
                <dt>Rondas</dt>
                <dd>{combat.metrics.rounds}</dd>
              </div>
              <div>
                <dt>Acciones registradas</dt>
                <dd>{combat.metrics.actions}</dd>
              </div>
              <div>
                <dt>Salud perdida por el PJ</dt>
                <dd>{combat.metrics.healthLost}</dd>
              </div>
              <div>
                <dt>Vigor gastado por el PJ</dt>
                <dd>{combat.metrics.vigorSpent}</dd>
              </div>
              <div>
                <dt>Daño total del intercambio</dt>
                <dd>{combat.metrics.damage}</dd>
              </div>
            </dl>
            <p>
              Resultado del estado final del combate. Los recursos y el equipo
              inicial ya fueron restituidos para continuar las pruebas en Home.
            </p>
            {e.reward?.status === "awarded" ? (
              <section aria-label="Recompensas recibidas">
                <h3>Lote de victoria {e.reward.row}</h3>
                <ul>
                  {e.reward.goldTokens > 0 && (
                    <li>+{e.reward.goldTokens} Fichas doradas</li>
                  )}
                  {(["small", "medium", "large"] as const)
                    .filter((size) => e.reward!.crystals[size] > 0)
                    .map((size) => (
                      <li key={size}>
                        +{e.reward!.crystals[size]} Cristales{" "}
                        {size === "small"
                          ? "pequeños"
                          : size === "medium"
                            ? "medianos"
                            : "grandes"}
                      </li>
                    ))}
                </ul>
              </section>
            ) : (
              <p>
                {e.reward?.reason ?? "Encuentro histórico sin recompensas."}
              </p>
            )}
            <a className="pt-primary" href="/playtest">
              Volver a Home
            </a>
          </section>
        </CombatDialog>
      )}
      <details className="pt-initiative">
        <summary>Resultado de iniciativa</summary>
        <Initiative state={combat.initial} name={name} />
      </details>
      <TurnTracker
        state={d}
        name={name}
        acting={
          acting ?? (allowed && !d.pending && !d.feint ? player : undefined)
        }
        phase={p.frame ? p.latestEvent!.phase : d.phase}
      />
      <CombatLayout
        commandDock
        basic
        state={d}
        name={name}
        active={player}
        paused={!allowed}
        onActor={() => {}}
        onSheet={setSheet}
        roleLabel={
          currentCreationCatalogData.archetypes.find(
            (a) => a.id === c.source.archetypeId,
          )?.label
        }
        events={combat.events}
        cursor={logCursor}
        commands={{
          active: player,
          manual: allowed,
          category,
          attackWeaponId: weaponId,
          attackActionCost: actionCost,
          attackProfile,
          onCategory: (category, weapon, cost, profile) => {
            setCategory(category);
            setWeaponId(weapon);
            setActionCost(cost);
            setAttackProfile(profile);
          },
          actionName: (a) => combatActionName(a, name),
          onAction: (a) => void take(a),
          heading: e.finalizedAt
            ? "Encuentro finalizado"
            : cursor !== null || p.hold
              ? "Resolviendo intercambio…"
              : d.pending
                ? "Elegí tu defensa"
                : "Comandos · " + c.name,
        }}
        board={{
          fit: true,
          zone: inspected
            ? (d.actors.find((a) => a.fighter.id === inspected)?.zone ?? null)
            : null,
          destinations,
          targets,
          selectedTarget: inspected,
          onTarget: target,
          onInspect: setInspected,
          acting,
          onZone: (zone) => {
            const movement = choices.find(
              (a) =>
                (a.kind === "move" || a.kind === "run" || a.kind === "sneak") &&
                a.zone === zone,
            );
            if (movement) {
              void take(movement);
              return;
            }
            const occupants = d.actors.filter((a) => a.zone === zone);
            if (occupants.length === 1) target(occupants[0]!.fighter.id);
          },
          onPickup: (id, slot) => {
            if (!allowed || id !== player) return;
            const a = legal.filter(
              (a) => a.kind === "pickUpWeapon" && a.slot === slot,
            );
            if (a.length === 1) void take(a[0]!);
            else if (a.length) setPickup(slot);
          },
        }}
        enemies={{
          detailed: true,
          selectable: false,
          targets,
          selectedTarget: inspected,
          onTarget: target,
          onInspect: setInspected,
        }}
      />
      <div className="pt-presentation-controls">
        <label>
          Velocidad de presentación
          <select
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
            <option value={0}>Instantánea</option>
          </select>
        </label>
        <p>
          Las acciones se guardan en el servidor. La velocidad solo cambia la
          presentación.
        </p>
      </div>
      <LatestResolution events={combat.events} cursor={logCursor} name={name} />
      <button
        disabled={
          s.busy ||
          !!s.pending ||
          !!combat.live.pending ||
          cursor !== null ||
          !!p.frame ||
          !combat.events.some((e) =>
            e.details.some((d) =>
              ["IMPACT", "ATTACK_FAILED", "DEFENSE"].includes(d.kind),
            ),
          )
        }
        onClick={() => {
          const index = combat.events.findLastIndex((e) =>
            e.details.some((d) =>
              ["IMPACT", "ATTACK_FAILED", "DEFENSE"].includes(d.kind),
            ),
          );
          if (index >= 0) {
            p.setVisual(null);
            setCursor(index + 1);
          }
        }}
      >
        Reproducir último intercambio
      </button>
      <details className="pt-full-log">
        <summary>
          Registro de combate · {logCursor ?? combat.events.length} acciones
        </summary>
        <CombatLog
          initial={combat.initial}
          events={combat.events}
          cursor={logCursor}
          name={name}
          actionName={(a) => combatActionName(a, name)}
        />
      </details>
      <CombatExchange
        presentation={p}
        state={d}
        name={name}
        animations
        onAction={(a) => void take(a)}
        paused={paused}
        playbackPaused={paused}
        onPause={() => setPaused(!paused)}
        autoContinue={autoContinue}
        onAutoContinue={setAutoContinue}
        speed={speed}
        onSpeed={setSpeed}
        onResume={() => setPaused(false)}
        onAdvance={() => {
          setPaused(false);
          p.advance();
        }}
      />
      {sheetActor && (
        <CombatDialog
          title="Ficha de combate"
          onClose={() => setSheet(null)}
          initialFocusTitle
        >
          <CharacterSheet actor={sheetActor} name={name} state={d} />
        </CombatDialog>
      )}
      {pickup && (
        <CombatDialog
          title="Recoger arma"
          onClose={() => setPickup(null)}
          initialFocusTitle
        >
          {legal
            .filter((a) => a.kind === "pickUpWeapon" && a.slot === pickup)
            .map((a) => (
              <button key={JSON.stringify(a)} onClick={() => void take(a)}>
                {combatActionName(a, name)}
              </button>
            ))}
        </CombatDialog>
      )}
      {abandon && (
        <CombatDialog
          title="Abandonar encuentro"
          canClose={!s.busy && !s.pending}
          onClose={() => setAbandon(false)}
          initialFocusTitle
        >
          <p>
            El encuentro quedará como abandonado y no desbloqueará niveles. Se
            restituirán los recursos de ensayo.
          </p>
          <button
            disabled={s.busy || !!s.pending}
            onClick={() => {
              const operationId = crypto.randomUUID();
              setAbandon(false);
              void s.submit(
                {
                  action: "abandon",
                  request: {
                    operationId,
                    encounterId: e.id,
                    expectedRevision: e.revision,
                    confirmed: true,
                  },
                },
                operationId,
                "Encuentro abandonado",
              );
            }}
          >
            Confirmar abandono
          </button>
        </CombatDialog>
      )}
    </>
  );
}
