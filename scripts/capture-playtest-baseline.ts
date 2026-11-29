import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tacticalDemo } from "../packages/fixtures/src/tactical-demo.ts";
import { creationCatalogData } from "../packages/fixtures/src/creation-catalog.ts";
import {
  coliseumCatalog,
  coliseumHuman,
} from "../packages/fixtures/src/coliseum.ts";
import { proposeCreationChoices } from "../apps/web/lib/creation-wizard.ts";
import {
  defaultColiseumSettings,
  makeColiseumWave,
  runBatchChunk,
  runAutomaticEncounter,
  resolveAction,
  replayTacticalEvent,
  runColiseumWave,
  stateHash,
  generateCharacter,
} from "../packages/engine/src/index.ts";

const folder = "reports/playtest-v2/baseline";
mkdirSync(folder, { recursive: true });
const write = (name: string, data: unknown) =>
  writeFileSync(join(folder, name), JSON.stringify(data, null, 2) + "\n");
const capture = process.argv.includes("--capture");
const sourceIndex = process.argv.indexOf("--sources");
if (sourceIndex >= 0) {
  const sourceFolder = process.argv[sourceIndex + 1];
  assert.ok(sourceFolder, "Falta carpeta de fuentes verificadas");
  const sources = [
    "core01",
    "core02",
    "core03",
    "core04",
    "core05",
    "core06",
    "skills",
    "origins",
  ].map((key) => {
    const source = JSON.parse(
      readFileSync(join(sourceFolder, key + ".json"), "utf8"),
    );
    assert.ok(
      source.document.revisionId &&
        source.metadata.modified_time &&
        source.content,
    );
    return {
      key,
      documentId: source.document.documentId,
      title: source.document.title,
      url: source.document.document_url ?? source.metadata.url,
      modifiedTime: source.metadata.modified_time,
      revisionId: source.document.revisionId,
      contentSha256: createHash("sha256")
        .update(source.content, "utf8")
        .digest("hex"),
      characters: source.content.length,
    };
  });
  write("sources.json", {
    checkedOn: "2026-11-28",
    method:
      "Google Drive metadata + native Docs paragraphs; SHA256 of paragraphs joined with LF",
    sources,
  });
}
const cases = [];
for (const context of ["lab", "coliseum"] as const) {
  const seed = "playtest-v2-baseline-" + context;
  const wave =
    context === "coliseum"
      ? makeColiseumWave(
          1,
          [coliseumHuman("pale_raider", "hero")],
          { ...defaultColiseumSettings, seed, roundLimit: 8 },
          coliseumCatalog,
        )
      : null;
  const setup = wave?.setup ?? { ...tacticalDemo(seed), roundLimit: 8 };
  const batch = runBatchChunk(
    {
      setup,
      requested: 1,
      encounterLimit: 1,
      mode: "encounter",
      profiles: {},
      capture: [0],
    },
    0,
    1,
  );
  const captured = batch.captures[0]!.chain.encounters[0]!;
  const initial = captured.initial!;
  const automatic = runAutomaticEncounter(initial, new Map(), {
    recordEvents: true,
  });
  let manual = initial,
    replay = initial;
  for (const event of automatic.events!) {
    const step = resolveAction(manual, event.action);
    // Automatic execution annotates its AI reason; mechanics and RNG must match.
    assert.deepEqual(step.event.details, event.details);
    assert.equal(step.event.afterHash, event.afterHash);
    manual = step.state;
    replay = replayTacticalEvent(replay, JSON.parse(JSON.stringify(event)));
  }
  assert.equal(stateHash(manual), automatic.hash);
  assert.equal(stateHash(replay), automatic.hash);
  assert.equal(captured.hash, automatic.hash);
  if (wave)
    assert.equal(
      runColiseumWave({ ...wave, setup: initial.setup }).hash,
      automatic.hash,
    );
  cases.push({
    context,
    seed,
    setup: initial.setup,
    versions: automatic.versions,
    initialHash: stateHash(initial),
    finalHash: automatic.hash,
    eventHash: stateHash(automatic.events),
    actions: automatic.steps,
    draws: automatic.state.rng.draws,
    outcome: automatic.state.outcome,
    metrics: automatic.metrics,
    equalManualAutomaticBatchReplay: true,
  });
}
const creations = ["augyre_siege", "ficino_city_982", "high_aerie"].map(
  (cityId) => {
    const { result } = proposeCreationChoices({
      seed: "playtest-v2-baseline-" + cityId,
      name: "Fixture " + cityId,
      mode: "assisted",
      cityId,
      sex: "female",
    });
    assert.equal(result.status, "complete");
    assert.deepEqual(
      generateCharacter(result.input, creationCatalogData),
      result,
    );
    return {
      input: result.input,
      route: result.route,
      creationVersion: result.creationVersion,
      catalogVersion: result.catalogVersion,
      rulesVersion: result.rulesVersion,
      rngVersion: result.rngVersion,
      resultHash: stateHash(result),
      attributes: result.attributes,
      reserves: result.reserves,
      rolls: result.timeline.length,
      timelineHash: stateHash(result.timeline),
      naturalResistance: result.naturalResistance,
    };
  },
);
const baseline = {
  schemaVersion: 1,
  scope:
    "Historical executable baseline; NOT conformance or balance of current CORE",
  cases,
  creations,
};
if (capture)
  write("engine.json", {
    ...baseline,
    capturedAtCommit: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
  });
else {
  const expected = JSON.parse(
    readFileSync(join(folder, "engine.json"), "utf8"),
  );
  delete expected.capturedAtCommit;
  assert.deepEqual(
    baseline,
    expected,
    "La línea base histórica cambió; no sobrescribir para ocultar diferencias",
  );
}
console.log(
  "Baseline: manual, automático, lote, replay, Coliseo y tres localidades reproducibles.",
);

if (process.argv.includes("--screens")) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const screens = [];
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(process.env.TNL_UI_URL ?? "http://127.0.0.1:3000");
      await page
        .getByRole("button", { name: "Comenzar combate", exact: true })
        .waitFor();
      for (const screen of ["home", "combat", "creation", "coliseum"]) {
        if (screen === "combat")
          await page
            .getByRole("button", { name: "Comenzar combate", exact: true })
            .click();
        if (screen === "creation") {
          await page
            .getByRole("button", { name: "Crear personaje", exact: true })
            .click();
          await page.locator(".character-creator").waitFor();
        }
        if (screen === "coliseum") {
          await page
            .getByRole("button", { name: "Coliseo", exact: true })
            .click();
          await page
            .getByRole("button", {
              name: "Preparar primera oleada",
              exact: true,
            })
            .waitFor();
        }
        await page.screenshot({
          path: join(folder, `${screen}-${width}.png`),
          fullPage: false,
        });
        screens.push({
          screen,
          width,
          height: 900,
          ...(await page.evaluate(() => ({
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
          }))),
        });
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    write("screens.json", { personalData: false, screens });
  } finally {
    await browser.close();
  }
}
