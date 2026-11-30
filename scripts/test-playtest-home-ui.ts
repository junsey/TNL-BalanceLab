import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import {
  emptyPlaytestProfile,
  playtestCharacterView,
  selectPlaytestCharacterOperation,
} from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestEncounterProvider } from "../packages/fixtures/src/playtest-encounters.ts";
import {
  startPlaytestEncounter,
  abandonPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = "reports/playtest-v2/home-ui";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
        viewport: { width, height: 900 },
      }),
      p = await context.newPage();
    let profile = emptyPlaytestProfile(randomUUID()),
      failRead = false;
    p.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/api/playtest", async (route) => {
      if (route.request().method() === "GET") {
        if (failRead) {
          return route.fulfill({
            status: 503,
            json: { error: "Fallo de conexión de ensayo" },
          });
        }
        return route.fulfill({
          json: {
            profile,
            characters: profile.characters.map(playtestCharacterView),
            catalog,
            levels,
            storage: "ui-fixture",
          },
        });
      }
      const input = route.request().postDataJSON();
      if (input.action === "abandon")
        return route.fulfill({
          json: {
            result: abandonPlaytestEncounter(
              profile,
              input.request,
              "2026-11-29T16:00:00.000Z",
            ),
          },
        });
      assert.equal(input.action, "select");
      return route.fulfill({
        json: {
          result: selectPlaytestCharacterOperation(
            profile,
            {
              operationId: input.operationId,
              characterId: input.characterId,
              expectedRevision: input.expectedRevision,
            },
            "2026-11-29T16:00:00.000Z",
          ),
        },
      });
    });
    await p.goto(origin + "/playtest");
    await expect(
      p.getByRole("heading", { name: "Crea tu personaje", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("link", { name: "Avanzado", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Salir", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("region", { name: "Recursos del personaje" }),
    ).toHaveCount(0);
    await expect(
      p.getByRole("heading", { name: "Tienda", exact: true }),
    ).toHaveCount(0);
    await p.screenshot({
      path: `${folder}/empty-${width}.png`,
      fullPage: false,
    });
    let scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    await p.getByRole("link", { name: "Crear personaje", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Crear personaje", exact: true }),
    ).toBeVisible();
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    failRead = true;
    await p.reload();
    await expect(
      p.getByRole("alert").filter({ hasText: "Fallo de conexión de ensayo" }),
    ).toBeVisible();
    await expect(
      p.getByRole("heading", { name: "Crea tu personaje", exact: true }),
    ).toHaveCount(0);
    failRead = false;
    await p
      .getByRole("button", { name: "Reintentar carga", exact: true })
      .click();
    await expect(
      p.getByRole("heading", { name: "Crea tu personaje", exact: true }),
    ).toBeVisible();
    profile = watchmanPlaytestFixture();
    const another = watchmanPlaytestFixture("Otra guardia").characters[0]!;
    another.ownerId = profile.id;
    profile.characters.push(another);
    profile.revision++;
    await p.reload();
    await expect(
      p.getByRole("heading", { name: "Watchman de ensayo", exact: true }),
    ).toBeVisible();
    await expect(p.getByLabel("Recursos del personaje")).toBeVisible();
    await expect(
      p.getByRole("link", { name: "Entrar al Coliseo", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Combate aleatorio", exact: true }),
    ).toBeDisabled();
    const before = structuredClone(profile.characters[0]);
    await p.screenshot({
      path: `${folder}/active-${width}.png`,
      fullPage: false,
    });
    scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await p.getByRole("link", { name: "Ver ficha", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Fuerza", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByText("Entrenamiento", { exact: false }).first(),
    ).toBeVisible();
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    await p
      .getByRole("link", { name: "Cambiar personaje", exact: true })
      .click();
    await p
      .getByRole("button", {
        name: "Usar este personaje: Otra guardia",
        exact: true,
      })
      .click();
    await expect(
      p.getByRole("status").filter({ hasText: "Personaje activo actualizado" }),
    ).toBeVisible();
    assert.equal(profile.activeCharacterId, another.id);
    assert.deepEqual(profile.characters[0], before);
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    await expect(
      p.getByRole("heading", { name: "Otra guardia", exact: true }),
    ).toBeVisible();
    await p.reload();
    await expect(
      p.getByRole("heading", { name: "Otra guardia", exact: true }),
    ).toBeVisible();
    startPlaytestEncounter(
      profile,
      {
        operationId: randomUUID(),
        expectedRevision: profile.revision,
        kind: "random",
        level: null,
      },
      playtestEncounterProvider,
      {
        id: randomUUID(),
        seed: "home-active-banner",
        now: "2026-11-29T16:00:00.000Z",
      },
    );
    await p.reload();
    await expect(
      p.getByRole("heading", {
        name: "Tenés un encuentro en curso",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      p.getByRole("link", { name: "Continuar combate", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("link", { name: "Cambiar personaje", exact: true }),
    ).toHaveCount(0);
    await expect(
      p.getByRole("link", { name: "Equipamiento", exact: true }),
    ).toHaveCount(0);
    await p
      .getByRole("button", { name: "Abandonar combate", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Confirmar abandono", exact: true })
      .click();
    await expect(
      p.getByRole("heading", {
        name: "Tenés un encuentro en curso",
        exact: true,
      }),
    ).toHaveCount(0);
    assert.equal(profile.activeEncounterId, null);
    assert.equal(profile.encounters.at(-1)!.outcome, "abandoned");
    await p.getByRole("link", { name: "Avanzado", exact: true }).click();
    await expect(
      p.getByRole("heading", { name: "Balance Lab", exact: true }),
    ).toBeVisible();
    for (const name of [
      "Automático",
      "Control total",
      "Coliseo",
      "Crear personaje",
      "Lotes",
      "Biblioteca",
    ])
      await expect(
        p
          .getByRole("group", { name: "Modo de simulación" })
          .getByRole("button", { name, exact: true }),
      ).toBeVisible();
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    const leave = p.getByRole("dialog", {
      name: "Salir del ensayo avanzado",
      exact: true,
    });
    if (await leave.isVisible())
      await leave
        .getByRole("button", { name: "Volver a Home", exact: true })
        .click();
    await expect(
      p.getByRole("heading", { name: "Otra guardia", exact: true }),
    ).toBeVisible();
    assert.deepEqual(profile.characters[0], before);
    checks.push({
      width,
      empty: true,
      active: true,
      retryWithoutFakeEmpty: true,
      persistentSelection: true,
      activeEncounterBlockAndAbandon: true,
      advancedModes: 6,
      axeViolations: scan.violations.length,
      overflow: false,
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    `${folder}/verification.json`,
    JSON.stringify(
      {
        checks,
        errors,
        scope:
          "UI aislada con fixtures/API interceptada. Propiedad y persistencia SQL se verifican en test:web. Portal público aún detrás de flag.",
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Home vacío/activo/error, ficha, selección, reload, Avanzado6modos y1440/390px verificados sin violaciones axe.",
  );
} finally {
  await browser.close();
}
