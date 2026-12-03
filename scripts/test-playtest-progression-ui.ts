import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import {
  playtestCharacterView,
  improvePlaytestCharacter,
  selectPlaytestCharacterOperation,
} from "../packages/engine/src/playtest-profile.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import { rollDie, seedRng } from "../packages/engine/src/rng.ts";
const folder = "reports/playtest-v2/progression-ui",
  origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
function seedFor(sides: number[], faces: number[]) {
  for (let i = 0; i < 100000; i++) {
    const seed = "progression-ui-" + i;
    let rng = seedRng(seed);
    const values = sides.map((s) => {
      const [r, next] = rollDie(rng, s);
      rng = next;
      return r;
    });
    if (values.every((v, j) => v === faces[j])) return seed;
  }
  throw new Error("No seed");
}
async function snapshot(p: Page, name: string, width: number) {
  await p.screenshot({
    path: `${folder}/${name}-${width}.png`,
    fullPage: false,
  });
  const scan = await new AxeBuilder({ page: p })
    .include(".playtest-shell")
    .analyze();
  assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
  const dialog = p.getByRole("dialog"),
    bounds = await dialog.boundingBox();
  assert.ok(bounds && bounds.x >= 15 && bounds.x + bounds.width <= width - 15);
}
try {
  for (const width of [1440, 390]) {
    const profile = watchmanPlaytestFixture(),
      c = profile.characters[0]!,
      other = watchmanPlaytestFixture("Reserva de ensayo").characters[0]!;
    other.ownerId = profile.id;
    profile.characters.push(other);
    c.progression.attributes.strength = 24;
    c.progression.attributes.perception = 14;
    c.progression.crystals = { small: 10, medium: 4, large: 3 };
    c.progression.skills.find((s) => s.id === "alerta")!.training = 98;
    c.progression.skills.push({
      id: "sapiencia:pendiente",
      catalogId: "sapiencia",
      label: "Sapiencia (Ensayo pendiente)",
      attribute: "knowledge",
      training: 0,
      trained: true,
      seer: false,
      specialized: true,
    });
    c.revision++;
    profile.revision++;
    const context = await browser.newContext({
        viewport: { width, height: 960 },
      }),
      p = await context.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    let improvePosts = 0,
      recoveryAttempts = 0;
    const recoveryIds: string[] = [];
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
      if (body.action === "select")
        return route.fulfill({
          json: {
            result: selectPlaytestCharacterOperation(
              profile,
              {
                operationId: body.operationId,
                characterId: body.characterId,
                expectedRevision: body.expectedRevision,
              },
              "2026-11-29T18:00:00.000Z",
            ),
          },
        });
      assert.equal(body.action, "improve");
      improvePosts++;
      const r = body.request;
      if (r.targetId === "aguante") {
        recoveryAttempts++;
        recoveryIds.push(r.operationId);
        if (recoveryAttempts === 1) return route.abort("failed");
      }
      const seed =
        r.kind === "skill"
          ? r.targetId === "alerta"
            ? seedFor([4, 4], [1, 4])
            : seedFor([4], [3])
          : c.progression.attributes.strength === 24
            ? seedFor([8, 8, 12], [5, 7, 8])
            : c.progression.attributes.strength === 29
              ? seedFor([8], [8])
              : seedFor([8], [1]);
      const result = improvePlaytestCharacter(profile, r, {
        seed,
        now: "2026-11-29T18:00:00.000Z",
      });
      if (r.targetId === "aguante" && recoveryAttempts === 2)
        return route.abort("failed");
      return route.fulfill({ json: { result } });
    });
    await p.goto(origin + "/playtest/level-up");
    await expect(
      p.getByRole("button", { name: "Mejorar Alerta", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", { name: "Entrenar nueva habilidad", exact: true }),
    ).toBeVisible();
    await expect(
      p.getByRole("button", {
        name: "Mejorar Sapiencia (Ensayo pendiente)",
        exact: true,
      }),
    ).toHaveCount(0);
    await p
      .getByRole("button", { name: "Mejorar Alerta", exact: true })
      .click();
    let dialog = p.getByRole("dialog", { name: "Mejorar Alerta", exact: true });
    await expect(
      dialog.getByRole("heading", { name: "Mejorar Alerta", exact: true }),
    ).toBeFocused();
    await p.keyboard.press("Enter");
    assert.equal(improvePosts, 0);
    await expect(
      dialog.getByRole("button", { name: "Confirmar y lanzar", exact: true }),
    ).toBeDisabled();
    await dialog
      .getByRole("button", { name: "Añadir cristal pequeño", exact: true })
      .click();
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(p.locator('[id="upgrade-skill-alerta"]')).toBeFocused();
    assert.equal(c.progression.crystals.small, 10);
    await p
      .getByRole("button", { name: "Mejorar Alerta", exact: true })
      .click();
    await p.keyboard.press("Escape");
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await expect(p.locator('[id="upgrade-skill-alerta"]')).toBeFocused();
    await p
      .getByRole("button", { name: "Mejorar Alerta", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Alerta", exact: true });
    await dialog
      .getByRole("button", { name: "Añadir cristal pequeño", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Añadir cristal pequeño", exact: true })
      .click();
    await expect(
      dialog.getByText("Los puntos por encima de 100 se pierden.", {
        exact: true,
      }),
    ).toBeVisible();
    for (let i = 0; i < 12; i++) {
      await p.keyboard.press("Tab");
      assert.ok(
        await p.evaluate(() => !!document.activeElement?.closest("dialog")),
        "Native modal must trap focus",
      );
    }
    await snapshot(p, "skill-selection", width);
    await dialog
      .getByRole("button", { name: "Confirmar y lanzar", exact: true })
      .evaluate((el) => {
        (el as HTMLButtonElement).click();
        (el as HTMLButtonElement).click();
      });
    dialog = p.getByRole("dialog", { name: "Resultado · Alerta", exact: true });
    await expect(
      dialog.getByText("Excedente perdido: 3", { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText("98 → 100 (+2)", { exact: false }),
    ).toBeVisible();
    assert.equal(improvePosts, 1);
    assert.equal(c.progression.crystals.small, 8);
    await snapshot(p, "skill-result", width);
    await dialog.getByRole("button", { name: "Aceptar", exact: true }).click();
    await expect(p.locator('[id="upgrade-skill-alerta"]')).toBeFocused();
    await expect(
      p.getByRole("button", { name: "Mejorar Alerta", exact: true }),
    ).toBeDisabled();
    await p.getByRole("button", { name: "Atributos", exact: true }).click();
    await p
      .getByRole("button", { name: "Mejorar Fuerza", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Fuerza", exact: true });
    await expect(
      dialog.getByRole("button", {
        name: "Añadir cristal pequeño",
        exact: true,
      }),
    ).toBeDisabled();
    await dialog
      .getByRole("button", { name: "Añadir cristal mediano", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Añadir cristal mediano", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Añadir cristal grande", exact: true })
      .click();
    await snapshot(p, "attribute-selection", width);
    await dialog
      .getByRole("button", { name: "Confirmar y lanzar", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Resultado · Fuerza", exact: true });
    await expect(
      dialog.getByText("24 → 26 (+2)", { exact: false }),
    ).toBeVisible();
    await expect(
      dialog.getByText("Umbral 5 · Éxito", { exact: false }),
    ).toBeVisible();
    await expect(
      dialog.getByText("Umbral 8 · Fallo", { exact: false }),
    ).toBeVisible();
    await expect(
      dialog.getByText("Total obtenido", { exact: false }),
    ).toHaveCount(0);
    assert.equal(c.progression.attributes.strength, 26);
    await snapshot(p, "attribute-result", width);
    await dialog.getByRole("button", { name: "Aceptar", exact: true }).click();
    await p
      .getByRole("button", { name: "Mejorar Fuerza", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Fuerza", exact: true });
    await dialog
      .getByRole("button", { name: "Añadir cristal mediano", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Confirmar y lanzar", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Resultado · Fuerza", exact: true });
    await expect(
      dialog.getByText("Sin mejora en esta ocasión", { exact: true }),
    ).toBeVisible();
    assert.equal(c.progression.attributes.strength, 26);
    assert.equal(c.progression.crystals.medium, 1);
    await snapshot(p, "attribute-failed", width);
    await dialog.getByRole("button", { name: "Aceptar", exact: true }).click();
    c.progression.attributes.strength = 29;
    c.revision++;
    profile.revision++;
    await p.reload();
    await p.getByRole("button", { name: "Atributos", exact: true }).click();
    await p
      .getByRole("button", { name: "Mejorar Fuerza", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Fuerza", exact: true });
    await dialog
      .getByRole("button", { name: "Añadir cristal mediano", exact: true })
      .click();
    await expect(
      dialog.getByRole("button", {
        name: "Añadir cristal mediano",
        exact: true,
      }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("button", {
        name: "Añadir cristal grande",
        exact: true,
      }),
    ).toBeDisabled();
    await dialog
      .getByRole("button", { name: "Confirmar y lanzar", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Resultado · Fuerza", exact: true });
    await expect(
      dialog.getByText("29 → 30 (+1)", { exact: true }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Aceptar", exact: true }).click();
    await expect(
      p.getByRole("button", { name: "Mejorar Fuerza", exact: true }),
    ).toBeDisabled();
    await p.getByRole("button", { name: "Habilidades", exact: true }).click();
    await p
      .getByRole("button", { name: "Mejorar Aguante", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Aguante", exact: true });
    await dialog
      .getByRole("button", { name: "Añadir cristal pequeño", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Confirmar y lanzar", exact: true })
      .click();
    await expect(
      dialog.getByRole("button", { name: "Reintentar guardado", exact: true }),
    ).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    assert.equal(c.progression.crystals.small, 8);
    await p.reload();
    dialog = p.getByRole("dialog", { name: "Mejorar Aguante", exact: true });
    await expect(
      dialog.getByRole("button", { name: "Reintentar guardado", exact: true }),
    ).toBeVisible();
    await snapshot(p, "recovered-pending", width);
    await dialog
      .getByRole("button", { name: "Reintentar guardado", exact: true })
      .click();
    dialog = p.getByRole("dialog", {
      name: "Resultado · Aguante",
      exact: true,
    });
    await expect(
      dialog.getByRole("button", { name: "Aceptar", exact: true }),
    ).toBeVisible();
    assert.equal(recoveryAttempts, 2);
    assert.equal(new Set(recoveryIds).size, 1);
    assert.equal(c.progression.crystals.small, 7);
    await dialog.getByRole("button", { name: "Aceptar", exact: true }).click();
    const saved = structuredClone(c);
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    await expect(
      p.getByRole("heading", { name: c.name, exact: true }),
    ).toBeVisible();
    await p
      .getByRole("link", { name: "Cambiar personaje", exact: true })
      .click();
    await p
      .getByRole("button", {
        name: "Usar este personaje: Reserva de ensayo",
        exact: true,
      })
      .click();
    await p.getByRole("link", { name: "Volver a Home", exact: false }).click();
    await p
      .getByRole("link", { name: "Mejorar personaje", exact: true })
      .click();
    await p.getByRole("button", { name: "Atributos", exact: true }).click();
    await p
      .getByRole("button", { name: "Mejorar Destreza", exact: true })
      .click();
    dialog = p.getByRole("dialog", { name: "Mejorar Destreza", exact: true });
    for (const name of ["pequeño", "mediano", "grande"])
      await expect(
        dialog.getByRole("button", {
          name: "Añadir cristal " + name,
          exact: true,
        }),
      ).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "Confirmar y lanzar", exact: true }),
    ).toBeDisabled();
    await snapshot(p, "no-eligible-crystals", width);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    assert.deepEqual(c, saved);
    assert.deepEqual(other.progression.crystals, {
      small: 10,
      medium: 0,
      large: 0,
    });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    checks.push({
      width,
      improvePosts,
      confirmedImprovements: profile.operations.filter(
        (o) => o.kind === "improvement",
      ).length,
      recoveryAttempts,
      recoveryIdsUnique: new Set(recoveryIds).size,
      focusTrap: true,
      returnFocus: true,
      overflow: false,
      finalCrystalBalance: c.progression.crystals,
      fixtureNote:
        "Medianos/grandes, Entrenada0 y valores cerca del tope solo en fixture aislado; ningún préstamo o recompensa de producción.",
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    `${folder}/verification.json`,
    JSON.stringify({ checks, errors }, null, 2) + "\n",
  );
  console.log(
    "Level Up: selección/resultados,excedente,umbrales,fallo,tope30,foco,recuperación/retry y persistencia por personaje verificados.",
  );
} finally {
  await browser.close();
}
