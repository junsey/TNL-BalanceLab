import { mkdirSync, writeFileSync } from "node:fs";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  coliseumWavesProvider,
  createWavePlans,
} from "../packages/fixtures/src/coliseum-wave-provider.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
  continuePlaytestWave,
} from "../packages/engine/src/playtest-encounters.ts";
import { restoreTacticalEncounter } from "../packages/engine/src/tactical.ts";
import {
  chooseTacticalAction,
  standardProfile,
} from "../packages/engine/src/automation.ts";
import { stateHash } from "../packages/engine/src/state.ts";
import { currentAttributeGeneration } from "../packages/engine/src/current-rules.ts";
import { currentCreationCatalogData } from "../packages/fixtures/src/current-creation-catalog.ts";
const option = (key: string, fallback: string) =>
  process.argv.find((a) => a.startsWith("--" + key + "="))?.split("=")[1] ??
  fallback;
const attempts = Number(option("attempts", "1")),
  levels = option("levels", "1,2,3,4,5").split(",").map(Number),
  strength = option("profile", "weak"),
  isolated = process.argv.includes("--isolate"),
  postClear = process.argv.includes("--post-clear");
if (
  !Number.isInteger(attempts) ||
  attempts < 1 ||
  attempts > 1000 ||
  levels.some((l) => !Number.isInteger(l) || l < 1 || l > 5) ||
  !["weak", "medium", "strong"].includes(strength)
)
  throw new Error(
    "Usá --attempts=1..1000 --levels=1,2,3,4,5 --profile=weak|medium|strong [--isolate] [--post-clear]",
  );
const uuid = (label: string) => {
  const h = stateHash(label);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const resources = (snapshot: unknown) => {
  const s = restoreTacticalEncounter(snapshot),
    f = s.actors.find((a) => a.fighter.id === s.setup.player)!.fighter;
  return {
    health: f.health,
    mental: f.mentalHealth,
    vigor: f.vigor,
    energy: f.energy?.remaining,
    device: f.technology?.remaining,
    consumables: f.injections,
    armor: f.armor?.remaining,
    weapons: [f.weapon.remaining, f.reserveWeapon?.remaining],
    conditions: f.conditions,
  };
};
const results: unknown[] = [];
const started = Date.now();
for (const level of levels)
  for (let trial = 0; trial < attempts; trial++)
    for (let variant = 1; variant <= (isolated ? 3 : 1); variant++)
      for (
        let isolatedWave = 1;
        isolatedWave <= (isolated ? level + 2 : 1);
        isolatedWave++
      ) {
        const seed = `waves-mechanical-v1:${strength}:${level}:${trial}`;
        // Normalize fixture UUIDs as well as RNG seeds, so actor identities and hashes
        // are reproducible across separate invocations. This is not an economy test.
        const ids = new Map<string, string>();
        const profile = JSON.parse(
          JSON.stringify(watchmanPlaytestFixture()).replace(
            /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
            (id) => {
              if (!ids.has(id)) ids.set(id, uuid("fixture:" + ids.size));
              return ids.get(id)!;
            },
          ),
        ) as ReturnType<typeof watchmanPlaytestFixture>;
        const c = profile.characters[0]!;
        c.completedLevels = Array.from(
          { length: postClear ? 5 : level - 1 },
          (_, i) => i + 1,
        );
        const origin = currentCreationCatalogData.socialOrigins.find(
          (o) => o.id === c.source.socialOriginId,
        )!;
        for (const key of Object.keys(
          c.progression.attributes,
        ) as (keyof typeof c.progression.attributes)[]) {
          const category = origin.attributeCategories[
            key
          ] as keyof typeof currentAttributeGeneration;
          const bounds = currentAttributeGeneration[category];
          if (!bounds) continue;
          c.progression.attributes[key] =
            strength === "weak"
              ? bounds.min
              : strength === "strong"
                ? bounds.max
                : Math.floor((bounds.min + bounds.max) / 2);
        }
        const gear = [
          level >= 3 ? "diskos-off" : "espada-corta",
          level >= 5 ? "exoskeleton" : level >= 2 ? "avanzada" : "ligera",
          ...(level >= 4
            ? [postClear ? "electric-coil" : "dragon-breath"]
            : []),
        ];
        c.equipment = { mainHand: null, offHand: null, armor: null };
        let cost = 0;
        for (const id of gear) {
          const d = catalog.find((d) => d.id === id)!,
            itemId = uuid(seed + id);
          cost += d.price ?? 0;
          const model = d.weapon ?? d.armor;
          c.inventory.push({
            id: itemId,
            catalogId: id,
            label: d.label,
            kind: d.kind,
            quantity: 1,
            initialQuantity: 1,
            source: "bench",
            durability: model?.durability ?? null,
            durabilityMax: model?.durability ?? null,
            energy: d.device?.capacity ?? (id === "diskos-off" ? 10 : null),
            energyMax: d.device?.capacity ?? (id === "diskos-off" ? 10 : null),
          });
          if (d.kind === "armor") c.equipment.armor = itemId;
          else if (d.kind === "device") c.equipment.device = itemId;
          else {
            c.equipment.mainHand = itemId;
            if (d.weapon?.twoHanded) c.equipment.offHand = itemId;
          }
        }
        const plan = createWavePlans(
          c,
          level,
          seed,
          isolated ? variant : undefined,
        );
        const provider = isolated
          ? {
              ...coliseumWavesProvider,
              createWaves: undefined,
              createSetup: () => plan[isolatedWave - 1]!.setup,
            }
          : coliseumWavesProvider;
        const now = "2026-12-10T12:00:00.000Z";
        let op = 0,
          steps = 0,
          error: string | undefined;
        try {
          startPlaytestEncounter(
            profile,
            {
              operationId: uuid(seed + ":start"),
              expectedRevision: profile.revision,
              kind: isolated ? "random" : "coliseum",
              level: isolated ? null : level,
            },
            provider,
            { id: uuid(seed + ":encounter"), seed, now },
          );
          const e = profile.encounters[0]!;
          while (!e.finalizedAt && steps++ < 5000) {
            if (e.waves?.phase === "between_waves") {
              continuePlaytestWave(
                profile,
                {
                  operationId: uuid(seed + ":continue:" + op++),
                  encounterId: e.id,
                  expectedRevision: e.revision,
                },
                now,
              );
              continue;
            }
            const s = restoreTacticalEncounter(e.state),
              choice = chooseTacticalAction(s, s.setup.player, standardProfile);
            if (!choice) throw new Error("Sin acción legal del jugador");
            actPlaytestEncounter(
              profile,
              {
                operationId: uuid(seed + ":action:" + op++),
                encounterId: e.id,
                expectedRevision: e.revision,
                action: choice.action,
              },
              now,
            );
          }
        } catch (e) {
          error = e instanceof Error ? e.stack : String(e);
        }
        const e = profile.encounters[0];
        const waves = e
          ? [
              ...(e.waves?.finished ?? []),
              ...(!e.waves?.finished.some((w) => w.index === e.waves!.current)
                ? [
                    {
                      index: e.waves?.current ?? isolatedWave,
                      initialSnapshot: e.initialSnapshot,
                      state: e.state,
                      events: e.events,
                    },
                  ]
                : []),
            ].map((w) => {
              const s = restoreTacticalEncounter(w.state);
              const events = w.events as {
                action: { kind: string };
                details: { kind: string; cost?: number; damage?: unknown }[];
              }[];
              return {
                wave: w.index,
                plan: plan[isolated ? isolatedWave - 1 : w.index - 1],
                outcome: s.outcome ?? "censored_runner_limit",
                round: s.round,
                actions: events.length,
                before: resources(
                  (w.initialSnapshot as { tactical: unknown }).tactical,
                ),
                after: resources(w.state),
                profiles: events.map((e) => e.action),
                events: events.flatMap((e) => e.details),
              };
            })
          : [];
        results.push({
          version: "waves-mechanical-v1",
          seed,
          level,
          trial,
          profile: strength,
          mode: isolated ? "isolated" : "full-level",
          variant: isolated ? variant : undefined,
          isolatedWave: isolated ? isolatedWave : undefined,
          economy:
            "Fixed mechanical loadout; prerequisite progress fixture; no claim of paid progression",
          gear,
          cost,
          attributes: c.progression.attributes,
          training: c.progression.skills,
          result: error
            ? "technical_failure"
            : (e?.outcome ?? "censored_runner_limit"),
          error,
          steps,
          rewards: e?.waves?.rewards,
          finalReward: e?.reward,
          waves,
        });
      }
const folder = "reports/coliseum-waves-v1";
mkdirSync(folder, { recursive: true });
writeFileSync(
  folder + "/simulation.json",
  JSON.stringify(
    {
      limitations:
        "Small initial mechanical sample; no equivalence or economic viability demonstrated",
      attempts,
      strength,
      levels,
      elapsedMs: Date.now() - started,
      results,
    },
    null,
    2,
  ),
);
const rows = results as {
  seed: string;
  level: number;
  result: string;
  steps: number;
}[];
writeFileSync(
  folder + "/simulation.csv",
  "seed,level,result,steps\n" +
    rows.map((r) => [r.seed, r.level, r.result, r.steps].join(",")).join("\n"),
);
writeFileSync(
  folder + "/summary.md",
  `# Primera muestra de Coliseo\n\n${rows.length} casos, perfil ${strength}, ${Date.now() - started} ms. Carga mecánica fija; no simula compras ni demuestra balance. Muestra reducida por pedido del usuario; pendientes 30 semillas por variante y 100 intentos por combinación.\n\n` +
    rows
      .map(
        (r) => `- N${r.level}: ${r.result}, ${r.steps} operaciones; ${r.seed}`,
      )
      .join("\n"),
);
console.log(
  rows.map((r) => ({
    seed: r.seed,
    level: r.level,
    result: r.result,
    steps: r.steps,
  })),
);
if (rows.some((r) => r.result === "technical_failure")) process.exitCode = 1;
