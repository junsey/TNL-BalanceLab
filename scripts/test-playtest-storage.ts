import assert from "node:assert/strict";
import { testPlaytestLearningHttp } from "./test-playtest-learning-http.ts";
import { testPlaytestCommerceHttp } from "./test-playtest-commerce-http.ts";
import { testPlaytestRewardsHttp } from "./test-playtest-rewards-http.ts";
import { testPlayableLoop } from "./test-playable-loop.ts";
import { testPlaytestEncountersHttp } from "./test-playtest-encounters-http.ts";
import { testCombatVigorPersistence } from "./test-combat-vigor-persistence.ts";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import {
  generateCurrentCharacter,
  currentCreationInputSchema,
} from "../packages/engine/src/current-creation.ts";
import { currentCreationCatalogData as creationCatalog } from "../packages/fixtures/src/current-creation-catalog.ts";

/** Invoked by test:web against its isolated database, never an application's DATABASE_URL. */
export async function testPlaytestStorage(
  origin: string,
  password: string,
  sql: postgres.Sql,
) {
  const url = origin + "/api/playtest";
  async function login(cookie = "") {
    const response = await fetch(origin + "/api/session", {
      method: "POST",
      redirect: "manual",
      headers: { Origin: origin, Cookie: cookie },
      body: new URLSearchParams({ alias: "Alias idéntico", password }),
    });
    assert.equal(response.status, 303);
    const cookies = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0]!)
      .join("; ");
    assert.ok(
      cookies.includes("tnl_session=") && cookies.includes("tnl_profile="),
    );
    return cookies;
  }
  async function get(cookie: string) {
    const r = await fetch(url, { headers: { Cookie: cookie } });
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(r.headers.get("cache-control"), "no-store");
    return (await r.json()).profile as PlaytestProfile;
  }
  function post(cookie: string, body: unknown, from = origin) {
    return fetch(url, {
      method: "POST",
      headers: {
        Origin: from,
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  }
  if (process.argv.includes("--vigor-only")) {
    await testCombatVigorPersistence({
      origin,
      cookie: await login(),
      sql,
      get,
      post,
    });
    return;
  }
  assert.equal((await fetch(url)).status, 401);
  for (const path of [
    "/playtest",
    "/playtest/characters",
    "/playtest/character",
    "/playtest/equipment",
    "/playtest/shop",
    "/advanced",
  ])
    assert.equal(
      (await fetch(origin + path, { redirect: "manual" })).status,
      307,
      "Private page must require a session: " + path,
    );
  const first = await login(),
    second = await login();
  const home = await fetch(origin + "/", {
    headers: { Cookie: first },
    redirect: "manual",
  });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /data-home-href="\/"/);
  const advanced = await fetch(origin + "/advanced", {
    headers: { Cookie: first },
  });
  assert.equal(advanced.status, 200);
  const a = await get(first),
    b = await get(second);
  assert.notEqual(a.id, b.id);
  assert.deepEqual(a.characters, []);
  assert.equal((await post(first, {}, "https://other.invalid")).status, 403);
  assert.equal(
    (
      await fetch(url, {
        headers: {
          Cookie: first.replace(/tnl_session=[^;]+/, "tnl_session=invalid"),
        },
      })
    ).status,
    401,
  );
  const fixtures = JSON.parse(
    readFileSync(
      new URL(
        "../packages/engine/tests/fixtures/current-creation-v3.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const create = {
    action: "create",
    operationId: randomUUID(),
    input: fixtures.vectors[0].input,
  };
  const trainedOwner = await login();
  let trainedInput = currentCreationInputSchema.parse({
    mode: "manual",
    cityId: "ficino_city_982",
    socialOriginId: "ficino_city_982_poblacion_comun",
    archetypeId: "scholar",
    seed: "http-trained-domain",
    name: "Scholar de ensayo HTTP",
  });
  for (let i = 0; i < 12; i++) {
    const view = generateCurrentCharacter(trainedInput, creationCatalog);
    if (view.status === "complete") break;
    const choices = structuredClone(trainedInput.choices);
    for (const request of view.requests) {
      if (request.key.startsWith("archetype:"))
        choices.specializations[request.key] =
          "Disciplina HTTP " + Object.keys(choices.specializations).length;
      else if (request.key === "additionalSkills")
        choices.additionalSkills = [
          "dominio_de_dagas",
          ...request.options.filter(
            (id) =>
              id !== "dominio_de_dagas" &&
              !creationCatalog.skills.find((s) => s.id === id)!.specialized,
          ),
        ].slice(0, request.count);
      else if (
        request.key === "originFaculties" ||
        request.key === "archetypeFaculties"
      )
        choices[request.key] = request.options.slice(0, request.count);
    }
    trainedInput = { ...trainedInput, choices };
  }
  const trainedCreate = {
    action: "create",
    operationId: randomUUID(),
    input: trainedInput,
  };
  assert.equal((await post(trainedOwner, trainedCreate)).status, 200);
  const trainedProfile = await get(trainedOwner),
    daggers = trainedProfile.characters[0]!.progression.skills.find(
      (s) => s.catalogId === "dominio_de_dagas",
    )!;
  assert.ok(daggers.training > 0 && daggers.training < 20);
  const duplicatedInput = structuredClone(trainedInput);
  duplicatedInput.choices.additionalSkills[1] = "dominio_de_dagas";
  assert.equal(
    (
      await post(trainedOwner, {
        ...trainedCreate,
        operationId: randomUUID(),
        input: duplicatedInput,
      })
    ).status,
    400,
  );
  assert.deepEqual(await get(trainedOwner), trainedProfile);
  const duplicates = await Promise.all([
    post(first, create),
    post(first, create),
  ]);
  for (const response of duplicates)
    assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(await duplicates[0]!.json(), await duplicates[1]!.json());
  let saved = await get(first);
  assert.equal(saved.characters.length, 1);
  const char = saved.characters[0]!;
  assert.deepEqual(char.progression.crystals, {
    small: 10,
    medium: 0,
    large: 0,
  });
  assert.equal(saved.activeCharacterId, char.id);
  assert.equal(saved.operations.length, 1);
  assert.deepEqual((await get(second)).characters, []);
  const target = char.progression.skills.find((s) => !s.trained && !s.seer)!;
  const improve = {
    action: "improve",
    request: {
      characterId: char.id,
      expectedRevision: char.revision,
      operationId: randomUUID(),
      kind: "skill",
      targetId: target.id,
      crystals: { small: 2, medium: 0, large: 0 },
    },
  };
  assert.equal((await post(second, improve)).status, 400);
  const twice = await Promise.all([post(first, improve), post(first, improve)]);
  for (const response of twice)
    assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(await twice[0]!.json(), await twice[1]!.json());
  saved = await get(first);
  assert.equal(saved.characters[0]!.progression.crystals.small, 8);
  assert.equal(saved.operations.length, 2);
  assert.equal(
    (
      await post(first, {
        ...improve,
        request: {
          ...improve.request,
          crystals: { small: 1, medium: 0, large: 0 },
        },
      })
    ).status,
    409,
  );
  const revision = saved.characters[0]!.revision;
  const race = await Promise.all(
    [1, 2].map(() =>
      post(first, {
        action: "improve",
        request: {
          ...improve.request,
          expectedRevision: revision,
          operationId: randomUUID(),
          crystals: { small: 1, medium: 0, large: 0 },
        },
      }),
    ),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  saved = await get(first);
  assert.equal(saved.characters[0]!.progression.crystals.small, 7);
  const beforeFailure = structuredClone(saved);
  // Force a database write failure after the engine has calculated its rolls.
  await sql.unsafe(
    `ALTER TABLE playtest_profiles ADD CONSTRAINT test_atomic_rollback CHECK (revision <= ${saved.revision})`,
  );
  try {
    assert.equal(
      (
        await post(first, {
          action: "improve",
          request: {
            ...improve.request,
            expectedRevision: saved.characters[0]!.revision,
            operationId: randomUUID(),
          },
        })
      ).status,
      503,
    );
  } finally {
    await sql`ALTER TABLE playtest_profiles DROP CONSTRAINT test_atomic_rollback`;
  }
  assert.deepEqual(
    await get(first),
    beforeFailure,
    "DB rollback preserves crystals, operations, seed and revision",
  );
  const failed = {
    action: "improve",
    request: {
      ...improve.request,
      expectedRevision: saved.characters[0]!.revision,
      operationId: randomUUID(),
      crystals: { small: 99, medium: 0, large: 0 },
    },
  };
  assert.equal((await post(first, failed)).status, 400);
  assert.deepEqual(await get(first), beforeFailure);
  const otherCreation = await post(first, {
    ...create,
    operationId: randomUUID(),
    input: { ...create.input, name: "Segundo personaje" },
  });
  assert.equal(otherCreation.status, 200);
  saved = await get(first);
  const other = saved.characters[1]!;
  assert.deepEqual(other.progression.crystals, {
    small: 10,
    medium: 0,
    large: 0,
  });
  const selectRequest = {
    action: "select",
    operationId: randomUUID(),
    characterId: char.id,
    expectedRevision: saved.revision,
  };
  const selected = await Promise.all([
    post(first, selectRequest),
    post(first, selectRequest),
  ]);
  for (const response of selected) assert.equal(response.status, 200);
  assert.deepEqual(await selected[0]!.json(), await selected[1]!.json());
  assert.equal((await get(first)).activeCharacterId, char.id);
  await testPlaytestEncountersHttp({ first, second, sql, get, post });
  await testPlaytestLearningHttp({ cookie: await login(), sql, get, post });
  await testPlaytestCommerceHttp({
    cookie: await login(),
    foreign: second,
    sql,
    get,
    post,
  });
  await testPlaytestRewardsHttp({ cookie: await login(), sql, get, post });
  await testPlayableLoop({ origin, password, sql });
  await testCombatVigorPersistence({
    origin,
    cookie: await login(),
    sql,
    get,
    post,
  });
  const logout = await fetch(origin + "/api/session", {
    method: "DELETE",
    headers: { Origin: origin, Cookie: first },
  });
  assert.equal(logout.status, 204);
  assert.ok(
    !logout.headers.getSetCookie().some((c) => c.startsWith("tnl_profile=")),
  );
  const persistent = first
    .split("; ")
    .find((c) => c.startsWith("tnl_profile="))!;
  assert.equal(
    (await fetch(url, { headers: { Cookie: persistent } })).status,
    401,
  );
  const again = await login(persistent);
  const restored = await get(again);
  assert.equal(restored.id, a.id);
  assert.equal(restored.activeCharacterId, char.id);
  assert.equal(restored.characters[0]!.progression.crystals.small, 7);
  assert.deepEqual(restored.characters[1], other);
  const foreign = await login(
    second.split("; ").find((c) => c.startsWith("tnl_profile=")),
  );
  assert.equal((await get(foreign)).id, b.id);
  assert.deepEqual((await get(foreign)).characters, []);
  console.log(
    "Playtest privado: propiedad, concesión única, concurrencia, idempotencia, rollback SQL y continuidad tras logout verificados.",
  );
}
