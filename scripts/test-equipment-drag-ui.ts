import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  playtestLevelCatalog as levels,
  playtestEncounterProvider as provider,
} from "../packages/fixtures/src/playtest-encounters.ts";
import { equipPlaytestCharacter } from "../packages/engine/src/playtest-equipment.ts";
import { tradePlaytest } from "../packages/engine/src/playtest-commerce.ts";
import { startPlaytestEncounter } from "../packages/engine/src/playtest-encounters.ts";
const folder = "reports/playtest-fixes/equipment-drag",
  now = "2026-12-03T14:00:00.000Z";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const width of [1440, 390]) {
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!;
    c.goldTokens = 1000;
    c.equipment = { mainHand: null, offHand: null, armor: null };
    for (const id of ["daga", "media", "shield-light", "stamina-injection"])
      tradePlaytest(
        profile,
        "purchase",
        {
          operationId: randomUUID(),
          characterId: c.id,
          expectedRevision: c.revision,
          catalogId: id,
          catalogVersion: catalog[0]!.version,
          quantity: 1,
        },
        catalog,
        { now, newId: randomUUID },
      );
    const item = (id: string) => c.inventory.find((i) => i.catalogId === id)!,
      diskos = item("diskos-off"),
      dagger = item("daga"),
      armor = item("media"),
      shield = item("shield-light");
    const context = await browser.newContext({
        viewport: { width, height: 1000 },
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
      assert.equal(body.action, "equip");
      posts++;
      try {
        return route.fulfill({
          json: {
            result: equipPlaytestCharacter(profile, body.request, catalog, now),
          },
        });
      } catch (e) {
        return route.fulfill({
          status: 400,
          json: { error: e instanceof Error ? e.message : "Error" },
        });
      }
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") +
        "/playtest/equipment",
    );
    const row = (id: string) => page.locator(`[data-inventory-item="${id}"]`),
      slot = (id: string) => page.locator(`[data-equipment-slot="${id}"]`);
    await expect(row(dagger.id)).toHaveAttribute("draggable", "true");
    await expect(row(item("stamina-injection").id)).toHaveAttribute(
      "draggable",
      "false",
    );
    async function equipItem(
      id: string,
      target: "mainHand" | "armor" | "shield",
    ) {
      if (width >= 900) {
        await row(id).dragTo(slot(target));
        return;
      }
      await row(id).click();
      const label =
        target === "armor"
          ? "Equipar armadura"
          : target === "shield"
            ? "Equipar en mano secundaria"
            : c.equipment.mainHand
              ? "Cambiar mano principal"
              : "Equipar en mano principal";
      await page.getByRole("button", { name: label, exact: true }).click();
    }
    if (width >= 900) {
      await row(dagger.id).dragTo(slot("armor"));
      assert.equal(posts, 0);
      assert.equal(c.equipment.armor, null);
    }
    await equipItem(dagger.id, "mainHand");
    await expect(slot("mainHand").getByRole("article")).toContainText("Daga");
    assert.equal(c.equipment.mainHand, dagger.id);
    await expect(slot("mainHand").locator("svg")).toHaveCount(1);
    await equipItem(armor.id, "armor");
    await expect(slot("armor").getByRole("article")).toContainText("Media");
    assert.equal(c.equipment.armor, armor.id);
    await equipItem(shield.id, "shield");
    await expect(slot("offHand").getByRole("article")).toContainText(
      "Escudo ligero",
    );
    assert.equal(c.equipment.offHand, shield.id);
    const before = posts;
    if (width >= 900) await row(diskos.id).dragTo(slot("mainHand"));
    assert.equal(posts, before);
    assert.equal(c.equipment.mainHand, dagger.id);
    await page
      .getByRole("button", { name: "Desequipar Escudo", exact: true })
      .click();
    await expect(slot("offHand")).toContainText("Sin equipar");
    await equipItem(diskos.id, "mainHand");
    await expect(slot("offHand")).toContainText("misma instancia, dos manos");
    assert.equal(c.equipment.mainHand, diskos.id);
    assert.equal(c.equipment.offHand, diskos.id);
    await page.screenshot({
      path: `${folder}/diskos-${width}.png`,
      fullPage: false,
    });
    await page
      .getByRole("button", { name: "Desequipar Mano secundaria", exact: true })
      .click();
    await expect(slot("mainHand")).toContainText("Sin equipar");
    assert.equal(c.equipment.mainHand, null);
    assert.equal(c.equipment.offHand, null);
    assert.ok(c.inventory.some((i) => i.id === diskos.id));
    await row(dagger.id).click();
    const actions = page.locator(".pt-selected .pt-equipment-actions"),
      detail = page.locator(".pt-selected .pt-detail");
    assert.ok(
      (await actions.boundingBox())!.y < (await detail.boundingBox())!.y,
    );
    await page
      .getByRole("button", { name: "Equipar en mano principal", exact: true })
      .click();
    await expect(slot("mainHand")).toContainText("Daga");
    const axe = await new AxeBuilder({ page })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(axe.violations, []);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    startPlaytestEncounter(
      profile,
      {
        operationId: randomUUID(),
        expectedRevision: profile.revision,
        kind: "random",
        level: null,
      },
      provider,
      { id: randomUUID(), seed: "equipment-locked", now },
    );
    assert.ok(profile.activeEncounterId);
    await page.reload();
    await expect(row(diskos.id)).toHaveAttribute("draggable", "false");
    await expect(
      page.getByRole("button", {
        name: "Desequipar Mano principal",
        exact: true,
      }),
    ).toBeDisabled();
    checks.push({
      width,
      posts,
      axe: 0,
      dragAndButtons: true,
      twoHandedDiskos: true,
      activeEncounterLocked: true,
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/verification.json",
    JSON.stringify({ checks, errors }, null, 2) + "\n",
  );
  console.log(
    "Equipo: drag/drop compatible, cards/iconos/X, Diskos dos manos, botones arriba, móvil y bloqueo en combate correctos.",
  );
} finally {
  await browser.close();
}
