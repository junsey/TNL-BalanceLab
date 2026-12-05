import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { profileCombatFixture } from "../packages/fixtures/src/profile-combat-fixture.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  resolveAction,
  type TacticalState,
} from "../packages/engine/src/tactical.ts";
import { simulationVersions } from "../packages/engine/src/versions.ts";
const origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000",
  folder = "reports/combat-vigor-v1/ui";
mkdirSync(folder, { recursive: true });
function fixture(kind: "profiles" | "feint") {
  for (let i = 0; i < 300; i++) {
    const setup = profileCombatFixture("recovery-ui" + i, {
      series: "vigor",
      weapon: kind === "profiles" ? "diskos-off" : "daga",
    });
    if (kind === "profiles")
      setup.participants.find(
        (a) => a.fighter.id === setup.player,
      )!.fighter.vigor = 0;
    const initial = startTacticalEncounter(setup).state;
    const enemy = initial.actors.find((a) => a.fighter.id !== setup.player)!;
    const action =
      kind === "profiles"
        ? getLegalActions(initial, setup.player).find(
            (a) => a.kind === "weaponControl" && a.operation === "extend",
          )
        : getLegalActions(initial, enemy.fighter.id).find(
            (a) => a.kind === "feint",
          );
    if (!action) continue;
    const result = resolveAction(initial, action);
    if (kind === "feint" && !result.state.feint) continue;
    return {
      initial,
      state: result.state,
      events: [result.event],
      versions: simulationVersions(setup),
    };
  }
  throw Error("No recovery UI fixture");
}
const browser = await chromium.launch({ channel: "chrome", headless: true });
const checks = [];
try {
  for (const width of process.env.TNL_UI_WIDTHS?.split(",").map(Number) ?? [
    1440, 1280, 900, 390,
  ])
    for (const kind of ["profiles", "feint"] as const) {
      const session = fixture(kind);
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(
        (text) => localStorage.setItem("tnl-tactical-session-v1", text),
        JSON.stringify(session),
      );
      await page.goto(origin + "/advanced");
      await page
        .getByRole("button", { name: "Comenzar combate", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Control total", exact: true })
        .click();
      await page.getByRole("button", { name: "Cargar", exact: true }).click();
      await expect(page.locator(".combat-layout")).toBeVisible();
      if (kind === "profiles") {
        await page.getByRole("button", { name: "Ataque", exact: true }).click();
        const options = page.getByRole("region", {
          name: /^Ataques con Diskos apagado/,
        });
        await expect(
          options.getByRole("button", { name: /Atacar con Diskos apagado/ }),
        ).toBeDisabled();
        await options.getByRole("button", { name: /Ataque contenido/ }).click();
        await page
          .locator(".enemy-panel")
          .getByRole("button", { name: "Elegir objetivo", exact: true })
          .click();
        const confirmation = page.getByRole("dialog", {
          name: "Confirmar ataque",
          exact: true,
        });
        await expect(confirmation).toHaveCount(0);
        await page.screenshot({ path: `${folder}/advanced-zero-${width}.png` });
        const exchange = page.getByRole("dialog", {
          name: "Resolución del enfrentamiento",
          exact: true,
        });
        await expect(exchange).toBeVisible();
        if (
          await exchange.getByRole("button", { name: /No reaccionar/ }).count()
        )
          await exchange.getByRole("button", { name: /No reaccionar/ }).click();
        await exchange
          .getByRole("button", { name: "Continuar", exact: true })
          .waitFor();
        await exchange
          .getByRole("button", { name: "Continuar", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Guardar", exact: true })
          .click();
        const saved = (await page.evaluate(() =>
          JSON.parse(localStorage.getItem("tnl-tactical-session-v1")!),
        )) as {
          state: TacticalState;
          events: { action: { profile?: string } }[];
        };
        assert.ok(saved.events.some((e) => e.action.profile === "contained"));
        assert.equal(
          saved.state.actors.find(
            (a) => a.fighter.id === saved.state.setup.player,
          )!.fighter.vigor,
          0,
        );
      } else {
        const dialog = page.getByRole("dialog", {
          name: "Has caído en un amago",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: /No defender|No reaccionar/ }),
        ).toHaveCount(0);
        await expect(dialog).not.toContainText(/daño esperado/i);
        const before = session.state.actors.find(
          (a) => a.fighter.id === session.state.setup.player,
        )!;
        await page.screenshot({
          path: `${folder}/feint-reaction-${width}.png`,
        });
        await dialog.getByRole("button", { name: /Esquivar/ }).click();
        await expect(dialog).toHaveCount(0);
        await page
          .getByRole("button", { name: "Guardar", exact: true })
          .click();
        const saved = (await page.evaluate(() =>
          JSON.parse(localStorage.getItem("tnl-tactical-session-v1")!),
        )) as { state: TacticalState };
        assert.equal(saved.state.feint, null);
        assert.equal(
          saved.state.actors.find(
            (a) => a.fighter.id === session.state.setup.player,
          )!.fighter.health,
          before.fighter.health,
        );
      }
      const axe = await new AxeBuilder({ page }).include("main").analyze();
      assert.deepEqual(axe.violations, [], JSON.stringify(axe.violations));
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      if (overflow)
        console.log({
          width,
          kind,
          elements: await page.evaluate(() =>
            Array.from(document.querySelectorAll("main *"))
              .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
              .slice(0, 12)
              .map((e) => ({
                tag: e.tagName,
                cls: e.className,
                right: e.getBoundingClientRect().right,
              })),
          ),
        });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      assert.deepEqual(errors, []);
      checks.push({ width, kind, axe: 0 });
      await context.close();
    }
  writeFileSync(
    `${folder}/recovery-checks.json`,
    JSON.stringify(checks, null, 2),
  );
  console.log("Advanced profiles and forced feint UI verified", checks);
} finally {
  await browser.close();
}
