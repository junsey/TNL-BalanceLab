import { z } from "zod";
import { classifyCurrent, skillCapacity } from "./current-rules.ts";
import { rollPercentile } from "./dice.ts";
import type { Rng } from "./rng.ts";

const severitySchema = z.enum(["mild", "grave", "extreme"]);
/** CORE05: event magnitude is an explicit input, never generated from an invented table. */
export function psychologicalDamage(
  natural: number,
  capacity: number,
  severity: z.infer<typeof severitySchema>,
  amount: number,
) {
  severitySchema.parse(severity);
  z.number().int().nonnegative().safe().parse(amount);
  const grade = classifyCurrent(natural, capacity);
  const success = grade !== "miss" && grade !== "fumble";
  const avoided =
    grade === "critical" ||
    grade === "quarter" ||
    (severity === "mild" && success) ||
    (severity === "grave" && grade === "half");
  const damage = avoided ? 0 : success ? Math.floor(amount / 2) : amount;
  return {
    natural,
    capacity,
    severity,
    amount,
    grade,
    damage,
    unresolved: grade === "fumble" ? ["fumble-consequences"] : [],
  };
}
export function resolvePsychologicalEvent(
  input: {
    will: number;
    templeTraining: number;
    mentalHealth: number;
    severity: z.infer<typeof severitySchema>;
    amount: number;
  },
  rng: Rng,
) {
  z.number().int().safe().parse(input.mentalHealth);
  const capacity = skillCapacity(input.will, input.templeTraining);
  const roll = rollPercentile(rng);
  const result = psychologicalDamage(
    roll.roll,
    capacity,
    input.severity,
    input.amount,
  );
  const mentalHealth = z
    .number()
    .int()
    .safe()
    .parse(input.mentalHealth - result.damage);
  return {
    ...result,
    before: input.mentalHealth,
    mentalHealth,
    controlLost: mentalHealth <= 0,
    rng: roll.rng,
  };
}
