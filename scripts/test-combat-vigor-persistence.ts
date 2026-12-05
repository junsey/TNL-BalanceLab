import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import type postgres from "postgres";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { profileCombatFixture } from "../packages/fixtures/src/profile-combat-fixture.ts";
import { playtestEncounterProvider as provider } from "../packages/fixtures/src/playtest-encounters.ts";
import {
  startPlaytestEncounter,
  actPlaytestEncounter,
} from "../packages/engine/src/playtest-encounters.ts";
import {
  getLegalActions,
  restoreTacticalEncounter,
  startTacticalEncounter,
  resolveAction,
} from "../packages/engine/src/tactical.ts";
import { playtestShields } from "../packages/fixtures/src/playtest-equipment.ts";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import { stateHash } from "../packages/engine/src/state.ts";
import { decodePlaytestCombat } from "../apps/web/lib/playtest-combat-view.ts";

/** Real HTTP, signed session, isolated SQL and native engine-generated fixtures; no route mocks. */
export async function testCombatVigorPersistence(ctx: {
  origin: string;
  cookie: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const folder = "reports/combat-vigor-v1/persistence";
  mkdirSync(folder, { recursive: true });
  const identity = await ctx.get(ctx.cookie);
  const now = new Date().toISOString();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  await context.addCookies(
    ctx.cookie.split("; ").map((pair) => {
      const eq = pair.indexOf("=");
      return {
        name: pair.slice(0, eq),
        value: pair.slice(eq + 1),
        url: ctx.origin,
        httpOnly: true,
        secure: false,
        sameSite: "Strict" as const,
      };
    }),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors: string[] = [],
    checks: unknown[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const save = async (p: PlaytestProfile) => {
    p.id = identity.id;
    for (const character of p.characters) character.ownerId = identity.id;
    for (const encounter of p.encounters) encounter.ownerId = identity.id;
    await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(p)},revision=${p.revision} WHERE id=${identity.id}`;
  };
  const live = async () => (await ctx.get(ctx.cookie)).encounters.at(-1)!;
  const send = async (
    action: ReturnType<typeof getLegalActions>[number],
    duplicate = false,
  ) => {
    const e = await live();
    const body = {
      action: "act",
      request: {
        operationId: randomUUID(),
        encounterId: e.id,
        expectedRevision: e.revision,
        action,
      },
    };
    const first = await ctx.post(ctx.cookie, body);
    assert.equal(first.status, 200, await first.clone().text());
    if (duplicate) {
      const before = await ctx.get(ctx.cookie);
      const retry = await ctx.post(ctx.cookie, body);
      assert.equal(retry.status, 200, await retry.clone().text());
      assert.deepEqual(await retry.json(), await first.json());
      assert.deepEqual(await ctx.get(ctx.cookie), before);
    }
    return live();
  };
  try {
    for (const config of [
      { weapon: "diskos-off", twoDaggers: false },
      { weapon: "daga", twoDaggers: true },
    ]) {
      // Choose a legal deterministic fixture that reaches zero by paying actual attacks/defenses.
      let prepared: PlaytestProfile | null = null;
      let recipe: ReturnType<typeof getLegalActions>[number][] = [];
      for (let seed = 0; seed < 150 && !prepared; seed++) {
        const p = watchmanPlaytestFixture(),
          c = p.characters[0]!;
        const setup = profileCombatFixture(
          "sql-vigor-" + config.weapon + seed,
          { series: "vigor", ...config, armor: "avanzada" },
        );
        const old = setup.player;
        setup.player = c.id;
        setup.playerTeam = [c.id];
        setup.participants.find((x) => x.fighter.id === old)!.fighter.id = c.id;
        startPlaytestEncounter(
          p,
          {
            operationId: randomUUID(),
            expectedRevision: p.revision,
            kind: "random",
            level: null,
          },
          { ...provider, createSetup: () => setup },
          { id: randomUUID(), seed: setup.seed, now },
        );
        const original = structuredClone(p),
          actions: typeof recipe = [];
        for (let step = 0; step < 80; step++) {
          const e = p.encounters[0]!;
          if (e.finalizedAt) break;
          const s = restoreTacticalEncounter(e.state),
            player = s.actors.find((x) => x.fighter.id === c.id)!;
          const legal = getLegalActions(s, c.id);
          if (
            player.fighter.vigor === 0 &&
            legal.some((a) => a.kind === "attack" && a.profile === "contained")
          ) {
            prepared = original;
            recipe = actions;
            break;
          }
          const choice =
            legal.find((a) => a.kind === "defend" && a.defense === "dodge") ??
            legal.find((a) => a.kind === "defend" && a.defense === "none") ??
            legal.find((a) => a.kind === "attack" && a.profile === "precise") ??
            legal.find((a) => a.kind === "end");
          if (!choice) break;
          actions.push(choice);
          actPlaytestEncounter(
            p,
            {
              operationId: randomUUID(),
              encounterId: e.id,
              expectedRevision: e.revision,
              action: choice,
            },
            now,
          );
        }
      }
      assert.ok(
        prepared,
        "A real paid sequence must reach zero with a legal contained attack",
      );
      await save(prepared);
      for (const action of recipe) await send(action, true);
      let e = await live(),
        s = restoreTacticalEncounter(e.state);
      decodePlaytestCombat(e);
      assert.equal(
        s.actors.find((a) => a.fighter.id === s.setup.player)!.fighter.vigor,
        0,
      );
      await page.goto(ctx.origin + "/playtest/combat/" + e.id);
      await page.getByRole("button", { name: "Ataque", exact: true }).click();
      const profiles = page
        .getByRole("region", {
          name: new RegExp(
            "Ataques con " +
              (config.weapon === "daga" ? "Daga" : "Diskos apagado"),
          ),
        })
        .first();
      await expect(
        profiles.getByRole("button", { name: /Atacar con/ }),
      ).toBeDisabled();
      const before = await ctx.get(ctx.cookie);
      for (const width of [1440, 1280, 900, 390]) {
        await page.setViewportSize({ width, height: 960 });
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
        await page.screenshot({
          path: `${folder}/${config.weapon}-zero-options-${width}.png`,
        });
      }
      assert.deepEqual(
        await ctx.get(ctx.cookie),
        before,
        "Selection cannot persist a combat action",
      );
      const response = page.waitForResponse(
        (r) =>
          r.url() === ctx.origin + "/api/playtest" &&
          r.request().method() === "POST",
      );
      await profiles.getByRole("button", { name: /Ataque contenido/ }).click();
      assert.deepEqual(
        await ctx.get(ctx.cookie),
        before,
        "Selecting a variant does not spend resources",
      );
      await page
        .locator(".enemy-panel")
        .getByRole("button", { name: "Elegir objetivo", exact: true })
        .click();
      assert.equal((await response).status(), 200);
      await expect(
        page.getByRole("dialog", { name: "Confirmar ataque", exact: true }),
      ).toHaveCount(0);
      e = await live();
      decodePlaytestCombat(e);
      assert.ok(
        (e.events as { action: { profile?: string } }[]).some(
          (x) => x.action.profile === "contained",
        ),
      );
      const after = await ctx.get(ctx.cookie);
      await page.reload();
      assert.deepEqual(await ctx.get(ctx.cookie), after);
      // Complete the real turn/reactions, then recover by spending the next Major.
      let recovered = false;
      for (let step = 0; step < 20; step++) {
        e = await live();
        if (e.finalizedAt) break;
        s = restoreTacticalEncounter(e.state);
        const legal = getLegalActions(s, s.setup.player);
        const guard = legal.find((a) => a.kind === "guard");
        const choice =
          guard ??
          legal.find((a) => a.kind === "defend" && a.defense === "none") ??
          legal.find((a) => a.kind === "end");
        assert.ok(choice);
        const prior = s.actors.find(
          (a) => a.fighter.id === s.setup.player,
        )!.fighter;
        await send(choice, true);
        if (guard) {
          const next = restoreTacticalEncounter(
            (await live()).state,
          ).actors.find((a) => a.fighter.id === s.setup.player)!;
          assert.equal(
            next.fighter.vigor,
            Math.min(prior.vigorMax, prior.vigor + 2),
          );
          assert.ok(next.preparation?.guardUntil);
          recovered = true;
          break;
        }
      }
      assert.ok(
        recovered,
        "Guard must recover through the real persisted endpoint",
      );
      if (config.weapon === "diskos-off") {
        let poweredAttack = false;
        for (let step = 0; step < 30; step++) {
          const entry = await live();
          if (entry.finalizedAt) break;
          const state = restoreTacticalEncounter(entry.state);
          const legal = getLegalActions(state, state.setup.player);
          const special = legal.find(
            (a) => a.kind === "attack" && a.profile === "special",
          );
          const choice =
            special ??
            legal.find((a) => a.kind === "defend" && a.defense === "none") ??
            legal.find(
              (a) => a.kind === "weaponControl" && a.operation === "powerOn",
            ) ??
            legal.find((a) => a.kind === "guard") ??
            legal.find((a) => a.kind === "breathe") ??
            legal.find((a) => a.kind === "end");
          assert.ok(choice);
          const next = await send(choice, true);
          if (special) {
            const player = restoreTacticalEncounter(next.state).actors.find(
              (a) => a.fighter.id === state.setup.player,
            )!;
            assert.equal(player.fighter.energy?.remaining, 9);
            poweredAttack = true;
            break;
          }
        }
        assert.ok(
          poweredAttack,
          "Diskos activation and paid special attack must persist",
        );
        const entry = await live();
        const request = {
          action: "abandon",
          request: {
            operationId: randomUUID(),
            encounterId: entry.id,
            expectedRevision: entry.revision,
            confirmed: true,
          },
        };
        const first = await ctx.post(ctx.cookie, request),
          second = await ctx.post(ctx.cookie, request);
        assert.equal(first.status, 200, await first.clone().text());
        assert.equal(second.status, 200, await second.clone().text());
        assert.deepEqual(await first.json(), await second.json());
        const home = await ctx.get(ctx.cookie);
        assert.equal(home.activeEncounterId, null);
        const diskos = home.characters[0]!.inventory.find(
          (i) => i.catalogId === "diskos-off",
        )!;
        assert.equal(diskos.energy, 10);
        const snapshot = restoreTacticalEncounter(
          home.encounters.at(-1)!.finalSnapshot,
        );
        assert.equal(
          snapshot.actors.find((a) => a.fighter.id === snapshot.setup.player)!
            .fighter.energy?.remaining,
          9,
        );
        await page.goto(ctx.origin + "/playtest");
        await expect(
          page.getByRole("region", {
            name: "Recursos del personaje",
            exact: true,
          }),
        ).toBeVisible();
        const reloaded = await ctx.get(ctx.cookie);
        await page.reload();
        assert.deepEqual(await ctx.get(ctx.cookie), reloaded);
      }
      const final = await live();
      decodePlaytestCombat(final);
      checks.push({
        weapon: config.weapon,
        paired: config.twoDaggers,
        paidActions: recipe.length,
        finalHash: stateHash(final.state),
        duplicateOperations: "unchanged",
        zeroAttack: true,
        recovery: "guard",
        widths: [1440, 1280, 900, 390],
        axe: 0,
      });
    }
    for (const kind of ["guard", "aim", "feint"] as const) {
      let prepared: PlaytestProfile | null = null;
      for (let seed = 0; seed < 300 && !prepared; seed++) {
        const p = watchmanPlaytestFixture(),
          c = p.characters[0]!;
        const setup = profileCombatFixture(`sql-pending-${kind}-${seed}`, {
          series: "vigor",
          weapon: "daga",
          rangedFixture: kind === "aim",
        });
        const hero = setup.participants.find(
            (a) => a.fighter.id === setup.player,
          )!,
          enemy = setup.participants.find(
            (a) => a.fighter.id !== setup.player,
          )!;
        setup.player = c.id;
        setup.playerTeam = [c.id];
        hero.fighter.id = c.id;
        if (kind === "aim") {
          hero.fighter.shield = { model: playtestShields[0]!, remaining: 8 };
          hero.fighter.hands = { right: "weapon", left: "shield" };
        }
        const initial = startTacticalEncounter(setup).state;
        let state = initial;
        const events: ReturnType<typeof resolveAction>["event"][] = [];
        const act = (action: unknown) => {
          const step = resolveAction(state, action);
          state = step.state;
          events.push(step.event);
        };
        const legal = (id: string) => getLegalActions(state, id);
        if (kind === "guard") {
          const guard = legal(c.id).find((a) => a.kind === "guard");
          if (!guard) continue;
          act(guard);
        }
        const endHero = legal(c.id).find((a) => a.kind === "end");
        if (endHero) act(endHero);
        if (kind === "aim") {
          const aim = legal(enemy.fighter.id).find((a) => a.kind === "aim");
          if (!aim) continue;
          act(aim);
          for (let step = 0; step < 10; step++) {
            const actor = state.actors.find(
              (a) => a.fighter.id === enemy.fighter.id,
            )!;
            if (actor.preparation!.aimTurn === actor.preparation!.turn) break;
            const end = state.actors
              .flatMap((a) => legal(a.fighter.id))
              .find((a) => a.kind === "end");
            if (!end) break;
            act(end);
          }
        }
        const declaration = legal(enemy.fighter.id).find((a) =>
          kind === "feint"
            ? a.kind === "feint" && a.target === c.id
            : kind === "aim"
              ? a.kind === "throwWeapon" && a.target === c.id
              : a.kind === "attack" &&
                a.target === c.id &&
                a.profile === "contained",
        );
        if (!declaration) continue;
        act(declaration);
        if (
          kind === "feint"
            ? state.feint?.defender !== c.id
            : state.pending?.defender !== c.id
        )
          continue;
        if (
          !legal(c.id).some(
            (a) =>
              a.kind === "defend" &&
              a.defense === (kind === "aim" ? "block" : "dodge"),
          )
        )
          continue;
        startPlaytestEncounter(
          p,
          {
            operationId: randomUUID(),
            expectedRevision: p.revision,
            kind: "random",
            level: null,
          },
          { ...provider, createSetup: () => setup },
          { id: randomUUID(), seed: setup.seed, now },
        );
        const e = p.encounters[0]!;
        if (e.finalizedAt) continue;
        (e.initialSnapshot as { tactical: unknown }).tactical = JSON.parse(
          JSON.stringify(initial),
        );
        e.state = JSON.parse(JSON.stringify(state));
        e.events = JSON.parse(JSON.stringify(events));
        prepared = p;
      }
      assert.ok(prepared, "Missing native pending fixture: " + kind);
      await save(prepared);
      const entry = await live(),
        before = restoreTacticalEncounter(entry.state);
      decodePlaytestCombat(entry);
      const id = before.setup.player;
      const player = before.actors.find((a) => a.fighter.id === id)!;
      const choice = getLegalActions(before, id).find(
        (a) =>
          a.kind === "defend" &&
          a.defense === (kind === "aim" ? "block" : "dodge"),
      )!;
      if (kind === "feint") {
        await page.goto(ctx.origin + "/playtest/combat/" + entry.id);
        const dialog = page.getByRole("dialog", {
          name: "Has caído en un amago",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: /No defender|No reaccionar/ }),
        ).toHaveCount(0);
        const saved = await ctx.get(ctx.cookie);
        await page.reload();
        await expect(dialog).toBeVisible();
        assert.deepEqual(await ctx.get(ctx.cookie), saved);
        await page.screenshot({ path: `${folder}/feint-pending.png` });
        const response = page.waitForResponse(
          (r) =>
            r.url() === ctx.origin + "/api/playtest" &&
            r.request().method() === "POST",
        );
        await dialog.getByRole("button", { name: /^Esquivar/ }).click();
        const applied = await response;
        assert.equal(applied.status(), 200);
        const after = await ctx.get(ctx.cookie);
        const retry = await ctx.post(
          ctx.cookie,
          applied.request().postDataJSON(),
        );
        assert.equal(retry.status, 200);
        assert.deepEqual(await ctx.get(ctx.cookie), after);
      } else await send(choice, true);
      const final = await live(),
        decoded = decodePlaytestCombat(final);
      const after = decoded.live.actors.find((a) => a.fighter.id === id)!;
      if (kind === "feint") {
        assert.equal(decoded.live.feint, null);
        assert.equal(after.fighter.health, player.fighter.health);
        assert.equal(after.fighter.vigor, player.fighter.vigor - 2);
        assert.ok(
          decoded.events
            .flatMap((e) => e.details)
            .some((d) => d.kind === "FEINT_REACTION"),
        );
      } else {
        const details = decoded.events.flatMap((e) => e.details);
        assert.ok(
          details.some((d) =>
            kind === "guard"
              ? d.kind === "DEFENSE" && d.guard
              : (d.kind === "IMPACT" || d.kind === "ATTACK_FAILED") && d.aim,
          ),
        );
      }
      checks.push({
        pending: kind,
        restoredHash: stateHash(final.state),
        realHttp: true,
        replay: true,
        duplicateOperations: "unchanged",
      });
    }
    assert.deepEqual(errors, []);
    writeFileSync(`${folder}/checks.json`, JSON.stringify(checks, null, 2));
    console.log(
      "Vigor HTTP/SQL/browser: paid attacks, zero-cost attacks, paired daggers, Guard, immediate target attack, reload and idempotence OK",
      checks,
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
