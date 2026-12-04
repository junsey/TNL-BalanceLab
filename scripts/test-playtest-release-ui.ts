import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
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
const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = "reports/playtest-v2/release-ui",
  now = "2026-11-30T19:00:00.000Z";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 390, 720]) {
    const zoom = width === 720 ? 2 : 1;
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!,
      equipment = structuredClone(c.equipment);
    c.equipment.mainHand = null;
    c.equipment.offHand = null;
    const context = await browser.newContext({
        viewport: { width, height: 900 / zoom },
        deviceScaleFactor: zoom,
        reducedMotion: "reduce",
      }),
      p = await context.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => errors.push(e.message));
    let starts = 0;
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
      try {
        if (body.action === "start") {
          starts++;
          return route.fulfill({
            json: {
              result: startPlaytestEncounter(profile, body.request, provider, {
                id: randomUUID(),
                seed: "release-ui",
                now,
              }),
            },
          });
        }
        assert.equal(body.action, "abandon");
        return route.fulfill({
          json: {
            result: abandonPlaytestEncounter(profile, body.request, now),
          },
        });
      } catch (e) {
        return route.fulfill({
          status: 400,
          json: { error: e instanceof Error ? e.message : "Error" },
        });
      }
    });
    await p.goto(origin + "/");
    await expect(
      p.getByRole("heading", { name: c.name, exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("group", { name: "Modo de simulación" }),
    ).toHaveCount(0);
    await p
      .getByRole("button", { name: "Combate aleatorio", exact: true })
      .click();
    await expect(p.locator(".pt-error[role=alert]")).toContainText(
      "Equipá un arma",
    );
    await p.screenshot({ path: `${folder}/equipment-required-${width}.png` });
    assert.equal(profile.activeEncounterId, null);
    c.equipment = equipment;
    c.revision++;
    profile.revision++;
    await p.reload();
    await p
      .getByRole("button", { name: "Combate aleatorio", exact: true })
      .evaluate((el) => {
        (el as HTMLButtonElement).click();
        (el as HTMLButtonElement).click();
      });
    await expect(p).toHaveURL(/\/playtest\/combat\//);
    await expect(p.locator(".hex")).toHaveCount(19);
    assert.equal(
      starts,
      2,
      "One rejected start plus exactly one successful double-click start",
    );
    await p
      .getByRole("button", { name: "Abandonar encuentro", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Confirmar abandono", exact: true })
      .click();
    await expect(
      p.getByRole("region", { name: "Resultado del encuentro" }),
    ).toContainText("Abandono");
    assert.deepEqual(c.completedLevels, []);
    assert.equal(profile.activeEncounterId, null);
    await p
      .getByRole("region", { name: "Resultado del encuentro" })
      .getByRole("link", { name: "Volver a Home", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "Combate aleatorio", exact: true }),
    ).toBeEnabled();
    await expect(
      p.getByRole("link", { name: /THE NIGHT LAND RPG/ }),
    ).toHaveAttribute("href", "/");
    await p.screenshot({ path: `${folder}/home-${width}.png` });
    // Genuine defeat with unchanged approved stats: deliberately pass/no defense.
    startPlaytestEncounter(
      profile,
      {
        operationId: randomUUID(),
        expectedRevision: profile.revision,
        kind: "random",
        level: null,
      },
      provider,
      { id: randomUUID(), seed: "release-loss", now },
    );
    const e = profile.encounters.at(-1)!;
    for (let i = 0; i < 1000 && !e.finalizedAt; i++) {
      const st = restoreTacticalEncounter(e.state),
        legal = getLegalActions(st, c.id);
      const action =
        legal.find((a) => a.kind === "end") ??
        legal.find((a) => a.kind === "defend" && a.defense === "none") ??
        legal.find((a) => a.kind === "opportunity" && !a.accept) ??
        legal[0];
      assert.ok(action);
      actPlaytestEncounter(
        profile,
        {
          operationId: randomUUID(),
          encounterId: e.id,
          expectedRevision: e.revision,
          action,
        },
        now,
      );
    }
    assert.ok(
      ["incapacitated", "dead"].includes(e.outcome ?? ""),
      e.outcome ?? "Missing outcome",
    );
    await p.goto(origin + "/playtest/combat/" + e.id);
    await expect(
      p.getByRole("region", { name: "Resultado del encuentro" }),
    ).toContainText("Derrota");
    await p.screenshot({ path: `${folder}/defeat-${width}.png` });
    assert.deepEqual(c.completedLevels, []);
    const scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    checks.push({
      width,
      zoomEquivalent: zoom,
      rootHome: true,
      startPosts: starts,
      doubleClickUnique: true,
      errorRetained: true,
      abandon: "abandoned",
      defeat: e.outcome,
      unlockedLevels: c.completedLevels,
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
    "Release UI: root Home, invalid/successful start, double click, abandonment, restoration and real defeat verified",
  );
} finally {
  await browser.close();
}
