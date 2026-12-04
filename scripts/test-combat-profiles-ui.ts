import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { profileCombatFixture } from "../packages/fixtures/src/profile-combat-fixture.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog as levels,
} from "../packages/fixtures/src/playtest-encounters.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import {
  getLegalActions,
  restoreTacticalEncounter,
} from "../packages/engine/src/tactical.ts";
const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = "reports/combat-vigor-v1/ui";
mkdirSync(folder, { recursive: true });
const now = "2026-12-03T18:00:00.000Z";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const checks = [];
try {
  for (const width of [1440, 1280, 900, 390]) {
    for (const config of [
      { weapon: "daga", vigor: 0 },
      { weapon: "diskos-off", vigor: 6 },
    ]) {
      let profile = watchmanPlaytestFixture();
      for (let i = 0; i < 100; i++) {
        profile = watchmanPlaytestFixture();
        const c = profile.characters[0]!;
        const setup = profileCombatFixture("profile-ui" + i, {
          series: "vigor",
          weapon: config.weapon,
        });
        const id = setup.player;
        setup.player = c.id;
        setup.playerTeam = [c.id];
        for (const participant of setup.participants) {
          if (participant.fighter.id === id) participant.fighter.id = c.id;
          participant.fighter.vigor = Math.min(
            config.vigor,
            participant.fighter.vigorMax,
          );
        }
        startPlaytestEncounter(
          profile,
          {
            operationId: randomUUID(),
            expectedRevision: profile.revision,
            kind: "random",
            level: null,
          },
          { ...provider, createSetup: () => setup },
          { id: randomUUID(), seed: setup.seed, now },
        );
        if (profile.encounters[0]!.events.length === 0) break;
      }
      const encounter = profile.encounters[0]!,
        context = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
        });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const errors: string[] = [];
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
        assert.equal(body.action, "act");
        posts++;
        return route.fulfill({
          json: { result: actPlaytestEncounter(profile, body.request, now) },
        });
      });
      await page.goto(origin + "/playtest/combat/" + encounter.id);
      await page.getByRole("button", { name: "Ataque", exact: true }).click();
      if (config.weapon === "diskos-off") {
        await page.getByRole("button", { name: /Encender Diskos/ }).click();
        await expect(
          page.getByRole("button", { name: "Ataque", exact: true }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Ataque", exact: true }).click();
      }
      await page
        .getByRole("button", { name: /Atacar con/ })
        .first()
        .click();
      const profiles = page.getByRole("region", { name: "Perfil de ataque" });
      await expect(profiles).toBeVisible();
      const selected =
        config.weapon === "daga" ? "Contenido" : "Especial encendido";
      if (config.weapon === "daga") {
        await expect(
          profiles.getByRole("button", { name: /Preciso/ }),
        ).toBeDisabled();
        await expect(profiles).toContainText("Vigor insuficiente");
        await expect(profiles).toContainText(
          "Sin efectos ni lesiones críticas",
        );
      }
      const count = posts;
      const choice = profiles.getByRole("button", {
        name: new RegExp(selected),
      });
      if (width === 1440) {
        await choice.focus();
        await choice.press("Enter");
      } else await choice.click();
      assert.equal(posts, count, "Selecting profile cannot spend resources");
      await page
        .locator(".enemy-panel")
        .getByRole("button", { name: "Elegir objetivo", exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Confirmar ataque",
        exact: true,
      });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(selected);
      assert.equal(posts, count, "Selecting target waits for confirmation");
      await page.screenshot({
        path: `${folder}/${config.weapon}-confirm-${width}.png`,
      });
      await dialog
        .getByRole("button", { name: "Confirmar ataque", exact: true })
        .click();
      await expect.poll(() => posts).toBe(count + 1);
      const beforeReload = posts;
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Combate aleatorio", exact: true }),
      ).toBeVisible();
      assert.equal(posts, beforeReload, "Reload cannot repeat attack");
      const live = restoreTacticalEncounter(encounter.state);
      assert.ok(
        encounter.events.some((e) => {
          const d = e as { action?: { profile?: string } };
          return (
            d.action?.profile ===
            (config.weapon === "daga" ? "contained" : "special")
          );
        }),
      );
      const player = live.actors.find(
        (a) => a.fighter.id === live.setup.player,
      )!;
      if (config.weapon === "diskos-off")
        assert.equal(player.fighter.energy?.remaining, 9);
      const axe = await new AxeBuilder({ page })
        .include(".playtest-shell")
        .analyze();
      assert.deepEqual(axe.violations, [], JSON.stringify(axe.violations));
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      assert.deepEqual(errors, []);
      checks.push({
        width,
        weapon: config.weapon,
        posts,
        events: encounter.events.length,
        axe: 0,
        legalActions: getLegalActions(live, live.setup.player).length,
      });
      await context.close();
    }
  }
  writeFileSync(`${folder}/checks.json`, JSON.stringify(checks, null, 2));
  console.log(
    "Profile UI:0Vigor, exact confirmation, Diskos mode/Energy, reload and accessibility OK",
    checks,
  );
} finally {
  await browser.close();
}
