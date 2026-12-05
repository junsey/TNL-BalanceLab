import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestCharacterView } from "../packages/engine/src/playtest-profile.ts";
import {
  playtestEncounterProvider as provider,
  playtestLevelCatalog as levels,
} from "../packages/fixtures/src/playtest-encounters.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { coliseumCatalog } from "../packages/fixtures/src/coliseum.ts";
import { startPlaytestEncounter } from "../packages/engine/src/playtest-encounters.ts";
import {
  getLegalActions,
  restoreTacticalEncounter,
  resolveAction,
} from "../packages/engine/src/tactical.ts";
import { enemySprites, pixelPalette } from "../apps/web/lib/enemy-sprites.ts";
const folder = "reports/combat-compact-dock";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  checks = [];
try {
  for (const width of [1440, 390]) {
    let profile = watchmanPlaytestFixture();
    for (let n = 0; n < 100; n++) {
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
        provider,
        {
          id: randomUUID(),
          seed: "turn-ribbon-" + n,
          now: "2026-12-04T16:00:00.000Z",
        },
      );
      if (profile.encounters[0]!.events.length === 0) break;
    }
    const encounter = profile.encounters[0]!,
      initial = restoreTacticalEncounter(encounter.state),
      player = initial.setup.player;
    const end = getLegalActions(initial, player).find((a) => a.kind === "end");
    assert.ok(end);
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await context.route("**/api/playtest", (route) =>
      route.fulfill({
        json: {
          profile,
          characters: profile.characters.map(playtestCharacterView),
          catalog,
          levels,
          storage: "native-ui-fixture",
        },
      }),
    );
    await page.goto(
      (process.env.TNL_UI_URL ?? "http://127.0.0.1:3000") +
        "/playtest/combat/" +
        encounter.id,
    );
    const ribbon = page.getByRole("region", {
      name: "Orden de turnos",
      exact: true,
    });
    await expect(ribbon.locator(".pt-turn-token").first()).toHaveAttribute(
      "data-actor",
      player,
    );
    assert.ok(
      (await ribbon.boundingBox())!.height <= 78,
      "Turn ribbon must stay compact",
    );
    await expect(ribbon).toContainText("Ronda " + initial.round);
    for (const id of ["fire_pit_scorpion", "small_stinging_creature"]) {
      await expect(
        page.locator(`.enemy-panel [data-sprite='${id}']`),
      ).toHaveCount(1);
      assert.ok(
        await page.locator(`.tactical-arena [data-sprite='${id}']`).count(),
      );
    }
    const step = resolveAction(initial, end);
    encounter.events.push(JSON.parse(JSON.stringify(step.event)));
    encounter.state = JSON.parse(JSON.stringify(step.state));
    encounter.revision++;
    profile.revision++;
    await page.reload();
    await expect(ribbon.locator(".pt-turn-token").last()).toHaveAttribute(
      "data-actor",
      player,
    );
    await expect(ribbon.locator(".pt-turn-token").last()).toHaveAttribute(
      "data-completed",
      "true",
    );
    const next = step.state.groups[step.state.phase]![0]!;
    await expect(ribbon.locator(".pt-turn-token").first()).toHaveAttribute(
      "data-actor",
      next,
    );
    await page.evaluate(() => scrollTo(0, 500));
    assert.ok(
      (await ribbon.boundingBox())!.y >= 7 &&
        (await ribbon.boundingBox())!.y <= 10,
      "Turn ribbon sticks near the top",
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    const scan = await new AxeBuilder({ page })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, []);
    await page.screenshot({ path: `${folder}/turns-sprites-${width}.png` });
    checks.push({
      width,
      round: step.state.round,
      completed: player,
      current: next,
      sticky: true,
      distinctMapSprites: true,
      axe: 0,
    });
    await context.close();
  }
  const gallery = await browser.newPage({
    viewport: { width: 900, height: 650 },
  });
  assert.equal(
    new Set(Object.values(enemySprites).map((s) => s.join(""))).size,
    Object.keys(enemySprites).length,
  );
  await gallery.setContent(
    `<html lang="es"><style>body{margin:0;padding:24px;background:#101d27;color:#e4edf1;font:14px Arial}.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.card{display:grid;justify-items:center;gap:12px;background:#172b38;padding:14px;border:1px solid #405966;border-radius:8px;text-align:center}.sprite{display:grid;width:92px;height:92px}.sprite i{display:block}</style><div class="gallery">${Object.entries(
      enemySprites,
    )
      .map(([id, pattern]) => {
        const columns = Math.max(...pattern.map((r) => r.length));
        const pixels = pattern
          .map((r) =>
            r
              .padStart(r.length + Math.floor((columns - r.length) / 2), ".")
              .padEnd(columns, "."),
          )
          .join("");
        for (const p of pixels) assert.ok(p === "." || pixelPalette[p]);
        return `<div class="card"><div class="sprite" style="grid-template-columns:repeat(${columns},1fr)">${[...pixels].map((p) => `<i style="background:${pixelPalette[p] ?? "transparent"}"></i>`).join("")}</div><span>${coliseumCatalog.find((p) => p.id === id)?.name ?? id}</span></div>`;
      })
      .join("")}</div></html>`,
  );
  await gallery.screenshot({
    path: `${folder}/enemy-sprites.png`,
    fullPage: true,
  });
  writeFileSync(
    `${folder}/turns-sprites-checks.json`,
    JSON.stringify(checks, null, 2),
  );
  console.log(
    "Compact sticky turn queue rotates completed actors; map/card sprites match distinct catalog types",
    checks,
  );
} finally {
  await browser.close();
}
