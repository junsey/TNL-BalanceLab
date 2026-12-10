import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import {
  restoreTacticalEncounter,
  getLegalActions,
} from "../packages/engine/src/tactical.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog as levels,
} from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";

const now = "2026-12-03T14:00:00.000Z";
const folder = "reports/playtest-fixes/combat-corrections";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1440, 390]) {
    let profile = watchmanPlaytestFixture();
    // An enemy entry can pause the encounter for a reaction. This scene needs
    // a normal player turn with its Minor still available for the mode control.
    for (let seed = 0; seed < 100; seed++) {
      profile = watchmanPlaytestFixture();
      startPlaytestEncounter(
        profile,
        {
          operationId: randomUUID(),
          expectedRevision: profile.revision,
          kind: "random",
          level: null,
        },
        provider,
        { id: randomUUID(), seed: "controls-ui-" + seed, now },
      );
      const state = restoreTacticalEncounter(profile.encounters[0]!.state);
      if (
        getLegalActions(state, state.setup.player).some(
          (a) => a.kind === "weaponControl" && a.operation === "powerOn",
        )
      )
        break;
    }
    const encounter = profile.encounters[0]!;
    const initial = restoreTacticalEncounter(encounter.state);
    assert.ok(
      getLegalActions(initial, initial.setup.player).some(
        (a) => a.kind === "weaponControl" && a.operation === "powerOn",
      ),
    );
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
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
      return route.fulfill({
        json: { result: actPlaytestEncounter(profile, body.request, now) },
      });
    });
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") +
        "/playtest/combat/" +
        encounter.id,
    );
    await page.getByRole("button", { name: "Ataque", exact: true }).click();
    const powerOn = page.getByRole("button", { name: /Encender Diskos/ });
    await expect(powerOn).toBeEnabled();
    const before = restoreTacticalEncounter(encounter.state).actors.find(
      (a) => a.fighter.id === profile.activeCharacterId,
    )!;
    await powerOn.click();
    await expect(
      page.getByRole("button", { name: "Ataque", exact: true }),
    ).toBeVisible();
    const after = restoreTacticalEncounter(encounter.state).actors.find(
      (a) => a.fighter.id === profile.activeCharacterId,
    )!;
    assert.equal(after.fighter.energy?.mode, "powered");
    assert.equal(
      after.fighter.energy?.remaining,
      before.fighter.energy?.remaining,
    );
    assert.equal(after.fighter.vigor, before.fighter.vigor);
    assert.equal(after.major, true);
    assert.equal(after.minor, false);
    await page.getByRole("button", { name: "Ataque", exact: true }).click();
    await expect(
      page.getByRole("button", { name: /Atacar con Diskos encendido/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Atacar con Diskos apagado/ }),
    ).toBeDisabled();
    const legal = getLegalActions(
      restoreTacticalEncounter(encounter.state),
      profile.activeCharacterId!,
    );
    assert.ok(
      !legal.some((a) => a.kind === "weaponControl"),
      "Used Minor cannot be spent twice",
    );
    await page.screenshot({ path: `${folder}/diskos-powered-${width}.png` });
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log(
    "Diskos controls: direct power-on, Minor only, no Energy spent, powered attack label OK",
  );
} finally {
  await browser.close();
}
