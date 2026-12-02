import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { currentCombatFixture } from "../packages/fixtures/src/current-combat.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  simulationVersions,
  deriveHumanReserves,
  resolveAction,
  stateHash,
} from "../packages/engine/src/index.ts";

const folder = "reports/current-core-ui";
mkdirSync(folder, { recursive: true });
let session;
for (let index = 0; index < 100; index++) {
  const setup = currentCombatFixture("current-ui-" + index);
  for (const { fighter } of setup.participants) {
    for (const key of ["strength", "dexterity", "perception", "will"] as const)
      fighter.sheet!.attributes[key] = 30;
    fighter.sheet!.mastery.swords = 100;
    fighter.sheet!.training.dodge = 100;
    const reserves = deriveHumanReserves(fighter.sheet!.attributes);
    Object.assign(fighter, reserves, {
      health: reserves.healthMax,
      mentalHealth: reserves.mentalHealthMax,
      vigor: reserves.vigorMax,
    });
  }
  const initial = startTacticalEncounter(setup).state;
  const action = getLegalActions(initial, setup.player).find(
    (a) => a.kind === "attack",
  );
  if (!action) continue;
  const attacked = resolveAction(initial, action);
  const events = [attacked.event];
  let state = attacked.state;
  if (state.pending) {
    const defense = getLegalActions(state, state.pending.defender).find(
      (a) => a.kind === "defend" && a.defense === "none",
    );
    assert.ok(defense);
    const defended = resolveAction(state, defense);
    state = defended.state;
    events.push(defended.event);
  }
  session = { initial, state, events, versions: simulationVersions(setup) };
  break;
}
assert.ok(session);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors: string[] = [],
  results = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(
      (text) => localStorage.setItem("tnl-tactical-session-v1", text),
      JSON.stringify(session),
    );
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") + "/advanced",
    );
    await page
      .getByRole("button", { name: "Comenzar combate", exact: true })
      .click();
    await page.getByRole("button", { name: "Cargar", exact: true }).click();
    await page.locator(".combat-layout").waitFor();
    await expect(page.locator(".party-slot").first()).toContainText(
      /Ataque\s*162%/,
    );
    const exchange = page.getByRole("dialog", {
      name: "Resolución del enfrentamiento",
      exact: true,
    });
    await expect(exchange).toBeVisible();
    await exchange
      .getByRole("button", { name: "Continuar", exact: true })
      .waitFor();
    await expect(exchange).toContainText("Habilidad 162%");
    assert.equal(await page.locator(".enemy-panel .combat-card").count(), 1);
    const measure = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    assert.ok(measure.document <= measure.viewport + 1);
    await page.screenshot({ path: `${folder}/current-${width}.png` });
    results.push({ width, ...measure });
    await page.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    `${folder}/verification.json`,
    JSON.stringify(
      {
        initialHash: stateHash(session.initial),
        finalHash: stateHash(session.state),
        versions: session.versions,
        results,
        errors,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "UI vigente: Capacidad162, log/replay cargados y responsive1440/390 sin errores.",
  );
} finally {
  await browser.close();
}
