import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { profileCombatFixture } from "../packages/fixtures/src/profile-combat-fixture.ts";
import { profiledWeapons } from "../packages/fixtures/src/weapon-attack-profiles.ts";
import { playtestShields } from "../packages/fixtures/src/playtest-equipment.ts";
import {
  startTacticalEncounter,
  getLegalActions,
  resolveAction,
} from "../packages/engine/src/tactical.ts";
import { simulationVersions } from "../packages/engine/src/versions.ts";
type Kind = "guard" | "aim" | "opportunity" | "reach" | "paired" | "prepare";
const folder = "reports/combat-vigor-v1/ui";
mkdirSync(folder, { recursive: true });
function fixture(kind: Kind) {
  for (let seed = 0; seed < 300; seed++) {
    const setup = profileCombatFixture(`scenes:${kind}:${seed}`, {
      series: "vigor",
      weapon: kind === "opportunity" || kind === "reach" ? "lanza" : "daga",
      twoDaggers: kind === "paired",
      rangedFixture: kind === "aim",
    });
    const hero = setup.participants.find((p) => p.fighter.id === setup.player)!,
      enemy = setup.participants.find((p) => p.fighter.id !== setup.player)!;
    if (kind === "guard") {
      const extra = structuredClone(enemy);
      extra.fighter.id = "second-rival";
      setup.participants.push(extra);
      hero.fighter.vigor = 4;
    }
    if (kind === "aim") {
      enemy.fighter.shield = { model: playtestShields[0]!, remaining: 8 };
      enemy.fighter.hands = { right: "weapon", left: "shield" };
    }
    if (kind === "opportunity" || kind === "reach") {
      setup.rules.opportunityTriggerVersion = "zone-entry-opportunity-v1";
      if (kind === "opportunity") enemy.zone = "1,0";
      enemy.fighter.weapon = {
        model: profiledWeapons.find((w) => w.id === "daga")!,
        remaining: null,
      };
      enemy.fighter.hands = { right: "weapon", left: null };
    }
    if (kind === "prepare") hero.fighter.vigor = 0;
    const initial = startTacticalEncounter(setup).state;
    let state = initial;
    const events: ReturnType<typeof resolveAction>["event"][] = [];
    const act = (action: unknown) => {
      const r = resolveAction(state, action);
      state = r.state;
      events.push(r.event);
    };
    const legal = (id: string) => getLegalActions(state, id);
    const end = (id: string) => legal(id).find((a) => a.kind === "end");
    if (kind === "paired" || kind === "prepare") {
      if (!legal(setup.player).some((a) => a.kind === "attack")) continue;
    } else if (kind === "guard") {
      const guard = legal(setup.player).find((a) => a.kind === "guard");
      if (!guard) continue;
      act(guard);
      act(end(setup.player));
      for (let step = 0; step < 30 && !state.outcome; step++) {
        if (
          events
            .flatMap((e) => e.details)
            .filter((d) => d.kind === "DEFENSE" && d.guard).length >= 2
        )
          break;
        if (state.pending) {
          const dodge = legal(state.pending.defender).find(
            (a) => a.kind === "defend" && a.defense === "dodge",
          );
          if (!dodge) break;
          act(dodge);
        } else {
          const actions = state.actors
            .filter((a) => a.fighter.id !== setup.player)
            .flatMap((a) => legal(a.fighter.id));
          const action =
            actions.find(
              (a) => a.kind === "attack" && a.profile === "contained",
            ) ?? actions.find((a) => a.kind === "end");
          if (!action) break;
          act(action);
        }
      }
      if (
        events
          .flatMap((e) => e.details)
          .filter((d) => d.kind === "DEFENSE" && d.guard).length < 2
      )
        continue;
    } else if (kind === "aim") {
      const aim = legal(setup.player).find((a) => a.kind === "aim");
      if (!aim) continue;
      act(aim);
      for (let step = 0; step < 10; step++) {
        const actor = state.actors.find((a) => a.fighter.id === setup.player)!;
        if (actor.preparation!.aimTurn === actor.preparation!.turn) break;
        const action = state.actors
          .flatMap((a) => legal(a.fighter.id))
          .find((a) => a.kind === "end");
        if (!action) break;
        act(action);
      }
      const attack = legal(setup.player).find((a) => a.kind === "throwWeapon");
      if (!attack) continue;
      act(attack);
      if (!state.pending) continue;
      const block = legal(state.pending.defender).find(
        (a) => a.kind === "defend" && a.defense === "block",
      );
      if (!block) continue;
      act(block);
    } else {
      if (end(setup.player)) act(end(setup.player));
      const attack = legal(enemy.fighter.id).find((a) =>
        kind === "opportunity"
          ? a.kind === "move" && a.zone === "0,0"
          : a.kind === "attack" && a.profile === "contained",
      );
      if (!attack) continue;
      act(attack);
      if (
        !legal(setup.player).some((a) => a.kind === "opportunity" && a.accept)
      )
        continue;
    }
    return { initial, state, events, versions: simulationVersions(setup) };
  }
  throw Error("Missing scene " + kind);
}
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  checks = [];
try {
  for (const width of [1440, 1280, 900, 390])
    for (const kind of [
      "guard",
      "aim",
      "opportunity",
      "reach",
      "paired",
      "prepare",
    ] as const) {
      const session = fixture(kind),
        context = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: "reduce",
        }),
        page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(20000);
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
      await page
        .getByRole("button", { name: "Control total", exact: true })
        .click();
      await page.getByRole("button", { name: "Cargar", exact: true }).click();
      if (session.state.sequence === 0) {
        const initiative = page.getByRole("dialog", {
          name: "Iniciativa del encuentro",
          exact: true,
        });
        await expect(initiative).toBeVisible();
        const skip = initiative.getByRole("button", {
          name: "Saltar animación",
          exact: true,
        });
        if (await skip.count()) await skip.click();
        await initiative
          .getByRole("button", { name: "Comenzar combate", exact: true })
          .click();
      }
      if (kind === "guard" || kind === "aim") {
        const exchange = page.getByRole("dialog", {
          name: "Resolución del enfrentamiento",
          exact: true,
        });
        await expect(exchange).toBeVisible();
        await expect(exchange).toContainText(
          kind === "guard" ? "d20 Guardia" : "d20 Apuntar",
        );
        await expect(
          exchange.getByRole("button", { name: "Continuar", exact: true }),
        ).toBeVisible({ timeout: 15000 });
      } else if (kind === "opportunity" || kind === "reach") {
        await expect(
          page.getByRole("button", { name: "Reaccionar", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("heading", { name: "Reaccionar", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("button", {
            name:
              kind === "reach"
                ? /Atacar primero.*Contenido/
                : /Atacar de oportunidad.*Contenido/,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", {
            name:
              kind === "reach"
                ? /Atacar primero.*Preciso/
                : /Atacar de oportunidad.*Preciso/,
          }),
        ).toBeVisible();
        if (kind === "reach")
          await expect(page.locator(".reaction-context")).toContainText(
            "Largo > Corto",
          );
      } else if (kind === "paired") {
        await page.getByRole("button", { name: "Ataque", exact: true }).click();
        await expect(
          page.getByRole("region", { name: /^Ataques con Daga/ }).first(),
        ).toContainText("Dos golpes independientes");
        await expect(
          page
            .getByRole("button", { name: /Atacar con dos dagas.*1 Vigor/ })
            .first(),
        ).toBeEnabled();
      } else {
        await page
          .getByRole("button", { name: "Preparar acción", exact: true })
          .click();
        await page.getByRole("button", { name: /Mayor Ataque/ }).click();
        const profiles = page.getByRole("region", { name: "Perfil de ataque" });
        await expect(
          profiles.getByRole("button", { name: /Preciso/ }),
        ).toBeEnabled();
        await profiles.getByRole("button", { name: /Preciso/ }).click();
        await page.getByLabel("Cuando un enemigo me ataca").check();
      }
      await page.screenshot({ path: `${folder}/${kind}-${width}.png` });
      const scan = await new AxeBuilder({ page }).include("main").analyze();
      assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      assert.deepEqual(errors, []);
      checks.push({ width, kind, events: session.events.length, axe: 0 });
      await context.close();
    }
  writeFileSync(`${folder}/scene-checks.json`, JSON.stringify(checks, null, 2));
  console.log("Combat scenes verified", checks);
} finally {
  await browser.close();
}
