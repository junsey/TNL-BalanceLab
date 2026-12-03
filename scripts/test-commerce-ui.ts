import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import { tradePlaytest } from "../packages/engine/src/playtest-commerce.ts";
const folder = "reports/playtest-fixes/commerce";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 900, 390]) {
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!;
    c.goldTokens = 150;
    const context = await browser.newContext({
        viewport: { width, height: 960 },
      }),
      page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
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
      assert.ok(body.action === "purchase" || body.action === "sale");
      posts++;
      const result = tradePlaytest(
        profile,
        body.action,
        body.request,
        catalog,
        { now: "2026-12-02T12:00:00.000Z", newId: randomUUID },
      );
      if (posts === 1) return route.abort("failed");
      return route.fulfill({ json: { result } });
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") + "/playtest/shop",
    );
    await expect(
      page.getByRole("heading", { name: "Tienda", exact: true }),
    ).toBeVisible();
    assert.equal(
      await page
        .getByRole("option", { name: "Posesiones", exact: true })
        .count(),
      0,
    );
    await page.getByLabel("Tipo", { exact: true }).selectOption("weapon");
    await expect(page.locator(".pt-shop-grid article")).toHaveCount(6);
    await page
      .getByRole("button", { name: "Comprar Daga", exact: true })
      .click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Cantidad", { exact: true }).fill("11");
    await expect(
      dialog.getByRole("button", { name: "Confirmar compra", exact: true }),
    ).toBeDisabled();
    await expect(dialog).toContainText("Faltan 15");
    await dialog.getByLabel("Cantidad", { exact: true }).fill("2");
    await expect(dialog).toContainText("Total: 30");
    let scan = await new AxeBuilder({ page })
      .include(".pt-upgrade-dialog")
      .analyze();
    assert.deepEqual(scan.violations, []);
    await page.screenshot({ path: `${folder}/purchase-${width}.png` });
    await dialog
      .getByRole("button", { name: "Confirmar compra", exact: true })
      .click();
    await page.reload();
    dialog = page.getByRole("dialog", {
      name: "Operación guardada",
      exact: true,
    });
    await expect(dialog).toContainText("Compra completada");
    await expect(dialog).toContainText("150 → 120");
    await dialog
      .getByRole("button", { name: "Cerrar resultado", exact: true })
      .click();
    assert.equal(posts, 1);
    assert.equal(c.inventory.filter((i) => i.source === "purchase").length, 2);
    assert.ok(
      !Object.values(c.equipment).includes(
        c.inventory.find((i) => i.source === "purchase")!.id,
      ),
    );
    await page.getByRole("button", { name: "Vender", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Vender Diskos", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Vender Daga", exact: true })
      .first()
      .click();
    dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Precio unitario: 7");
    await dialog
      .getByRole("button", { name: "Confirmar venta", exact: true })
      .click();
    dialog = page.getByRole("dialog", {
      name: "Operación guardada",
      exact: true,
    });
    await expect(dialog).toContainText("Venta completada");
    await expect(dialog).toContainText("120 → 127");
    await page.screenshot({ path: `${folder}/sale-${width}.png` });
    await dialog
      .getByRole("button", { name: "Cerrar resultado", exact: true })
      .click();
    scan = await new AxeBuilder({ page }).include(".playtest-shell").analyze();
    assert.deepEqual(scan.violations, []);
    assert.equal(posts, 2);
    assert.equal(c.goldTokens, 127);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false);
    checks.push({ width, posts, balance: c.goldTokens, overflow, axe: 0 });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/verification.json",
    JSON.stringify({ checks, errors }, null, 2) + "\n",
  );
  console.log(
    "Comercio UI: compra/venta, saldo, imposible bloqueado, equipado, respuesta perdida/reload, axe1440/900/390 correctos.",
  );
} finally {
  await browser.close();
}
