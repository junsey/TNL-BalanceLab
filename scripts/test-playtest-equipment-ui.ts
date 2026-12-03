import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { equipPlaytestCharacter } from "../packages/engine/src/playtest-equipment.ts";
const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = "reports/playtest-v2/equipment-ui";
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
      profile = watchmanPlaytestFixture(),
      character = profile.characters[0]!;
    let writeCount = 0;
    const requestIds: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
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
      try {
        const input = route.request().postDataJSON();
        assert.equal(input.action, "equip");
        writeCount++;
        requestIds.push(input.request.operationId);
        if (writeCount === 1) return route.abort("failed");
        const result = equipPlaytestCharacter(
          profile,
          input.request,
          catalog,
          "2026-11-29T15:00:00.000Z",
        );
        if (writeCount === 2) return route.abort("failed");
        return route.fulfill({ json: { result } });
      } catch (e) {
        return route.fulfill({
          status: 400,
          json: { error: e instanceof Error ? e.message : "Error" },
        });
      }
    });
    await p.goto(origin + "/playtest/equipment");
    await expect(
      p.getByRole("heading", { name: "Equipamiento", exact: true }),
    ).toBeVisible();
    await p
      .getByRole("button", { name: "Desequipar Mano principal", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "Reintentar guardado", exact: true }),
    ).toBeVisible();
    await p.reload();
    await p
      .getByRole("button", { name: "Reintentar guardado", exact: true })
      .click();
    await expect(
      p.getByRole("status").filter({ hasText: "Equipamiento guardado" }),
    ).toBeVisible();
    assert.equal(character.equipment.mainHand, null);
    assert.equal(writeCount, 2);
    assert.equal(
      new Set(requestIds).size,
      1,
      "A failed request survives reload with the same operation ID",
    );
    await p.reload();
    await expect(
      p.getByRole("button", { name: "Desequipar Mano principal", exact: true }),
    ).toHaveCount(0);
    await p.getByLabel("Tipo", { exact: true }).selectOption("weapon");
    await p.getByRole("button", { name: /Un Diskos de servicio/ }).click();
    await p
      .getByRole("button", { name: "Equipar en mano principal", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "Desequipar Mano principal", exact: true }),
    ).toBeVisible();
    await p.getByLabel("Tipo", { exact: true }).selectOption("possession");
    await p.getByRole("button", { name: /Una nightsuit/ }).click();
    await expect(
      p.getByText("Posesión narrativa. No tiene un modelo", { exact: false }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Equipar armadura", exact: true }),
    ).toHaveCount(0);
    await p.screenshot({
      path: `${folder}/equipment-${width}.png`,
      fullPage: false,
    });
    let scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    const before = JSON.stringify(profile);
    await p.goto(origin + "/playtest/shop");
    await expect(
      p.getByRole("heading", { name: "Tienda", exact: true }),
    ).toBeVisible();
    await p.getByLabel("Tipo", { exact: true }).selectOption("weapon");
    await p
      .getByRole("searchbox", { name: "Buscar por nombre", exact: true })
      .fill("Daga");
    await expect(p.getByRole("article")).toHaveCount(1);
    await p
      .getByRole("button", { name: "Ver detalles de Daga", exact: true })
      .click();
    await expect(
      p.getByRole("heading", { name: "Daga", exact: true }),
    ).toHaveCount(2);
    await expect(
      p.getByText("1D3 | +2D4 | +4D4", { exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Comprar Daga", exact: true }),
    ).toBeEnabled();
    assert.equal(JSON.stringify(profile), before);
    await p.screenshot({
      path: `${folder}/shop-${width}.png`,
      fullPage: false,
    });
    scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false);
    checks.push({
      width,
      overflow,
      axeViolations: scan.violations.length,
      fixture:
        "Fuente Watchman actual, mismo motor de equipo; API interceptada solo para aislar UI. Persistencia SQL se prueba en test:web.",
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    `${folder}/verification.json`,
    JSON.stringify({ checks, errors }, null, 2) + "\n",
  );
  console.log(
    "Equipamiento/Tienda: filtros, detalle, reload, equipar/desequipar, narrativa, catálogo sin compras,1440/390px y axe sin violaciones.",
  );
} finally {
  await browser.close();
}
