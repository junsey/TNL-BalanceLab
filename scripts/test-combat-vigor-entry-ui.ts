import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { restoreTacticalEncounter } from "../packages/engine/src/tactical.ts";
import { tacticalDemo } from "../packages/fixtures/src/tactical-demo.ts";
import { coreResistance } from "../packages/engine/src/skills.ts";
import {
  profileFromEntry,
  currentPlayerPresetId,
  playerProfileKey,
} from "../apps/web/lib/player-profile.ts";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const folder = "reports/combat-vigor-v1/entries";
mkdirSync(folder, { recursive: true });
const checks = [];
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 960 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    if (width === 390) {
      const fighter = tacticalDemo("returning-user").participants[0]!.fighter;
      const profile = profileFromEntry("preset:vigia", {
        fighter,
        resistance: coreResistance(fighter, fighter),
        rolls: [],
      });
      await page.addInitScript(
        ({ key, text }) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, text);
        },
        {
          key: playerProfileKey,
          text: JSON.stringify({
            version: 1,
            active: profile.id,
            profiles: [profile],
          }),
        },
      );
    }
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") + "/advanced",
    );
    await page
      .getByRole("button", { name: "Comenzar combate", exact: true })
      .click();
    const initiative = page.getByRole("dialog", {
      name: "Iniciativa del encuentro",
      exact: true,
    });
    if (await initiative.count()) {
      const skip = initiative.getByRole("button", {
        name: "Saltar animación",
        exact: true,
      });
      if (await skip.count()) await skip.click();
      await initiative
        .getByRole("button", { name: "Comenzar combate", exact: true })
        .click();
    }
    if (width === 390) {
      await page.getByRole("button", { name: /Mi personaje ·/ }).click();
      const profile = page.getByRole("dialog", {
        name: "Mi personaje",
        exact: true,
      });
      await profile
        .getByRole("combobox", { name: "Ver personaje", exact: true })
        .selectOption(currentPlayerPresetId);
      await profile
        .getByRole("button", {
          name: "Usar como personaje activo",
          exact: true,
        })
        .click();
      if (await profile.count()) await page.keyboard.press("Escape");
      const stored = await page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)!),
        playerProfileKey,
      );
      assert.equal(
        stored.profiles.find((p: { id: string }) => p.id === "preset:vigia")
          .entry.fighter.schemaVersion,
        2,
      );
    }
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    const session = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("tnl-tactical-session-v1")!),
    );
    assert.equal(
      restoreTacticalEncounter(session.initial).engineVersion,
      "0.17.0-active-recovery",
    );
    await page.getByRole("button", { name: "Coliseo", exact: true }).click();
    await page
      .getByRole("button", { name: "Preparar primera oleada", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Comenzar oleada 1", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Comenzar oleada 1", exact: true })
      .click();
    if (await initiative.count()) {
      const skip = initiative.getByRole("button", {
        name: "Saltar animación",
        exact: true,
      });
      if (await skip.count()) await skip.click();
      await initiative
        .getByRole("button", { name: "Comenzar combate", exact: true })
        .click();
    }
    const tools = page.locator(".coliseum-file-tools");
    if (!(await tools.getAttribute("open")))
      await tools.locator("summary").click();
    await page
      .getByRole("button", { name: "Guardar carrera", exact: true })
      .click();
    const run = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("tnl-coliseum-v1")!),
    );
    assert.equal(run.settings.calculationVersion, "core03-sheet-v2");
    assert.equal(
      restoreTacticalEncounter(run.active.initial).engineVersion,
      "0.17.0-active-recovery",
    );
    await page
      .getByRole("button", { name: "Cargar carrera", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Reanudar IA", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".coliseum > [role='alert']")).toHaveCount(0);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: `${folder}/advanced-coliseum-${width}.png` });
    checks.push({
      width,
      advanced: session.initial.engineVersion,
      coliseum: run.active.initial.engineVersion,
      restored: true,
      errors,
    });
    await context.close();
  }
  writeFileSync(`${folder}/checks.json`, JSON.stringify(checks, null, 2));
  console.log(
    "New Advanced and Coliseum entries/save/load use explicit Vigor rules",
    checks,
  );
} finally {
  await browser.close();
}
