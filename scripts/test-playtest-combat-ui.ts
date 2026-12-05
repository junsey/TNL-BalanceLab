import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
  abandonPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog as levels,
} from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  restoreTacticalEncounter,
  getLegalActions,
} from "../packages/engine/src/tactical.ts";
import {
  chooseTacticalAction,
  standardProfile,
} from "../packages/engine/src/automation.ts";

const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = process.argv.includes("--compact-dock")
    ? "reports/combat-compact-dock"
    : process.argv.includes("--rewards")
      ? "reports/playtest-fixes/rewards/ui"
      : process.argv.includes("--corrections")
        ? "reports/playtest-fixes/combat-corrections"
        : "reports/playtest-v2/combat-ui",
  now = "2026-11-30T17:00:00.000Z";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
async function capture(p: Page, label: string, width: number) {
  await p.screenshot({
    path: `${folder}/${label}-${width}.png`,
    fullPage: false,
  });
  const scan = await new AxeBuilder({ page: p })
    .include(".playtest-shell")
    .analyze();
  assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
  assert.equal(
    await p.evaluate(
      () => document.documentElement.scrollWidth > innerWidth + 1,
    ),
    false,
    "Page must not overflow horizontally",
  );
}
try {
  for (const width of process.env.TNL_UI_WIDTHS?.split(",").map(Number) ?? [
    1440, 1280, 900, 390,
  ]) {
    let profile = watchmanPlaytestFixture();
    for (let i = 0; i < 100; i++) {
      profile = watchmanPlaytestFixture();
      profile.characters[0]!.completedLevels = [1, 2];
      startPlaytestEncounter(
        profile,
        {
          operationId: randomUUID(),
          expectedRevision: profile.revision,
          kind: "coliseum",
          level: 3,
        },
        provider,
        { id: randomUUID(), seed: "combat-ui-" + i, now },
      );
      if (profile.encounters[0]!.events.length === 0) break;
    }
    const e = profile.encounters[0]!,
      context = await browser.newContext({
        viewport: { width, height: width === 1280 ? 720 : 900 },
        reducedMotion: process.argv.includes("--motion")
          ? "no-preference"
          : "reduce",
      }),
      p = await context.newPage();
    p.setDefaultTimeout(15000);
    console.log("Combat UI viewport", width);
    p.on("pageerror", (e) => errors.push(e.message));
    let posts = 0;
    await context.route("**/api/playtest", async (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({
          json: {
            profile,
            characters: profile.characters.map(playtestCharacterView),
            catalog,
            levels,
            storage: "ui-fixture",
          },
        });
      const body = route.request().postDataJSON();
      posts++;
      assert.ok(["act", "abandon", "start"].includes(body.action));
      if (body.action === "act") {
        assert.equal(
          body.request.action.actor,
          profile.activeCharacterId,
          "Only the PJ is submitted by the UI",
        );
        return route.fulfill({
          json: { result: actPlaytestEncounter(profile, body.request, now) },
        });
      }
      if (body.action === "abandon")
        return route.fulfill({
          json: {
            result: abandonPlaytestEncounter(profile, body.request, now),
          },
        });
      return route.fulfill({
        json: {
          result: startPlaytestEncounter(profile, body.request, provider, {
            id: randomUUID(),
            seed: "ui-new",
            now,
          }),
        },
      });
    });
    await p.goto(origin + "/playtest/combat/" + e.id);
    await expect(
      p.getByRole("heading", { name: "Coliseo · Nivel 3", exact: true }),
    ).toBeVisible();
    await expect(p.locator(".hex")).toHaveCount(19);
    await expect(
      p.getByRole("button", { name: "Seleccionar", exact: true }),
    ).toHaveCount(0);
    await expect(
      p.getByRole("button", { name: "Movimiento", exact: true }),
    ).toBeVisible();
    await capture(p, "opening", width);
    const footer = p.getByRole("complementary", {
      name: "Barra del grupo",
      exact: true,
    });
    await expect(footer).toBeVisible();
    await expect(footer.locator(".party-slot")).toHaveCount(1);
    await expect(footer.locator(".party-vacant")).toHaveCount(3);
    const dock = await footer.locator(".command-pane").boundingBox();
    assert.ok(
      dock && dock.width <= 322 && dock.height <= 960 * 0.55,
      "Command popup stays compact above the party bar",
    );
    const shortcuts = await footer
      .locator(".command-shortcuts button")
      .evaluateAll((buttons) =>
        buttons.map((b) => b.getBoundingClientRect().y),
      );
    assert.equal(
      new Set(shortcuts).size,
      1,
      "Three shortcuts stay on one line",
    );
    const clipped = await p.locator(".battlefield").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll(".hex")).some((hex) => {
        const b = hex.getBoundingClientRect();
        return (
          b.left < r.left - 1 ||
          b.right > r.right + 1 ||
          b.top < r.top - 1 ||
          b.bottom > r.bottom + 1
        );
      });
    });
    assert.equal(clipped, false, "All 19 hexagons must fit inside the board");
    await p
      .locator(".combat-layout")
      .screenshot({ path: `${folder}/layout-${width}.png` });
    const rects = await p.locator(".combat-layout").evaluate((el) =>
      Array.from(el.children)
        .filter((c) => !c.matches(".party-bar"))
        .map((c) => {
          const r = c.getBoundingClientRect();
          return { x: r.x, width: r.width, y: r.y };
        }),
    );
    if (width >= 1100) {
      assert.ok(
        rects[1]!.width > rects[0]!.width && rects[1]!.width > rects[2]!.width,
      );
      if (width === 1440) assert.ok(rects[1]!.width >= width * 0.45);
    }
    const first = p
      .locator(".enemy-panel button")
      .filter({ hasText: /^Ver E1/ })
      .first();
    await footer.locator(".dock-commands > summary").click();
    await first.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await first.click();
    await expect(
      p.locator('.hex-targets button[aria-pressed="true"]'),
    ).toHaveCount(1);
    await footer.locator(".dock-commands > summary").click();
    await p.getByRole("button", { name: "Movimiento", exact: true }).click();
    await p.getByRole("button", { name: /Mover/ }).click();
    const move = getLegalActions(
      restoreTacticalEncounter(e.state),
      profile.activeCharacterId!,
    ).find((a) => a.kind === "move");
    assert.ok(move && move.kind === "move");
    await p
      .locator(".hex.reachable")
      .filter({ has: p.locator(".zone-meta", { hasText: move.zone }) })
      .first()
      .click();
    await expect(
      p.getByRole("button", { name: "Movimiento", exact: true }),
    ).toBeVisible();
    assert.equal(posts, 1);
    await p.reload();
    await expect(
      p.getByRole("heading", { name: "Coliseo · Nivel 3", exact: true }),
    ).toBeVisible();
    assert.equal(posts, 1, "Reload must not submit another action");
    // Materialize a genuine server reaction, then verify manual defense UI.
    for (
      let i = 0;
      i < 100 && !restoreTacticalEncounter(e.state).pending && !e.finalizedAt;
      i++
    ) {
      const st = restoreTacticalEncounter(e.state),
        a = chooseTacticalAction(st, st.setup.player, standardProfile);
      assert.ok(a);
      actPlaytestEncounter(
        profile,
        {
          operationId: randomUUID(),
          encounterId: e.id,
          expectedRevision: e.revision,
          action: a.action,
        },
        now,
      );
    }
    assert.ok(
      restoreTacticalEncounter(e.state).pending,
      "Fixture must reach a PJ defense",
    );
    await p.reload();
    await expect(p.getByRole("dialog")).toBeVisible();
    await capture(p, "defense", width);
    const defense = getLegalActions(
      restoreTacticalEncounter(e.state),
      profile.activeCharacterId!,
    ).find((a) => a.kind === "defend");
    assert.ok(defense);
    const beforeDefensePosts = posts;
    await p.locator(".duel-reactions button").first().click();
    await expect.poll(() => posts).toBe(beforeDefensePosts + 1);
    await expect(
      p.getByRole("button", { name: "Continuar", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await capture(p, "defense-result", width);
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    // Resolve the remainder through the same service, never fabricate an outcome.
    for (let i = 0; i < 1000 && !e.finalizedAt; i++) {
      const st = restoreTacticalEncounter(e.state),
        a = chooseTacticalAction(st, st.setup.player, standardProfile);
      assert.ok(a);
      actPlaytestEncounter(
        profile,
        {
          operationId: randomUUID(),
          encounterId: e.id,
          expectedRevision: e.revision,
          action: a.action,
        },
        now,
      );
    }
    assert.ok(e.finalizedAt);
    await p.reload();
    await expect(
      p.getByRole("region", { name: "Resultado del encuentro" }),
    ).toBeVisible();
    await expect(
      p.getByRole("dialog", { name: "Resultado del encuentro", exact: true }),
    ).toBeVisible();
    assert.match(
      await p
        .locator("dialog[open]")
        .evaluate((el) => getComputedStyle(el, "::backdrop").backgroundColor),
      /rgba/,
    );
    if (e.reward?.status === "awarded") {
      const reward = p.getByRole("region", {
        name: "Recompensas recibidas",
        exact: true,
      });
      await expect(reward).toContainText(
        `+${e.reward.goldTokens} Fichas doradas`,
      );
      await expect(reward).toBeVisible();
      await expect(reward.getByRole("listitem")).toHaveCount(
        1 + Object.values(e.reward.crystals).filter((n) => n > 0).length,
      );
    } else
      await expect(
        p.getByRole("region", { name: "Resultado del encuentro" }),
      ).toContainText(
        e.reward?.reason ?? "Encuentro histórico sin recompensas",
      );
    const rewardBalance = JSON.stringify(
        profile.characters[0]!.progression.crystals,
      ),
      rewardGold = profile.characters[0]!.goldTokens,
      postsBeforeReload = posts;
    await p.reload();
    await expect(
      p.getByRole("region", { name: "Resultado del encuentro" }),
    ).toBeVisible();
    assert.equal(posts, postsBeforeReload);
    assert.equal(profile.characters[0]!.goldTokens, rewardGold);
    assert.equal(
      JSON.stringify(profile.characters[0]!.progression.crystals),
      rewardBalance,
    );
    await capture(p, "result", width);
    await p.goto(origin + "/playtest/coliseum");
    await expect(p.locator(".pt-levels article")).toHaveCount(5);
    await expect(
      p.locator(".pt-levels article").nth(3).getByRole("button"),
    ).toBeDisabled();
    await expect(
      p.locator(".pt-levels article").nth(4).getByRole("button"),
    ).toBeDisabled();
    await capture(p, "coliseum", width);
    checks.push({
      width,
      posts,
      outcome: e.outcome,
      events: e.events.length,
      reward: e.reward,
      axe: 0,
      columns: rects,
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log("Playtest combat UI OK", checks);
} finally {
  await browser.close();
}
