import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import {
  newBasicCreationDraft,
  changeBasicCreationRoute,
  basicCreationPreview,
  basicChoiceGroupLabel,
  restoreBasicCreationDraft,
} from "../apps/web/lib/playtest-creation-wizard.ts";
import { currentCreationCatalogData as creationCatalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
import { playtestLevelCatalog as levels } from "../packages/fixtures/src/playtest-encounters.ts";
import {
  emptyPlaytestProfile,
  confirmPlaytestCreation,
  playtestCharacterView,
} from "../packages/engine/src/playtest-profile.ts";
import { generateCurrentCharacter } from "../packages/engine/src/current-creation.ts";
import { recognizePlaytestPossessions } from "../packages/engine/src/playtest-equipment.ts";
import { stateHash } from "../packages/engine/src/state.ts";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
const folder = "reports/playtest-v2/creation-ui",
  origin = process.env.TNL_UI_URL ?? "http://127.0.0.1:3000";
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  errors: string[] = [],
  checks: unknown[] = [];
const cases = [
  {
    width: 1440,
    city: "augyre_siege",
    sex: undefined,
    archetype: "scholar",
    trait: undefined,
  },
  {
    width: 1280,
    city: "high_aerie",
    sex: "female" as const,
    archetype: "foreteller",
    trait: undefined,
  },
  {
    width: 900,
    city: "augyre_siege",
    sex: undefined,
    archetype: "watchman",
    trait: "praetorian_watchman",
  },
  {
    width: 390,
    city: "ficino_city_982",
    sex: undefined,
    archetype: "scholar",
    trait: "ceguera_congenita",
  },
];
async function shot(p: Page, step: number, width: number, suffix = "") {
  if (width === 1440 || width === 390 || step === 7) {
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({
      path: `${folder}/step-${step}-${width}${suffix}.png`,
      fullPage: false,
    });
  }
}
try {
  for (const scenario of cases) {
    const { width } = scenario,
      profile =
        width === 900
          ? watchmanPlaytestFixture("Personaje anterior")
          : emptyPlaytestProfile(randomUUID()),
      previous = structuredClone(profile.characters),
      context = await browser.newContext({ viewport: { width, height: 960 } }),
      p = await context.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const storageKey = "tnl-playtest-creation-v1." + profile.id;
    let chosen: ReturnType<typeof newBasicCreationDraft> | undefined;
    for (let i = 0; i < 4000; i++) {
      const candidate = newBasicCreationDraft(
          profile.id,
          randomUUID(),
          `basic-ui-${scenario.city}-${i}`,
        ),
        r = basicCreationPreview(
          changeBasicCreationRoute(candidate, {
            cityId: scenario.city,
            ...(scenario.sex ? { sex: scenario.sex } : {}),
          }),
        ).result;
      if (
        r.route.archetypeId === scenario.archetype &&
        (!scenario.trait || r.traits.includes(scenario.trait))
      ) {
        chosen = candidate;
        break;
      }
    }
    assert.ok(chosen, "No se encontró el fixture de la ruta solicitada");
    await p.addInitScript(
      ({ storageKey, chosen }) => {
        if (!sessionStorage.getItem(storageKey + ".injected")) {
          localStorage.setItem(storageKey, JSON.stringify(chosen));
          sessionStorage.setItem(storageKey + ".injected", "1");
        }
      },
      { storageKey, chosen },
    );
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
      assert.equal(body.action, "create");
      posts++;
      const result = generateCurrentCharacter(body.input, creationCatalog),
        operation = confirmPlaytestCreation(profile, result, creationCatalog, {
          operationId: body.operationId,
          characterId: randomUUID(),
          itemIds: result.possessions.map(() => randomUUID()),
          seed: "server-creation-confirmation",
          now: "2026-11-29T17:00:00.000Z",
        });
      recognizePlaytestPossessions(
        profile,
        catalog,
        "2026-11-29T17:00:00.000Z",
      );
      if (width === 1440) return route.abort("failed");
      return route.fulfill({ json: { result: operation } });
    });
    const read = async () =>
      restoreBasicCreationDraft(
        await p.evaluate((k) => localStorage.getItem(k)!, storageKey),
        profile.id,
      );
    await p.goto(origin + "/playtest/create");
    await expect(
      p.getByRole("heading", { name: "Crear personaje", exact: true }),
    ).toBeVisible();
    await p
      .getByRole("radio", {
        name: creationCatalog.cities.find((c) => c.id === scenario.city)!.label,
        exact: true,
      })
      .check();
    await p
      .getByRole("button", { name: "Elegir procedencia", exact: true })
      .click();
    await shot(p, 1, width);
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    if (scenario.sex)
      await p.getByRole("radio", { name: "Mujer", exact: true }).check();
    await p
      .getByRole("button", { name: "Determinar origen social", exact: true })
      .click();
    await shot(p, 2, width);
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    await p
      .getByRole("button", { name: "Determinar Arquetipo", exact: true })
      .click();
    await expect(
      p.getByRole("heading", {
        name: creationCatalog.archetypes.find(
          (a) => a.id === scenario.archetype,
        )!.label,
        exact: true,
      }),
    ).toBeVisible();
    await shot(p, 3, width);
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    await p
      .getByRole("button", { name: "Generar Atributos", exact: true })
      .click();
    const attributes = stateHash(
      basicCreationPreview(await read()).result.attributes,
    );
    await shot(p, 4, width);
    await p.getByRole("button", { name: "Anterior", exact: true }).click();
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    await expect(
      p.getByRole("button", { name: "Generar Atributos", exact: true }),
    ).toBeDisabled();
    await p.reload();
    await expect(
      p.getByRole("button", { name: "Generar Atributos", exact: true }),
    ).toBeDisabled();
    assert.equal(
      stateHash(basicCreationPreview(await read()).result.attributes),
      attributes,
    );
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    await p
      .getByRole("button", { name: "Generar habilidades", exact: true })
      .click();
    for (let attempt = 0; attempt < 12; attempt++) {
      const d = await read(),
        preview = basicCreationPreview(d);
      if (preview.result.status === "complete") break;
      let changes = 0;
      for (const group of preview.groups) {
        if (
          group.key.startsWith("archetype:") ||
          group.key.startsWith("additional:")
        ) {
          if (d.decisions.specializations[group.key]) continue;
          const input = p.getByRole("textbox", {
            name: group.label,
            exact: true,
          });
          if (width === 390 && group.key.includes("Sapiencia")) {
            await input.fill("Lectura táctil");
            await expect(
              p.getByRole("alert").filter({ hasText: "Concesión duplicada" }),
            ).toBeVisible();
            await expect(
              p.getByRole("button", { name: "Continuar", exact: true }),
            ).toBeDisabled();
            await shot(p, 5, width, "-invalid-choice");
          }
          await input.fill(
            "Especialidad de ensayo " +
              Object.keys(d.decisions.specializations).length +
              " " +
              changes,
          );
          changes++;
          break;
        } else {
          const key = group.key as
            "originFaculties" | "archetypeFaculties" | "additionalSkills";
          if (d.decisions[key].length === group.count) continue;
          const field = p.getByRole("group", {
              name: basicChoiceGroupLabel(group),
              exact: true,
            }),
            used =
              key === "originFaculties"
                ? d.decisions.archetypeFaculties
                : key === "archetypeFaculties"
                  ? d.decisions.originFaculties
                  : [];
          for (const id of group.options
            .filter((id) => !used.includes(id))
            .slice(0, group.count))
            await field
              .getByRole("checkbox", {
                name: creationCatalog.skills.find((s) => s.id === id)!.label,
                exact: true,
              })
              .check();
          changes++;
          break;
        }
      }
      assert.ok(changes, "La UI no ofreció las decisiones pendientes");
    }
    await expect(
      p.getByRole("button", { name: "Continuar", exact: true }),
    ).toBeEnabled();
    await shot(p, 5, width);
    assert.equal(
      stateHash(basicCreationPreview(await read()).result.attributes),
      attributes,
    );
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    await p
      .getByRole("button", { name: "Ver posesiones iniciales", exact: true })
      .click();
    await expect(
      p.getByText("Recibirás 10 Cristales", { exact: false }),
    ).toBeVisible();
    await shot(p, 6, width);
    await p.getByRole("button", { name: "Continuar", exact: true }).click();
    const name = "Guardia de QA " + width;
    await p
      .getByRole("textbox", { name: "Nombre del personaje", exact: true })
      .pressSequentially(name);
    await expect(
      p.getByRole("textbox", { name: "Nombre del personaje", exact: true }),
    ).toHaveValue(name);
    await shot(p, 7, width);
    const body = await p.locator(".pt-basic-wizard").innerText();
    assert.ok(
      !/20 puntos|puntos libres|Semilla|manual reglamentario/i.test(body),
    );
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    const scan = await new AxeBuilder({ page: p })
      .include(".playtest-shell")
      .analyze();
    assert.deepEqual(scan.violations, [], JSON.stringify(scan.violations));
    await p
      .getByRole("button", { name: "Crear personaje", exact: true })
      .evaluate((el) => {
        (el as HTMLButtonElement).click();
        (el as HTMLButtonElement).click();
      });
    await expect(p.getByRole("heading", { name, exact: true })).toBeVisible();
    assert.equal(posts, 1);
    assert.equal(profile.characters.length, previous.length + 1);
    const created = profile.characters.at(-1)!;
    assert.equal(profile.activeCharacterId, created.id);
    assert.deepEqual(created.progression.crystals, {
      small: 10,
      medium: 0,
      large: 0,
    });
    assert.deepEqual(profile.characters.slice(0, -1), previous);
    assert.equal(profile.activeEncounterId, null);
    assert.equal(
      await p.evaluate((k) => localStorage.getItem(k), storageKey),
      null,
      "Confirmed creation removes its draft",
    );
    if (width === 390) {
      const world = changeBasicCreationRoute(
        newBasicCreationDraft(profile.id, randomUUID(), "world-pending"),
        { mode: "world" },
      );
      await p.evaluate(
        ({ storageKey, world }) =>
          localStorage.setItem(storageKey, JSON.stringify(world)),
        { storageKey, world },
      );
      await p.goto(origin + "/playtest/create");
      await p
        .getByRole("button", { name: "Determinar procedencia", exact: true })
        .click();
      await expect(
        p.getByRole("button", { name: "Continuar", exact: true }),
      ).toBeDisabled();
      assert.equal(
        basicCreationPreview(await read()).result.status,
        "pending_route",
      );
      await p.screenshot({
        path: `${folder}/world-pending-390.png`,
        fullPage: false,
      });
      await p
        .getByRole("button", {
          name: "Elegir una localidad desarrollada",
          exact: true,
        })
        .click();
      await p
        .getByRole("dialog", {
          name: "Cambiar elección de origen",
          exact: true,
        })
        .getByRole("button", {
          name: "Cambiar y actualizar pasos",
          exact: true,
        })
        .click();
      assert.equal((await read()).input.seed, "world-pending");
      await p.getByRole("radio", { name: "Augyre Siege", exact: true }).check();
      await p
        .getByRole("link", { name: "Volver a Home", exact: false })
        .click();
      await p
        .getByRole("dialog", { name: "Salir de la creación", exact: true })
        .getByRole("button", {
          name: "Conservar borrador y volver a Home",
          exact: true,
        })
        .click();
      await expect(p.getByRole("heading", { name, exact: true })).toBeVisible();
      await p.goto(origin + "/playtest/create");
      await expect(
        p.getByRole("radio", { name: "Augyre Siege", exact: true }),
      ).toBeChecked();
      assert.equal((await read()).input.seed, "world-pending");
      assert.equal(posts, 1);
    }
    checks.push({
      width,
      city: scenario.city,
      archetype: scenario.archetype,
      trait: scenario.trait ?? null,
      steps: 7,
      preservedRolls: true,
      posts,
      axeViolations: scan.violations.length,
      overflow: false,
      initialCrystals: created.progression.crystals,
    });
    console.log(
      `Wizard UI ${width}px:7 pasos,${scenario.archetype},confirmación única y Home correctos.`,
    );
    await context.close();
  }
  assert.deepEqual(errors, []);
  writeFileSync(
    `${folder}/verification.json`,
    JSON.stringify(
      {
        checks,
        errors,
        scope:
          "Fixtures y servidor interceptado con motor/confirmación reales. Persistencia PostgreSQL, propiedad y concurrencia se prueban en test:web.",
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await browser.close();
}
