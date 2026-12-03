import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import {
  isCommercialItem,
  tradePlaytest,
} from "../packages/engine/src/playtest-commerce.ts";
const folder = "reports/playtest-fixes/shop-categories";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 900, 390]) {
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!;
    c.goldTokens = 10000;
    for (const item of catalog.filter(isCommercialItem))
      tradePlaytest(
        profile,
        "purchase",
        {
          operationId: randomUUID(),
          characterId: c.id,
          expectedRevision: c.revision,
          catalogId: item.id,
          catalogVersion: item.version,
          quantity: 1,
        },
        catalog,
        { now: "2026-12-02T12:00:00.000Z", newId: randomUUID },
      );
    const before = JSON.stringify(profile),
      context = await browser.newContext({ viewport: { width, height: 1000 } }),
      page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/api/playtest", (route) => {
      assert.equal(route.request().method(), "GET");
      return route.fulfill({
        json: {
          profile,
          characters: profile.characters.map(playtestCharacterView),
          catalog,
          levels,
          storage: "ui-fixture",
        },
      });
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") + "/playtest/shop",
    );
    const tabs = page.getByRole("tablist", {
      name: "Categorías de tienda",
      exact: true,
    });
    await expect(tabs.getByRole("tab")).toHaveCount(3);
    await expect(tabs).toContainText("ArmasArmadurasConsumibles");
    const rects = await tabs
      .getByRole("tab")
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().y));
    assert.ok(rects.every((y) => Math.abs(y - rects[0]!) < 1));
    await page.getByRole("tab", { name: "Armas", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("tab", { name: "Armaduras", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(
      page.getByRole("tab", { name: "Consumibles", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Home");
    await expect(
      page.getByRole("tab", { name: "Armas", exact: true }),
    ).toBeFocused();
    for (const [name, count, kind] of [
      ["Armas", 6, "weapon"],
      ["Armaduras", 5, "armor"],
      ["Consumibles", 2, "consumable"],
    ] as const) {
      await page.getByRole("tab", { name, exact: true }).click();
      const panel = page.getByRole("tabpanel", { name, exact: true });
      await expect(panel.getByRole("article")).toHaveCount(count);
      await expect(panel.locator("article svg")).toHaveCount(count);
      if (kind === "armor") {
        await expect(
          panel.getByRole("heading", { name: "Escudo ligero", exact: true }),
        ).toBeVisible();
        await expect(
          panel.getByRole("heading", { name: "Escudo pesado", exact: true }),
        ).toBeVisible();
      }
      assert.equal(
        await panel.locator('svg:not([aria-hidden="true"])').count(),
        0,
      );
      await panel.screenshot({ path: `${folder}/${kind}-${width}.png` });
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
      checks.push({
        width,
        category: name,
        articles: count,
        sprites: count,
        axe: 0,
      });
    }
    await page.getByRole("button", { name: "Vender", exact: true }).click();
    await expect(
      page
        .getByRole("tabpanel", { name: "Consumibles", exact: true })
        .getByRole("article"),
    ).toHaveCount(2);
    await page.getByRole("tab", { name: "Armaduras", exact: true }).click();
    await expect(
      page
        .getByRole("tabpanel", { name: "Armaduras", exact: true })
        .getByRole("article"),
    ).toHaveCount(5);
    await page.getByRole("tab", { name: "Armas", exact: true }).click();
    await expect(
      page
        .getByRole("tabpanel", { name: "Armas", exact: true })
        .getByRole("article"),
    ).toHaveCount(7);
    assert.equal(
      await page.getByRole("tab", { name: "Otros", exact: true }).count(),
      0,
    );
    assert.equal(JSON.stringify(profile), before);
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/verification.json",
    JSON.stringify(
      { checks, errors, narrativeInventoryPreserved: true },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Tienda: tres pestañas, trece iconos comerciales, escudos en Armaduras, teclado/axe/390/900/1440 y venta sin narrativa correctos.",
  );
} finally {
  await browser.close();
}
