import { z } from "zod";
import { aiDirectives } from "./ai-directives.ts";
const priorities = z.enum([
  "flee",
  "breathe",
  "attack",
  "approach",
  "recover",
  "stabilize",
  "prepareAttack",
  "powerOn",
  "extend",
  "end",
]);
const defense = z.enum(["none", "dodge", "parry", "block"]);
const percent = z.number().int().min(0).max(100);
export const vigorAIVersion = "combat-ai-vigor-v1";
export const tacticalProfile = z.strictObject({
  style: z.enum(["raider", "spearman", "brute"]).optional(),
  heuristicVersion: z.literal(vigorAIVersion).optional(),
  directives: aiDirectives.optional(),
  priorities: z
    .array(priorities)
    .max(priorities.options.length)
    .refine((items) => new Set(items).size === items.length),
  defenses: z
    .array(defense)
    .max(4)
    .refine((items) => new Set(items).size === items.length),
  objective: z.enum(["nearest", "lowestHealth"]),
  recoverAt: z.number().int().nonnegative(),
  fleeAt: percent.nullable(),
  takeOpportunity: z.boolean(),
});
export type TacticalProfile = z.infer<typeof tacticalProfile>;
export const standardProfile: TacticalProfile = {
  priorities: ["flee", "breathe", "attack", "approach", "recover", "end"],
  defenses: ["block", "parry", "dodge", "none"],
  objective: "nearest",
  recoverAt: 2,
  fleeAt: null,
  takeOpportunity: true,
};
