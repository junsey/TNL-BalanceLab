import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import type postgres from "postgres";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import {
  newBasicCreationDraft,
  changeBasicCreationRoute,
  updateBasicCreationDraft,
  basicCreationPreview,
  type BasicCreationDraft,
} from "../apps/web/lib/playtest-creation-wizard.ts";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import {
  playtestProfile,
  type PlaytestProfile,
} from "../packages/engine/src/playtest-profile.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import { playtestEncounterProvider as provider } from "../packages/fixtures/src/playtest-encounters.ts";
import {
  restoreTacticalEncounter,
  getLegalActions,
  type TacticalState,
} from "../packages/engine/src/tactical.ts";
import {
  chooseTacticalAction,
  standardProfile,
} from "../packages/engine/src/automation.ts";
import { learnPlaytestSkill } from "../packages/engine/src/playtest-learning.ts";
import { attackSkill } from "../packages/engine/src/skills.ts";
import { seedRng, rollDie } from "../packages/engine/src/rng.ts";
const folder = "reports/playtest-fixes/loop";
function learningSeed(total: number) {
  for (let i = 0; i < 100000; i++) {
    const seed = "loop-learn-" + i;
    let r = seedRng(seed),
      sum = 0;
    for (let d = 0; d < 5; d++) {
      const [face, next] = rollDie(r, 4);
      sum += face;
      r = next;
    }
    if (sum === total) return seed;
  }
  throw new Error("Learning seed missing");
}
/** Real production build + isolated SQL + browser. No response mocks or production test controls. */
export async function testPlayableLoop(ctx: {
  origin: string;
  password: string;
  sql: postgres.Sql;
}) {
  mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true }),
    errors: string[] = [],
    checks: unknown[] = [];
  const context = await browser.newContext({
      viewport: { width: 900, height: 960 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  const get = async () => {
    const r = await context.request.get(ctx.origin + "/api/playtest");
    assert.equal(r.status(), 200);
    return playtestProfile.parse((await r.json()).profile);
  };
  const post = async (body: unknown) => {
    const r = await context.request.post(ctx.origin + "/api/playtest", {
      headers: { Origin: ctx.origin },
      data: body,
    });
    assert.equal(r.status(), 200, await r.text());
    return r.json();
  };
  const saveFixture = async (p: PlaytestProfile) => {
    await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(p)},revision=${p.revision} WHERE id=${p.id}`;
  };
  async function capture(name: string) {
    for (const width of [390, 900, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      const scan = await new AxeBuilder({ page })
        .include(".playtest-shell")
        .analyze();
      assert.deepEqual(scan.violations, []);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.screenshot({
        path: `${folder}/${name}-${width}.png`,
        fullPage: false,
      });
      checks.push({ name, width, axe: 0, overflow: false });
    }
    await page.setViewportSize({ width: 900, height: 960 });
  }
  try {
    await page.goto(ctx.origin + "/login");
    await page.getByLabel("Alias", { exact: true }).fill("QA ciclo aislado");
    await page
      .getByLabel("Contraseña compartida", { exact: true })
      .fill(ctx.password);
    const loginResponse = page.waitForResponse(
      (r) =>
        r.url() === ctx.origin + "/api/session" &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    const authenticated = await loginResponse;
    assert.equal(authenticated.status(), 303);
    // The isolated production build serves HTTP loopback; preserve signed values,
    // adapting only the browser transport flag. Production cookie policy stays Secure.
    const headers = await authenticated.headersArray();
    await context.addCookies(
      headers
        .filter((h) => h.name.toLowerCase() === "set-cookie")
        .map((h) => {
          const pair = h.value.split(";")[0]!,
            equal = pair.indexOf("=");
          return {
            name: pair.slice(0, equal),
            value: pair.slice(equal + 1),
            url: ctx.origin,
            httpOnly: true,
            sameSite: "Strict" as const,
            secure: false,
          };
        }),
    );
    await page.goto(ctx.origin + "/");
    await expect(
      page.getByRole("heading", { name: "Crea tu personaje", exact: true }),
    ).toBeVisible();
    let p = await get();
    assert.equal(p.characters.length, 0);
    let draft = changeBasicCreationRoute(
      newBasicCreationDraft(p.id, randomUUID(), "loop-13"),
      { cityId: "ficino_city_982", sex: "female" },
    );
    for (let n = 0; n < 8; n++) {
      const view = basicCreationPreview(draft),
        decisions = structuredClone(draft.decisions);
      for (const g of view.groups)
        if (g.key.startsWith("archetype:") && !decisions.specializations[g.key])
          decisions.specializations[g.key] =
            "Disciplina de ensayo " +
            Object.keys(decisions.specializations).length;
      draft = updateBasicCreationDraft(draft, {
        decisions,
        step: 4,
        revealed: [0, 1, 2, 3, 4],
      });
    }
    assert.equal(
      basicCreationPreview(draft).result.route.archetypeId,
      "scholar",
    );
    const key = "tnl-playtest-creation-v1." + p.id;
    await page.evaluate(
      ({ key, draft }) => localStorage.setItem(key, JSON.stringify(draft)),
      { key, draft },
    );
    await page.goto(ctx.origin + "/playtest/create");
    const group = page.getByRole("group", {
      name: "Habilidades adicionales",
      exact: true,
    });
    await group
      .getByRole("checkbox", { name: "Dominio de Dagas", exact: true })
      .check();
    const stored = JSON.parse(
        await page.evaluate((key) => localStorage.getItem(key)!, key),
      ) as BasicCreationDraft,
      extra = basicCreationPreview(stored).groups.find(
        (g) => g.key === "additionalSkills",
      )!;
    for (const id of extra.options
      .filter(
        (id) =>
          id !== "dominio_de_dagas" &&
          !catalog.skills.find((d) => d.id === id)!.trained &&
          !catalog.skills.find((d) => d.id === id)!.specialized,
      )
      .slice(0, extra.count - 1))
      await group
        .getByRole("checkbox", {
          name: catalog.skills.find((d) => d.id === id)!.label,
          exact: true,
        })
        .check();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page
      .getByRole("button", { name: "Ver posesiones iniciales", exact: true })
      .click();
    await page.getByRole("button", { name: "Continuar", exact: true }).click();
    await page
      .getByLabel("Nombre del personaje", { exact: true })
      .fill("Scholar del ciclo QA");
    await page
      .getByRole("button", { name: "Crear personaje", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Recursos del personaje", exact: true }),
    ).toBeVisible();
    p = await get();
    let c = p.characters[0]!;
    assert.equal(c.progression.crystals.small, 10);
    assert.equal(c.goldTokens, 150);
    assert.ok(
      c.progression.skills.find((s) => s.catalogId === "dominio_de_dagas")!
        .training > 0,
    );
    const originInventory = structuredClone(c.inventory);
    await capture("created-home");
    await page.goto(ctx.origin + "/playtest/shop");
    for (const label of ["Hacha de combate", "Media", "Escudo ligero"]) {
      await page
        .getByRole("tab", {
          name: label === "Hacha de combate" ? "Armas" : "Armaduras",
          exact: true,
        })
        .click();
      await page
        .getByRole("button", { name: "Comprar " + label, exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Confirmar compra", exact: true })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Cerrar resultado", exact: true })
        .click();
    }
    p = await get();
    c = p.characters[0]!;
    assert.equal(c.goldTokens, 20);
    assert.deepEqual(c.equipment, {
      mainHand: null,
      offHand: null,
      armor: null,
    });
    await page.goto(ctx.origin + "/playtest/equipment");
    for (const [label, button] of [
      ["Hacha de combate", "Equipar en mano principal"],
      ["Media", "Equipar armadura"],
      ["Escudo ligero", "Equipar en mano secundaria"],
    ] as const) {
      await page
        .locator(".pt-inventory")
        .getByRole("button", { name: new RegExp(label) })
        .click();
      await page.getByRole("button", { name: button, exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Desequipar objeto", exact: true }),
      ).toBeVisible();
    }
    p = await get();
    c = p.characters[0]!;
    assert.ok(c.equipment.mainHand && c.equipment.offHand && c.equipment.armor);
    await capture("equipped");
    async function fight(
      kind: "random" | "coliseum",
      wanted: "victory" | "escape" | "defeat" = "victory",
    ) {
      const choose = (state: TacticalState) =>
        wanted === "victory"
          ? chooseTacticalAction(state, state.setup.player, standardProfile)
              ?.action
          : (getLegalActions(state, state.setup.player).find(
              (a) => a.kind === "defend" && a.defense === "none",
            ) ??
            getLegalActions(state, state.setup.player).find(
              (a) => a.kind === "opportunity" && !a.accept,
            ) ??
            getLegalActions(state, state.setup.player).find(
              (a) => a.kind === (wanted === "escape" ? "flee" : "end"),
            ));
      const matches = (outcome: string | null) =>
        wanted === "victory"
          ? outcome === "won_encounter"
          : wanted === "escape"
            ? outcome === "escaped_encounter"
            : ["incapacitated", "dead", "lost_control"].includes(outcome ?? "");
      const before = await get();
      await page.goto(
        ctx.origin + (kind === "random" ? "/playtest" : "/playtest/coliseum"),
      );
      if (kind === "random")
        await page
          .getByRole("button", { name: "Combate aleatorio", exact: true })
          .click();
      else
        await page
          .locator(".pt-levels article")
          .first()
          .getByRole("button")
          .click();
      await page.waitForURL(/\/playtest\/combat\//);
      const actual = await get(),
        e = actual.encounters.at(-1)!,
        op = actual.operations.find(
          (o) =>
            o.kind === "encounter" &&
            (o.result as { encounterId?: string }).encounterId === e.id,
        )!;
      let prepared: PlaytestProfile | null = null;
      // Only choose a reproducible test seed. Statistics, rules and outcomes stay real.
      for (let n = 0; n < 120; n++) {
        const start = structuredClone(before);
        startPlaytestEncounter(
          start,
          {
            operationId: op.id,
            expectedRevision: before.revision,
            kind,
            level: kind === "coliseum" ? 1 : null,
          },
          provider,
          {
            id: e.id,
            seed: "playable-loop-" + kind + "-" + n,
            now: e.createdAt,
          },
        );
        const completed = structuredClone(start),
          entry = completed.encounters.at(-1)!;
        for (let step = 0; step < 500 && !entry.finalizedAt; step++) {
          const state = restoreTacticalEncounter(entry.state),
            choice = choose(state);
          if (!choice) break;
          actPlaytestEncounter(
            completed,
            {
              operationId: randomUUID(),
              encounterId: entry.id,
              expectedRevision: entry.revision,
              action: choice,
            },
            e.createdAt,
          );
        }
        if (
          matches(entry.outcome) &&
          (wanted !== "victory" ||
            kind !== "random" ||
            (entry.reward?.crystals.small ?? 0) > 0)
        ) {
          prepared = start;
          break;
        }
      }
      assert.ok(
        prepared,
        "Una semilla de victoria legal debe estar disponible para este ensayo",
      );
      await saveFixture(prepared);
      await page.reload();
      const human = restoreTacticalEncounter(
        prepared.encounters.at(-1)!.state,
      ).actors.find((a) => a.fighter.id === c.id)!.fighter;
      if (kind === "random" && wanted === "victory") {
        assert.equal(attackSkill(human).mastery, 0);
        assert.equal(
          attackSkill(human).capacity,
          2 * c.progression.attributes.strength + 2,
        );
        await capture("domain-zero-combat");
      }
      let live = await get(),
        entry = live.encounters.at(-1)!;
      for (let step = 0; step < 500 && !entry.finalizedAt; step++) {
        const state = restoreTacticalEncounter(entry.state),
          choice = choose(state);
        assert.ok(choice);
        await post({
          action: "act",
          request: {
            operationId: randomUUID(),
            encounterId: entry.id,
            expectedRevision: entry.revision,
            action: choice,
          },
        });
        live = await get();
        entry = live.encounters.at(-1)!;
      }
      assert.ok(
        matches(entry.outcome),
        entry.outcome ?? "Encuentro sin terminar",
      );
      await page.reload();
      await expect(
        page.getByRole("region", {
          name: "Resultado del encuentro",
          exact: true,
        }),
      ).toBeVisible();
      const beforeReload = JSON.stringify(await get());
      await page.reload();
      await expect(
        page.getByRole("region", {
          name: "Resultado del encuentro",
          exact: true,
        }),
      ).toBeVisible();
      assert.equal(JSON.stringify(await get()), beforeReload);
      checks.push({
        fight: kind,
        seed: entry.seed,
        outcome: entry.outcome,
        reward: entry.reward,
      });
      return entry;
    }
    const random = await fight("random");
    assert.equal(random.reward?.status, "awarded");
    await capture("victory");
    await page
      .getByRole("link", { name: "Volver a Home", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Recursos del personaje", exact: true }),
    ).toBeVisible();
    p = await get();
    c = p.characters[0]!;
    assert.deepEqual(
      c.inventory.filter((i) => i.source === "origin"),
      originInventory,
    );
    assert.equal(
      c.progression.crystals.small,
      10 + random.reward!.crystals.small,
    );
    let learnCount = 0;
    await context.route("**/api/playtest", async (route) => {
      const body =
        route.request().method() === "POST"
          ? route.request().postDataJSON()
          : null;
      if (body?.action === "learn") {
        const saved = await get();
        learnCount++;
        learnPlaytestSkill(saved, body.request, catalog, {
          seed: learningSeed(learnCount === 1 ? 9 : 10),
          now: new Date().toISOString(),
        });
        await saveFixture(saved);
      }
      await route.continue();
    });
    await page.goto(ctx.origin + "/playtest/level-up");
    for (const attempt of [1, 2]) {
      await page
        .getByRole("button", { name: "Entrenar nueva habilidad", exact: true })
        .click();
      let dialog = page.getByRole("dialog");
      await dialog
        .getByRole("button", {
          name: /^Aprender Dominio de Hachas/,
        })
        .click();
      for (let i = 0; i < 5; i++)
        await dialog
          .getByRole("button", { name: "Agregar small", exact: true })
          .click();
      await dialog
        .getByRole("button", { name: "Confirmar aprendizaje", exact: true })
        .click();
      dialog = page.getByRole("dialog", {
        name: "Resultado de aprendizaje",
        exact: true,
      });
      await expect(dialog).toContainText(
        attempt === 1 ? "Intento fallido" : "Aprendida",
      );
      await capture(attempt === 1 ? "learn-failed" : "learn-success");
      await dialog
        .getByRole("button", { name: "Cerrar resultado", exact: true })
        .click();
    }
    await context.unroute("**/api/playtest");
    assert.equal(learnCount, 2);
    p = await get();
    c = p.characters[0]!;
    assert.equal(
      c.progression.skills.find((s) => s.catalogId === "dominio_de_hachas")!
        .training,
      10,
    );
    const daggers = c.progression.skills.find(
        (s) => s.catalogId === "dominio_de_dagas",
      )!,
      oldTraining = daggers.training;
    await post({
      action: "improve",
      request: {
        operationId: randomUUID(),
        characterId: c.id,
        expectedRevision: c.revision,
        kind: "skill",
        targetId: daggers.id,
        crystals: { small: 1, medium: 0, large: 0 },
      },
    });
    p = await get();
    assert.ok(
      p.characters[0]!.progression.skills.find((s) => s.id === daggers.id)!
        .training > oldTraining,
    );
    await page.goto(ctx.origin + "/playtest/shop");
    await page
      .getByRole("button", { name: "Comprar Daga", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirmar compra", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar resultado", exact: true })
      .click();
    await page.getByRole("button", { name: "Vender", exact: true }).click();
    await page
      .getByRole("button", { name: "Vender Daga", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirmar venta", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar resultado", exact: true })
      .click();
    const first = await fight("coliseum");
    assert.equal(first.reward?.status, "awarded");
    assert.deepEqual((await get()).characters[0]!.completedLevels, [1]);
    const second = await fight("coliseum");
    assert.equal(second.reward?.status, "none");
    await capture("repeat-no-reward");
    await page.goto(ctx.origin + "/playtest/coliseum");
    await expect(
      page.locator(".pt-levels article").nth(1).getByRole("button"),
    ).toBeEnabled();
    await capture("coliseum-unlocked");
    assert.equal((await fight("random", "escape")).reward?.status, "none");
    await capture("escaped-no-reward");
    await page.goto(ctx.origin + "/playtest/equipment");
    await page
      .getByRole("button", { name: "Desequipar Armadura", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Desequipar Armadura", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Desequipar Mano secundaria", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Desequipar Mano secundaria",
        exact: true,
      }),
    ).toHaveCount(0);
    assert.equal((await fight("random", "defeat")).reward?.status, "none");
    await capture("defeat-no-reward");
    await page.goto(ctx.origin + "/advanced");
    await page
      .getByRole("button", { name: "Comenzar combate", exact: true })
      .click();
    await expect(
      page.getByRole("link", { name: "← Volver a Home", exact: true }),
    ).toBeVisible();
    assert.deepEqual(errors, []);
    writeFileSync(
      folder + "/verification.json",
      JSON.stringify(
        {
          scope:
            "Sesión real, build producción y SQL aislado; ningún response.fulfill. Fixture solo elige semillas de combate válidas y persiste resultados de aprendizaje controlados para comprobar recuperación idempotente. No cambia estadísticas, inventario o dinero ni fuerza resultados en producción.",
          checks,
          errors,
          profileId: p.id,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      "Ciclo E2E real: login/Scholar/Dominio/compras/equipo/arma0/victoria/lote/9falla10aprende/mejora/venta/Coliseo/repetición/reload; capturas390/900/1440 correctas.",
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
