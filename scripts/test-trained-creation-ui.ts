import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import { playtestEquipmentCatalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog } from "../packages/fixtures/src/playtest-encounters.ts";
import { emptyPlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import {
  newBasicCreationDraft,
  changeBasicCreationRoute,
  updateBasicCreationDraft,
  basicCreationPreview,
  type BasicCreationDraft,
} from "../apps/web/lib/playtest-creation-wizard.ts";
const folder = "reports/playtest-fixes/creation",
  origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
try {
  for (const [width, city, archetype, domain] of [
    [1440, "ficino_city_982", "scholar", "dominio_de_dagas"],
    [900, "augyre_siege", "medic", "dominio_de_espadas"],
    [390, "high_aerie", "scholar", "dominio_de_dagas"],
  ] as const) {
    const profile = emptyPlaytestProfile(randomUUID());
    let draft: BasicCreationDraft | null = null;
    for (let n = 0; n < 1000; n++) {
      const candidate = changeBasicCreationRoute(
        newBasicCreationDraft(profile.id, randomUUID(), "eligible-ui-" + n),
        { cityId: city, sex: "female" },
      );
      if (
        basicCreationPreview(candidate).result.route.archetypeId === archetype
      ) {
        draft = candidate;
        break;
      }
    }
    assert.ok(draft);
    for (let n = 0; n < 10; n++) {
      const view = basicCreationPreview(draft),
        decisions = structuredClone(draft.decisions);
      let changed = false;
      for (const group of view.groups) {
        if (
          group.key.startsWith("archetype:") &&
          !decisions.specializations[group.key]
        ) {
          decisions.specializations[group.key] =
            "Campo de ensayo " + Object.keys(decisions.specializations).length;
          changed = true;
        }
        if (
          (group.key === "originFaculties" ||
            group.key === "archetypeFaculties") &&
          decisions[group.key].length !== group.count
        ) {
          decisions[group.key] = group.options
            .filter(
              (id) =>
                !decisions.originFaculties.includes(id) &&
                !decisions.archetypeFaculties.includes(id),
            )
            .slice(0, group.count);
          changed = true;
        }
      }
      draft = updateBasicCreationDraft(draft, {
        decisions,
        step: 4,
        revealed: [0, 1, 2, 3, 4],
      });
      if (!changed) break;
    }
    const context = await browser.newContext({
        viewport: { width, height: 950 },
      }),
      p = await context.newPage(),
      key = "tnl-playtest-creation-v1." + profile.id;
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/api/playtest", (route) =>
      route.fulfill({
        json: {
          profile,
          characters: [],
          catalog: playtestEquipmentCatalog,
          levels: playtestLevelCatalog,
          storage: "ui-fixture",
        },
      }),
    );
    await p.addInitScript(
      ({ key, draft }) => {
        if (!sessionStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify(draft));
          sessionStorage.setItem(key, "1");
        }
      },
      { key, draft },
    );
    if (width === 900) {
      await p.goto(origin + "/advanced?mode=creation");
      await p
        .getByRole("link", { name: "abrí el creador de Playtest", exact: true })
        .click();
    } else await p.goto(origin + "/playtest/create");
    const group = p.getByRole("group", {
      name: "Habilidades adicionales",
      exact: true,
    });
    await expect(group).toBeVisible();
    await p
      .getByLabel("Tipo de habilidad", { exact: true })
      .selectOption("domains");
    const label = catalog.skills.find((s) => s.id === domain)!.label;
    await group.getByRole("checkbox", { name: label, exact: true }).check();
    await p
      .getByLabel("Tipo de habilidad", { exact: true })
      .selectOption("all");
    if (city === "ficino_city_982") {
      await group
        .getByRole("checkbox", { name: "Sapiencia", exact: true })
        .check();
      const specialty = p.getByRole("textbox", {
        name: "Elegí especialización adicional: Sapiencia",
        exact: true,
      });
      await specialty.fill("Lectura táctil");
      await expect(
        p.locator('.pt-error[role="alert"]').filter({ hasText: "duplicada" }),
      ).toBeVisible();
      await specialty.fill("Historia militar");
    }
    let stored = JSON.parse(
      await p.evaluate((key) => localStorage.getItem(key)!, key),
    ) as BasicCreationDraft;
    const desired = basicCreationPreview(stored).groups.find(
      (g) => g.key === "additionalSkills",
    )!;
    for (const id of desired.options.filter(
      (id) =>
        !catalog.skills.find((s) => s.id === id)!.specialized &&
        !stored.decisions.additionalSkills.includes(id),
    )) {
      stored = JSON.parse(
        await p.evaluate((key) => localStorage.getItem(key)!, key),
      );
      if (stored.decisions.additionalSkills.length === desired.count) break;
      await group
        .getByRole("checkbox", {
          name: catalog.skills.find((s) => s.id === id)!.label,
          exact: true,
        })
        .check();
    }
    await expect(
      p.getByRole("button", { name: "Continuar", exact: true }),
    ).toBeEnabled();
    await p
      .getByLabel("Tipo de habilidad", { exact: true })
      .selectOption("domains");
    await group.screenshot({ path: `${folder}/domains-${width}.png` });
    await p.reload();
    await expect(
      p.getByRole("checkbox", { name: label, exact: true }),
    ).toBeChecked();
    stored = JSON.parse(
      await p.evaluate((key) => localStorage.getItem(key)!, key),
    );
    const result = basicCreationPreview(stored).result;
    const skill = result.skills.find((s) => s.catalogId === domain)!;
    assert.ok(skill.training > 0 && skill.training <= 50);
    assert.equal(result.creationVersion, "core02-creation-v4");
    assert.equal(result.startingCrystals!.small, 10);
    const scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    checks.push({
      width,
      city,
      archetype,
      domain,
      training: skill.training,
      version: result.creationVersion,
      reload: true,
      axe: 0,
    });
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    folder + "/checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log(
    "Trained creation: three cities, domains, specialization correction, reload and accessibility verified",
  );
} finally {
  await browser.close();
}
