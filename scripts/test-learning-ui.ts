import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCatalogCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import { playtestEquipmentCatalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog } from "../packages/fixtures/src/playtest-encounters.ts";
import { learnPlaytestSkill } from "../packages/engine/src/playtest-learning.ts";
import { seedRng, rollDie } from "../packages/engine/src/rng.ts";
function seedFor(total: number) {
  for (let i = 0; i < 10000; i++) {
    const seed = "learn-ui-" + i,
      [a, r] = rollDie(seedRng(seed), 4),
      [b, next] = rollDie(r, 4),
      [c] = rollDie(next, 4);
    if (a + b + c === total) return seed;
  }
  throw new Error("seed");
}
const folder = "reports/playtest-fixes/learning-v2";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 900, 390]) {
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!;
    c.progression.skills = [];
    c.progression.crystals = { small: 10, medium: 4, large: 6 };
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
            characters: profile.characters.map((c) =>
              playtestCatalogCharacterView(c, catalog),
            ),
            catalog: playtestEquipmentCatalog,
            levels: playtestLevelCatalog,
            storage: "ui-fixture",
          },
        });
      const body = route.request().postDataJSON();
      assert.equal(body.action, "learn");
      posts++;
      const result = learnPlaytestSkill(profile, body.request, catalog, {
        seed: seedFor(posts === 1 ? 9 : 10),
        now: "2026-12-02T12:00:00.000Z",
      });
      if (posts === 2) return route.abort("failed");
      return route.fulfill({ json: { result } });
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") +
        "/playtest/level-up",
    );
    const domain = catalog.skills.find(
      (s) =>
        s.trained && s.id.startsWith("dominio") && !s.specialized && !s.seer,
    )!;
    for (const round of [0, 1]) {
      await page
        .getByRole("button", { name: "Entrenar nueva habilidad", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("combobox")).toHaveCount(0);
      await expect(dialog.getByRole("tab")).toHaveCount(4);
      await expect(dialog.locator(".pt-learning-choice")).toHaveCount(
        catalog.skills.filter(
          (d) => d.trained && d.id.startsWith("dominio") && !d.seer,
        ).length,
      );
      await page.screenshot({
        path: `${folder}/catalog-${width}-${round}.png`,
      });
      const catalogAxe = await new AxeBuilder({ page })
        .include(".pt-upgrade-dialog")
        .analyze();
      assert.deepEqual(catalogAxe.violations, []);
      await dialog.getByRole("tab", { name: "Dominios", exact: true }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(
        dialog.getByRole("tab", { name: "Especializaciones", exact: true }),
      ).toHaveAttribute("aria-selected", "true");
      await dialog
        .getByRole("tab", { name: "Facultades", exact: true })
        .click();
      await expect(dialog.getByRole("tabpanel")).toContainText(
        "requieren condición Seer",
      );
      await dialog.getByRole("tab", { name: "Otras", exact: true }).click();
      await page.keyboard.press("Home");
      await expect(
        dialog.getByRole("tab", { name: "Dominios", exact: true }),
      ).toBeFocused();
      await dialog
        .getByLabel("Buscar habilidad", { exact: true })
        .fill(domain.label);
      await expect(dialog.locator(".pt-learning-choice")).toHaveCount(1);
      await dialog
        .getByRole("button", { name: new RegExp("^Aprender " + domain.label) })
        .click();
      await expect(dialog.getByRole("heading", { level: 3 })).toBeFocused();
      await dialog
        .getByRole("button", { name: "← Cambiar habilidad", exact: true })
        .click();
      await expect(
        dialog.getByRole("button", {
          name: new RegExp("^Aprender " + domain.label),
        }),
      ).toBeFocused();
      await dialog
        .getByRole("button", { name: new RegExp("^Aprender " + domain.label) })
        .click();
      const confirm = dialog.getByRole("button", {
        name: "Confirmar aprendizaje",
        exact: true,
      });
      await expect(confirm).toBeDisabled();
      await dialog
        .getByRole("button", { name: "Agregar small", exact: true })
        .click();
      await expect(confirm).toBeDisabled();
      await dialog
        .getByRole("button", { name: "Agregar small", exact: true })
        .click();
      await expect(confirm).toBeDisabled();
      await dialog
        .getByRole("button", { name: "Agregar small", exact: true })
        .click();
      await expect(confirm).toBeEnabled();
      const axe = await new AxeBuilder({ page })
        .include(".pt-upgrade-dialog")
        .analyze();
      assert.deepEqual(axe.violations, []);
      await page.screenshot({ path: `${folder}/risk-${width}-${round}.png` });
      await confirm.click();
      if (round === 1) await page.reload();
      const result = page.getByRole("dialog", {
        name: "Resultado de aprendizaje",
        exact: true,
      });
      await expect(result).toContainText(
        round === 0 ? "Intento fallido" : "Aprendida",
      );
      await expect(result).toContainText(round === 0 ? "Total 9" : "Total 10");
      await expect(result).toContainText("Mínimo 10");
      await page.screenshot({ path: `${folder}/result-${width}-${round}.png` });
      await result
        .getByRole("button", { name: "Cerrar resultado", exact: true })
        .click();
      await expect(
        page.getByRole("button", {
          name: "Entrenar nueva habilidad",
          exact: true,
        }),
      ).toBeFocused();
    }
    assert.equal(posts, 2);
    assert.equal(c.progression.crystals.small, 4);
    assert.equal(
      c.progression.skills.find((s) => s.catalogId === domain.id)!.training,
      10,
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    assert.equal(overflow, false);
    checks.push({ width, posts, crystals: c.progression.crystals, overflow });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/verification.json",
    JSON.stringify({ checks, errors }, null, 2) + "\n",
  );
  console.log(
    "Aprendizaje UI: pestañas/listado sin selects,9falla/10aprende, búsqueda, teclado, respuesta perdida/reload, foco/axe1440/900/390 correctos.",
  );
} finally {
  await browser.close();
}
