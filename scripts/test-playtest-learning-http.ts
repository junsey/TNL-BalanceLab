import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { currentCreationCatalogData as catalog } from "../packages/fixtures/src/current-creation-catalog.ts";
import {
  currentCreationInputSchema,
  generateCurrentCharacter,
} from "../packages/engine/src/current-creation.ts";
export async function testPlaytestLearningHttp(ctx: {
  cookie: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const owner = await ctx.get(ctx.cookie),
    profile = watchmanPlaytestFixture(),
    c = profile.characters[0]!;
  profile.id = owner.id;
  c.ownerId = owner.id;
  c.progression.skills = [];
  c.progression.crystals = { small: 20, medium: 0, large: 100 };
  await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(profile)},revision=${profile.revision} WHERE id=${profile.id}`;
  const d = catalog.skills.find((s) => s.trained && !s.specialized && !s.seer)!;
  const body = {
    action: "learn",
    request: {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      catalogId: d.id,
      crystals: { small: 1, medium: 0, large: 0 },
    },
  };
  assert.equal((await ctx.post(ctx.cookie, body)).status, 400);
  assert.deepEqual(await ctx.get(ctx.cookie), profile);
  const boundarySkill = catalog.skills.find(
    (s) => s.trained && !s.specialized && !s.seer && s.id !== d.id,
  )!;
  const boundary = await ctx.post(ctx.cookie, {
    action: "learn",
    request: {
      ...body.request,
      operationId: randomUUID(),
      catalogId: boundarySkill.id,
      crystals: { small: 3, medium: 0, large: 0 },
    },
  });
  assert.equal(boundary.status, 200, await boundary.clone().text());
  const boundaryResult = (await boundary.json()).result.result;
  assert.equal(boundaryResult.minimumTraining, 10);
  assert.equal(boundaryResult.success, boundaryResult.total >= 10);
  assert.equal(
    boundaryResult.after,
    boundaryResult.total >= 10 ? boundaryResult.total : 0,
  );
  const afterBoundary = await ctx.get(ctx.cookie);
  assert.equal(afterBoundary.characters[0]!.progression.crystals.small, 17);
  body.request.expectedRevision = afterBoundary.characters[0]!.revision;
  body.request.crystals = { small: 0, medium: 0, large: 100 };
  const results = await Promise.all([
    ctx.post(ctx.cookie, body),
    ctx.post(ctx.cookie, body),
  ]);
  for (const r of results) assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(await results[0]!.json(), await results[1]!.json());
  const saved = await ctx.get(ctx.cookie);
  assert.equal(saved.characters[0]!.progression.crystals.large, 0);
  assert.equal(
    saved.characters[0]!.progression.skills.find((s) => s.catalogId === d.id)!
      .training,
    100,
  );
  const general = catalog.skills.find(
    (s) => !s.trained && !s.specialized && !s.seer,
  )!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "improve",
        request: {
          operationId: randomUUID(),
          characterId: c.id,
          expectedRevision: saved.characters[0]!.revision,
          kind: "skill",
          targetId: general.id,
          crystals: { small: 1, medium: 0, large: 0 },
        },
      })
    ).status,
    200,
  );
  let current = await ctx.get(ctx.cookie);
  const faculty = catalog.skills.find((s) => s.seer)!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "learn",
        request: {
          operationId: randomUUID(),
          characterId: c.id,
          expectedRevision: current.characters[0]!.revision,
          catalogId: faculty.id,
          crystals: { small: 5, medium: 0, large: 0 },
        },
      })
    ).status,
    400,
  );
  const table = catalog.archetypeTables.find((t) =>
      t.rows.some((r) => r.id === "foreteller"),
    )!,
    origin = catalog.socialOrigins.find(
      (o) => o.archetypeTableId === table.id,
    )!;
  let input = currentCreationInputSchema.parse({
    seed: "http-seer-qa",
    mode: "manual",
    name: "Foreteller QA",
    sex: origin.sex ?? "female",
    cityId: origin.cityId,
    socialOriginId: origin.id,
    archetypeId: "foreteller",
  });
  for (let n = 0; n < 20; n++) {
    const generated = generateCurrentCharacter(input, catalog);
    if (generated.status === "complete") break;
    const choices = structuredClone(input.choices);
    for (const r of generated.requests) {
      if (r.key.startsWith("archetype:") || r.key.startsWith("additional:"))
        choices.specializations[r.key] = "Disciplina " + r.key;
      else if (r.key === "originFaculties" || r.key === "archetypeFaculties")
        choices[r.key] = r.options
          .filter(
            (id) =>
              !choices.originFaculties.includes(id) &&
              !choices.archetypeFaculties.includes(id),
          )
          .slice(0, r.count);
      else if (r.key === "additionalSkills")
        choices.additionalSkills = r.options
          .filter((id) => !catalog.skills.find((s) => s.id === id)!.specialized)
          .slice(0, r.count);
    }
    input = { ...input, choices };
  }
  assert.equal(generateCurrentCharacter(input, catalog).status, "complete");
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "create",
        operationId: randomUUID(),
        input,
      })
    ).status,
    200,
  );
  current = await ctx.get(ctx.cookie);
  let seer = current.characters.at(-1)!;
  assert.equal(seer.progression.isSeer, true);
  // Extra test crystals exist only in this isolated fixture, after checking canonical creation.
  assert.equal(seer.progression.crystals.small, 10);
  seer.progression.crystals.large = 200;
  await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(current)},revision=${current.revision} WHERE id=${current.id}`;
  const unlearned = catalog.skills.find(
    (s) =>
      s.seer &&
      !seer.progression.skills.some(
        (known) => known.catalogId === s.id && known.training > 0,
      ),
  )!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "learn",
        request: {
          operationId: randomUUID(),
          characterId: seer.id,
          expectedRevision: seer.revision,
          catalogId: unlearned.id,
          crystals: { small: 0, medium: 0, large: 100 },
        },
      })
    ).status,
    200,
  );
  current = await ctx.get(ctx.cookie);
  seer = current.characters.at(-1)!;
  assert.equal(
    seer.progression.skills.find((s) => s.catalogId === unlearned.id)!.training,
    100,
  );
  const specialized = catalog.skills.find((s) => s.specialized && !s.seer)!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "learn",
        request: {
          operationId: randomUUID(),
          characterId: seer.id,
          expectedRevision: seer.revision,
          catalogId: specialized.id,
          specialization: "  Historia Ántigua ",
          crystals: { small: 0, medium: 0, large: 100 },
        },
      })
    ).status,
    200,
  );
  current = await ctx.get(ctx.cookie);
  seer = current.characters.at(-1)!;
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        action: "learn",
        request: {
          operationId: randomUUID(),
          characterId: seer.id,
          expectedRevision: seer.revision,
          catalogId: specialized.id,
          specialization: "historia antigua",
          crystals: { small: 5, medium: 0, large: 0 },
        },
      })
    ).status,
    400,
  );
  assert.deepEqual(await ctx.get(ctx.cookie), current);
  console.log(
    "Aprendizaje HTTP: catálogo, imposible sin consumo, idempotencia, general ausente, Foreteller/Seer, no Seer rechazado y especializaciones normalizadas correctos.",
  );
}
