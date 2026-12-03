import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
const folder = "reports/shop-v1/sprites",
  origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
        viewport: { width, height: 900 },
      }),
      p = await context.newPage(),
      profile = watchmanPlaytestFixture();
    p.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/api/playtest", (route) =>
      route.fulfill({
        json: {
          profile,
          characters: profile.characters.map(playtestCharacterView),
          catalog,
          levels,
          storage: "ui-fixture",
        },
      }),
    );
    await p.goto(origin + "/playtest/shop");
    await p.getByLabel("Tipo", { exact: true }).selectOption("weapon");
    await expect(p.locator(".pt-shop-grid article")).toHaveCount(6);
    await expect(p.locator('.pt-shop-grid [data-weapon="diskos"]')).toHaveCount(
      1,
    );
    await expect(p.locator(".pt-shop-grid .pt-weapon-sprite")).toHaveCount(6);
    await p
      .locator(".pt-shop-grid")
      .screenshot({ path: `${folder}/weapons-${width}.png` });
    await p
      .getByRole("button", { name: "Ver detalles de Diskos", exact: true })
      .click();
    await expect(p.getByRole("region", { name: "Modos de uso" })).toContainText(
      "Encendido",
    );
    await expect(p.getByRole("region", { name: "Modos de uso" })).toContainText(
      "Apagado",
    );
    await p
      .locator(".pt-selected")
      .screenshot({ path: `${folder}/diskos-${width}.png` });
    const axe = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(axe.violations, []);
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    checks.push({
      width,
      commercialWeapons: 6,
      diskosInstancesInCatalog: 1,
      modes: 2,
      axe: 0,
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log(
    "Weapon sprites: 6 commercial weapons, one Diskos with two modes, responsive and axe verified",
  );
} finally {
  await browser.close();
}
