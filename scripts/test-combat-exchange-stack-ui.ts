import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog as levels,
} from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import { restoreTacticalEncounter } from "../packages/engine/src/tactical.ts";
const folder = "reports/combat-card-exchange-fixes";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  checks = [];
try {
  for (const width of [1440, 390]) {
    let profile = watchmanPlaytestFixture();
    for (let n = 0; n < 150; n++) {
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
        {
          ...provider,
          createSetup(c, kind, level, seed) {
            const setup = provider.createSetup(c, kind, level, seed);
            for (const p of setup.participants) p.zone = "0,0";
            return setup;
          },
        },
        {
          id: randomUUID(),
          seed: "exchange-stack-" + n,
          now: "2026-12-05T12:00:00.000Z",
        },
      );
      if (!profile.encounters[0]!.events.length) break;
    }
    const encounter = profile.encounters[0]!;
    const context = await browser.newContext({
      viewport: { width, height: 950 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let posts = 0;
    await context.route("**/api/playtest", (route) => {
      if (route.request().method() === "GET")
        return route.fulfill({
          json: {
            profile,
            characters: profile.characters.map(playtestCharacterView),
            catalog,
            levels,
            storage: "native-stack-fixture",
          },
        });
      const body = route.request().postDataJSON();
      assert.equal(body.action, "act");
      posts++;
      return route.fulfill({
        json: {
          result: actPlaytestEncounter(
            profile,
            body.request,
            "2026-12-05T12:01:00.000Z",
          ),
        },
      });
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") +
        "/playtest/combat/" +
        encounter.id,
    );
    await page.getByRole("button", { name: "Ataque", exact: true }).click();
    await page.getByRole("button", { name: /Encender Diskos/ }).click();
    await page.getByRole("button", { name: "Ataque", exact: true }).click();
    await page
      .getByRole("button", { name: /Atacar con Diskos encendido/ })
      .click();
    await page
      .locator(".enemy-panel")
      .getByRole("button", { name: "Elegir objetivo", exact: true })
      .first()
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Resolución del enfrentamiento",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el) =>
      el.setAttribute("data-test-instance", "same-exchange"),
    );
    for (let n = 0; n < 8; n++) {
      const state = restoreTacticalEncounter(encounter.state);
      if (!state.pending || state.pending.defender !== state.setup.player)
        break;
      await expect(
        dialog.getByRole("button", { name: /No reaccionar/ }),
      ).toBeVisible();
      await expect(dialog).toHaveAttribute(
        "data-test-instance",
        "same-exchange",
      );
      await expect(
        dialog.getByRole("button", { name: "Continuar", exact: true }),
      ).toHaveCount(0);
      const revision = encounter.revision;
      await dialog.getByRole("button", { name: /No reaccionar/ }).click();
      await expect.poll(() => encounter.revision).toBeGreaterThan(revision);
    }
    await expect(
      dialog.getByRole("button", { name: "Continuar", exact: true }),
    ).toBeVisible();
    await expect(dialog).toHaveAttribute("data-test-instance", "same-exchange");
    await expect(dialog).toContainText("Diskos encendido");
    assert.ok(
      await dialog
        .locator(".exchange-history-entry[data-completed='true']")
        .count(),
      "Prior exchanges remain stacked",
    );
    assert.ok(
      (await dialog
        .locator(".exchange-strip:not(.exchange-defense)")
        .count()) >= 2,
    );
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
    await page.screenshot({ path: `${folder}/exchange-stack-${width}.png` });
    await dialog
      .getByRole("button", { name: "Continuar", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    const count = posts;
    await page.reload();
    assert.equal(posts, count);
    assert.deepEqual(errors, []);
    checks.push({
      width,
      posts,
      events: encounter.events.length,
      oneDialog: true,
      stacked: true,
      finalContinueOnly: true,
      axe: 0,
    });
    await context.close();
  }
  writeFileSync(`${folder}/stack-checks.json`, JSON.stringify(checks, null, 2));
  console.log(
    "One persistent exchange, accumulated attacks/responses, automatic steps and final acceptance verified",
    checks,
  );
} finally {
  await browser.close();
}
