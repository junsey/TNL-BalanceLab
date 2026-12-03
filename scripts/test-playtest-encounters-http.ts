import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type postgres from "postgres";
import type { PlaytestProfile } from "../packages/engine/src/playtest-profile.ts";
import {
  restoreTacticalEncounter,
  getLegalActions,
} from "../packages/engine/src/tactical.ts";
import { stateHash } from "../packages/engine/src/state.ts";

export async function testPlaytestEncountersHttp(context: {
  first: string;
  second: string;
  sql: postgres.Sql;
  get: (cookie: string) => Promise<PlaytestProfile>;
  post: (cookie: string, body: unknown) => Promise<Response>;
}) {
  const { first, second, sql, get, post } = context;
  let p = await get(first);
  const c = p.characters.find((c) => c.id === p.activeCharacterId)!;
  // Explicit isolated HTTP fixture: a loaned dagger, with no grant of training,
  // crystals or equipment to production characters. No client API can mint it.
  const itemId = randomUUID();
  c.inventory.push({
    id: itemId,
    catalogId: "daga",
    label: "Daga de ensayo HTTP",
    kind: "weapon",
    quantity: 1,
    initialQuantity: 1,
    source: "bench",
    durability: null,
    durabilityMax: null,
    energy: null,
    energyMax: null,
  });
  c.equipment.mainHand = itemId;
  c.equipment.offHand = null;
  c.revision++;
  p.revision++;
  await sql`UPDATE playtest_profiles SET state=${sql.json(p)},revision=${p.revision} WHERE id=${p.id}`;
  const remove = {
    action: "equip",
    request: {
      operationId: randomUUID(),
      characterId: c.id,
      expectedRevision: c.revision,
      itemId: null,
      slot: "mainHand",
    },
  };
  assert.equal((await post(second, remove)).status, 400);
  const gear = await Promise.all([post(first, remove), post(first, remove)]);
  for (const response of gear) assert.equal(response.status, 200);
  assert.deepEqual(await gear[0]!.json(), await gear[1]!.json());
  p = await get(first);
  const afterRemove = p.characters.find((x) => x.id === c.id)!;
  assert.equal(afterRemove.equipment.mainHand, null);
  assert.equal(
    (
      await post(first, {
        action: "equip",
        request: {
          ...remove.request,
          operationId: randomUUID(),
          expectedRevision: afterRemove.revision,
          itemId,
        },
      })
    ).status,
    200,
  );
  p = await get(first);
  assert.equal(
    p.characters.find((x) => x.id === c.id)!.equipment.mainHand,
    itemId,
  );
  const beforeShop = structuredClone(p);
  assert.equal(
    (await post(first, { action: "buy", catalogId: "daga", quantity: 1 }))
      .status,
    400,
  );
  assert.deepEqual(await get(first), beforeShop);
  const blocked = {
    action: "start",
    request: {
      operationId: randomUUID(),
      expectedRevision: p.revision,
      kind: "coliseum",
      level: 2,
    },
  };
  assert.equal((await post(first, blocked)).status, 400);
  const start = {
    action: "start",
    request: {
      operationId: randomUUID(),
      expectedRevision: p.revision,
      kind: "random",
      level: null,
    },
  };
  const duplicates = await Promise.all([
    post(first, start),
    post(first, start),
  ]);
  for (const response of duplicates)
    assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(await duplicates[0]!.json(), await duplicates[1]!.json());
  p = await get(first);
  let e = p.encounters.find((e) => e.id === p.activeEncounterId)!;
  assert.ok(e);
  const loaded = await get(first);
  assert.equal(
    stateHash(loaded.encounters.find((x) => x.id === e.id)!.state),
    stateHash(e.state),
  );
  for (const body of [
    {
      ...start,
      request: {
        ...start.request,
        operationId: randomUUID(),
        expectedRevision: p.revision,
      },
    },
    {
      action: "select",
      characterId: p.characters[1]!.id,
      expectedRevision: p.revision,
    },
    {
      action: "equip",
      request: {
        ...remove.request,
        operationId: randomUUID(),
        expectedRevision: p.characters.find((x) => x.id === c.id)!.revision,
      },
    },
    {
      action: "improve",
      request: {
        operationId: randomUUID(),
        characterId: c.id,
        expectedRevision: c.revision,
        kind: "skill",
        targetId: c.progression.skills.find((s) => !s.trained && !s.seer)!.id,
        crystals: { small: 1, medium: 0, large: 0 },
      },
    },
  ])
    assert.equal((await post(first, body)).status, 409);
  const state = restoreTacticalEncounter(e.state),
    legal = getLegalActions(state, state.setup.player);
  assert.ok(legal.length);
  const chosen = legal.find((a) => a.kind === "end") ?? legal[0]!;
  const act = {
    action: "act",
    request: {
      operationId: randomUUID(),
      encounterId: e.id,
      expectedRevision: e.revision,
      action: chosen,
    },
  };
  assert.equal((await post(second, act)).status, 400);
  const enemy = state.actors.find((a) => a.fighter.id !== state.setup.player)!
    .fighter.id;
  assert.equal(
    (
      await post(first, {
        ...act,
        request: {
          ...act.request,
          operationId: randomUUID(),
          action: { ...chosen, actor: enemy },
        },
      })
    ).status,
    400,
  );
  const actions = await Promise.all([post(first, act), post(first, act)]);
  for (const response of actions)
    assert.equal(response.status, 200, await response.clone().text());
  assert.deepEqual(await actions[0]!.json(), await actions[1]!.json());
  p = await get(first);
  e = p.encounters.find((x) => x.id === e.id)!;
  if (!e.finalizedAt) {
    assert.equal(
      (
        await post(first, {
          ...act,
          request: { ...act.request, operationId: randomUUID() },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await post(first, {
          action: "abandon",
          request: {
            operationId: randomUUID(),
            encounterId: e.id,
            expectedRevision: e.revision,
            confirmed: false,
          },
        })
      ).status,
      400,
    );
    const abandon = {
      action: "abandon",
      request: {
        operationId: randomUUID(),
        encounterId: e.id,
        expectedRevision: e.revision,
        confirmed: true,
      },
    };
    const a = await post(first, abandon),
      b = await post(first, abandon);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.deepEqual(await a.json(), await b.json());
  }
  const final = await get(first),
    done = final.encounters.find((x) => x.id === e.id)!;
  assert.equal(final.activeEncounterId, null);
  assert.ok(done.finalizedAt && done.restoredAt && done.finalSnapshot);
  assert.equal(done.createdAt, e.createdAt);
  assert.deepEqual(done.initialSnapshot, e.initialSnapshot);
  assert.equal(
    final.characters.find((x) => x.id === c.id)!.goldTokens,
    c.goldTokens,
  );
  assert.deepEqual(
    final.characters.find((x) => x.id === c.id)!.progression.crystals,
    c.progression.crystals,
  );
  assert.deepEqual(
    final.characters.find((x) => x.id === c.id)!.completedLevels,
    [],
  );
  console.log(
    "Encuentros HTTP: inicio/acción/abandono idempotentes, reanudación, propiedad, control exclusivo del PJ y bloqueos verificados.",
  );
}
