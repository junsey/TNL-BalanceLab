import { rollPercentile } from "./dice.ts";
import { classifyCurrent } from "./current-rules.ts";
import type { Rng } from "./rng.ts";

/** CORE01: higher Capacity first; equal Capacity goes to the initiator. */
export function resolveOpposedTest(
  initiator: { id: string; capacity: number },
  defender: { id: string; capacity: number },
  rng: Rng,
) {
  for (const actor of [initiator, defender])
    if (!Number.isSafeInteger(actor.capacity) || actor.capacity < 0)
      throw new RangeError("Capacidad enfrentada inválida");
  const order =
    initiator.capacity >= defender.capacity
      ? [initiator, defender]
      : [defender, initiator];
  const first = order[0]!,
    second = order[1]!;
  const one = rollPercentile(rng);
  const firstSuccess = !["miss", "fumble"].includes(
    classifyCurrent(one.roll, first.capacity),
  );
  const rolls = [
    {
      actor: first.id,
      capacity: first.capacity,
      roll: one.roll,
      success: firstSuccess,
    },
  ];
  if (one.roll === 1 || one.roll === 100)
    return {
      winner: one.roll === 1 ? first.id : second.id,
      rolls,
      rng: one.rng,
    };
  const two = rollPercentile(one.rng);
  const secondSuccess = !["miss", "fumble"].includes(
    classifyCurrent(two.roll, second.capacity),
  );
  rolls.push({
    actor: second.id,
    capacity: second.capacity,
    roll: two.roll,
    success: secondSuccess,
  });
  const winner =
    two.roll === 1
      ? second.id
      : two.roll === 100
        ? first.id
        : secondSuccess && (!firstSuccess || two.roll < one.roll)
          ? second.id
          : firstSuccess
            ? first.id
            : null;
  return { winner, rolls, rng: two.rng };
}
