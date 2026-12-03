import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import { watchmanPlaytestFixture } from "../packages/engine/tests/helpers/playtest-character.ts";
import { playtestEquipmentCatalog as catalog } from "../packages/fixtures/src/playtest-equipment.ts";
export async function testPlaytestCommerceHttp(ctx: {
  cookie: string;
  foreign: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const owner = await ctx.get(ctx.cookie),
    p = watchmanPlaytestFixture(),
    c = p.characters[0]!;
  p.id = owner.id;
  c.ownerId = owner.id;
  c.goldTokens = 150;
  c.equipment = { mainHand: null, offHand: null, armor: null };
  c.progression.skills = [];
  await ctx.sql`UPDATE playtest_profiles SET state=${ctx.sql.json(p)},revision=${p.revision} WHERE id=${p.id}`;
  const request = {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      catalogId: "daga",
      catalogVersion: catalog[0]!.version,
      quantity: 1,
    },
    body = { action: "purchase", request };
  assert.equal((await ctx.post(ctx.foreign, body)).status, 400);
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        ...body,
        request: { ...request, unitPrice: 0 },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await ctx.post(ctx.cookie, {
        ...body,
        request: {
          ...request,
          catalogId: catalog.find((i) => i.kind === "possession")!.id,
        },
      })
    ).status,
    400,
  );
  assert.deepEqual(await ctx.get(ctx.cookie), p);
  const repeated = await Promise.all([
    ctx.post(ctx.cookie, body),
    ctx.post(ctx.cookie, body),
  ]);
  for (const r of repeated) assert.equal(r.status, 200, await r.clone().text());
  assert.deepEqual(await repeated[0]!.json(), await repeated[1]!.json());
  let saved = await ctx.get(ctx.cookie),
    char = saved.characters[0]!;
  assert.equal(char.goldTokens, 135);
  assert.equal(char.inventory.filter((i) => i.source === "purchase").length, 1);
  const race = await Promise.all(
    [1, 2].map(() =>
      ctx.post(ctx.cookie, {
        ...body,
        request: {
          ...request,
          operationId: randomUUID(),
          expectedRevision: char.revision,
        },
      }),
    ),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  saved = await ctx.get(ctx.cookie);
  char = saved.characters[0]!;
  assert.equal(char.goldTokens, 120);
  const item = char.inventory.find((i) => i.source === "purchase")!,
    sale = {
      action: "sale",
      request: {
        operationId: randomUUID(),
        characterId: c.id,
        expectedRevision: char.revision,
        itemId: item.id,
        catalogVersion: request.catalogVersion,
        quantity: 1,
      },
    };
  const sales = await Promise.all([
    ctx.post(ctx.cookie, sale),
    ctx.post(ctx.cookie, sale),
  ]);
  for (const r of sales) assert.equal(r.status, 200);
  assert.deepEqual(await sales[0]!.json(), await sales[1]!.json());
  saved = await ctx.get(ctx.cookie);
  assert.equal(saved.characters[0]!.goldTokens, 127);
  assert.ok(!saved.characters[0]!.inventory.some((i) => i.id === item.id));
  console.log(
    "Comercio HTTP: precio servidor, propiedad, concurrencia, compra/venta idempotentes y saldo persistido correctos.",
  );
}
