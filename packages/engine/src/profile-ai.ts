import {
  equippedAttacks,
  previewAttack,
  legalDefenses,
  describeDefense,
  usesDaggerPair,
  attackVigorCost,
} from "./attack.ts";
import {
  isPlayerTeam,
  canSee,
  tacticalDistance,
  type TacticalState,
  type getLegalActions,
} from "./tactical.ts";
import { canonicalJson } from "./state.ts";
import { parseDice } from "./dice.ts";
import { compareResistanceAttack } from "./resistance.ts";
import { resolveWeaponAttackProfile } from "./attack-profiles.ts";
import { socialCombatCapacity } from "./active-preparations.ts";
import type { TacticalProfile } from "./profiles.ts";

export { vigorAIVersion } from "./profiles.ts";
type Action = ReturnType<typeof getLegalActions>[number];
export function expectedDamageExpression(expression: string) {
  if (!expression.includes("d")) return Number(expression);
  const d = parseDice(expression);
  return (d.count * (d.sides + 1)) / 2 + d.modifier;
}
/** Heuristic expectation, not a damage rule. Enumerates natural d100 and estimates legal defenses. */
export function expectedProfileAttack(
  state: TacticalState,
  actorId: string,
  action: Extract<Action, { kind: "attack" }>,
) {
  const actor = state.actors.find((a) => a.fighter.id === actorId)!,
    target = state.actors.find((a) => a.fighter.id === action.target)!;
  const held = equippedAttacks(actor.fighter),
    entry = held.find((w) => w.weaponId === action.weaponId);
  if (!entry) return 0;
  const models = usesDaggerPair(actor.fighter)
    ? held.map((w) => w.item.model)
    : [entry.item.model];
  let result = 0;
  for (const model of models) {
    const p = previewAttack(
      actor.fighter,
      target.fighter,
      state.setup.rules,
      model,
      false,
      action.profile,
    );
    if (!p?.resistance) continue;
    const profile = action.profile
      ? resolveWeaponAttackProfile(model, action.profile)
      : null;
    const damage = (grade: string) =>
      expectedDamageExpression(profile?.damage ?? model.damage) +
      (["half", "quarter", "critical"].includes(grade)
        ? expectedDamageExpression(
            grade === "half"
              ? (profile?.halfExtra ?? model.halfExtra)
              : (profile?.quarterExtra ?? model.quarterExtra),
          )
        : 0);
    const defenses = legalDefenses(
      target.fighter,
      p.resistance,
      state.setup.rules,
    );
    const reduction = p.armor.reduction;
    for (let natural = 1; natural <= 100; natural++) {
      const check = compareResistanceAttack(p.resistance, natural);
      if (["miss", "fumble"].includes(check.initial.grade)) continue;
      const raw = damage(check.initial.grade);
      let dealt = Math.max(0, raw - reduction);
      if (defenses.includes("dodge")) {
        const capacity =
          describeDefense(target.fighter, "dodge", state.setup.rules).target ??
          0;
        const chance = Math.min(
          0.99,
          Math.max(
            0.01,
            (capacity + (target.preparation?.guardUntil ? 10.5 : 0)) / 100,
          ),
        );
        dealt = Math.min(dealt, Math.max(0, raw - reduction) * (1 - chance));
      }
      if (defenses.includes("parry")) {
        const capacity =
          describeDefense(target.fighter, "parry", state.setup.rules).target ??
          0;
        const chance = Math.min(
          0.99,
          Math.max(
            0.01,
            (capacity + (target.preparation?.guardUntil ? 10.5 : 0)) / 100,
          ),
        );
        const weapon = equippedAttacks(target.fighter)[0]?.item.model;
        dealt = Math.min(
          dealt,
          (1 - chance) * Math.max(0, raw - reduction) +
            chance *
              Math.max(0, raw - (weapon?.parryCapacity ?? 0) - reduction),
        );
      }
      if (defenses.includes("block")) {
        const shield = target.preparation?.guardUntil
          ? compareResistanceAttack(
              { ...p.resistance, shieldBonus: p.resistance.shieldBonus + 10 },
              natural,
            ).withShield
          : check.withShield;
        const blocked = ["miss", "fumble"].includes(shield.grade)
          ? 0
          : Math.max(
              0,
              damage(shield.grade) -
                (target.fighter.shield?.model.absorption ?? 0) -
                reduction,
            );
        dealt = Math.min(dealt, blocked);
      }
      result += dealt / 100;
    }
  }
  return result;
}

export function bestProfileActions(
  state: TacticalState,
  id: string,
  actions: readonly Action[],
  profile: TacticalProfile,
) {
  const actor = state.actors.find((a) => a.fighter.id === id)!;
  const f = actor.fighter;
  const enemies = state.actors.filter(
    (a) =>
      a.fighter.health > 0 &&
      isPlayerTeam(state.setup, id) !==
        isPlayerTeam(state.setup, a.fighter.id) &&
      canSee(state, actor.zone, a.zone),
  );
  const near = enemies.filter((a) => a.zone === actor.zone);
  const pressure = near.filter((a) => a.major && !a.ended).length;
  const missing = f.vigorMax - f.vigor;
  const held = equippedAttacks(f);
  const intenseCost = Math.max(
    1,
    ...held.map((w) => attackVigorCost(w.item.model)),
  );
  const gain = Math.min(2, missing);
  const recovery = gain * (f.vigor < intenseCost ? 0.8 : 0.12);
  const scarcity = 1 - f.vigor / Math.max(1, f.vigorMax);
  const score = (a: Action): number => {
    if (a.kind === "technology") {
      if (a.mode === "activate") return near.length ? 2 : 0.2;
      if (a.mode === "deactivate")
        return f.technology?.remaining === 0 ? 0 : -10;
      if (a.mode === "projection")
        return state.actors
          .filter(
            (t) =>
              t.zone === actor.zone &&
              t.fighter.id !== id &&
              t.fighter.health > 0,
          )
          .reduce(
            (v, t) =>
              v + (enemies.some((e) => e.fighter.id === t.fighter.id) ? 3 : -5),
            0,
          );
      return enemies.some((e) => e.fighter.id === a.target) ? 2.5 : -10;
    }
    if (a.kind === "defend") {
      const rank = profile.defenses.indexOf(a.defense);
      return 1000 - (rank < 0 ? 10 : rank);
    }
    if (a.kind === "opportunity") {
      if (!a.accept) return profile.takeOpportunity ? -1 : 1000;
      if (!profile.takeOpportunity) return -2;
      const target =
        state.counter?.target ??
        state.opportunities?.continuation?.action.actor;
      if (!target) return -2;
      const weaponId = state.counter?.weaponId;
      const model = held.find((w) => w.weaponId === weaponId)?.item.model;
      return (
        1000 +
        expectedProfileAttack(state, id, {
          kind: "attack",
          actor: id,
          target,
          ...(weaponId && { weaponId }),
          ...(a.profile && { profile: a.profile }),
        }) -
        (model ? attackVigorCost(model, a.profile) : 0) *
          (0.18 + scarcity * 0.5)
      );
    }
    if (a.kind === "standUp") return 100;
    if (a.kind === "flee")
      return profile.fleeAt !== null &&
        f.health * 100 <= profile.fleeAt * f.healthMax
        ? 100
        : -100;
    if (a.kind === "attack") {
      const entry = held.find((w) => w.weaponId === a.weaponId);
      const target = enemies.find((e) => e.fighter.id === a.target)!;
      const known =
        !profile.directives ||
        profile.directives.observedActors.includes(target.fighter.id);
      const preference =
        profile.objective === "lowestHealth" && known
          ? (1 - target.fighter.health / target.fighter.healthMax) * 0.1
          : -tacticalDistance(state, actor.zone, target.zone) * 0.05;
      const cost = entry ? attackVigorCost(entry.item.model, a.profile) : 0;
      return (
        expectedProfileAttack(state, id, a) -
        cost * (0.18 + scarcity * 0.5) +
        0.2 +
        preference
      );
    }
    if (a.kind === "breathe")
      return actor.major && f.vigor < intenseCost && f.vigor + 1 >= intenseCost
        ? 2.5
        : 0.7;
    if (a.kind === "guard")
      return (
        recovery +
        (pressure && missing > 0 ? 0.25 : 0) +
        (f.health < f.healthMax * 0.3 && pressure ? 0.4 : 0) -
        0.1
      );
    if (a.kind === "aim")
      return held.some((w) => w.item.model.throwable) &&
        enemies.some((e) => tacticalDistance(state, actor.zone, e.zone) <= 1)
        ? recovery + 0.3
        : -20;
    if (a.kind === "feint") {
      const target = enemies.find((e) => e.fighter.id === a.target)!;
      const offense = socialCombatCapacity(f, "deception") ?? 0,
        defense = socialCombatCapacity(target.fighter, "intuition") ?? 0;
      const chance = Math.max(
        0.1,
        Math.min(0.9, 0.5 + (offense - defense) / 200),
      );
      return recovery + (target.fighter.vigor > 0 ? chance * 0.6 : 0) - 0.2;
    }
    if (a.kind === "recover")
      return missing > 2 && f.vigor < intenseCost ? 0.9 : -10;
    if (a.kind === "creatureRecover") return missing > 0 ? 2 : -10;
    if (a.kind === "move" || a.kind === "run" || a.kind === "sneak") {
      if (!enemies.length) return -10;
      const before = Math.min(
          ...enemies.map((e) => tacticalDistance(state, actor.zone, e.zone)),
        ),
        after = Math.min(
          ...enemies.map((e) => tacticalDistance(state, a.zone, e.zone)),
        );
      return before > after ? 1.2 + (a.kind === "move" ? 0.1 : 0) : -10;
    }
    if (a.kind === "weaponControl") {
      if (a.operation === "powerOff" && f.energy?.remaining === 0) return 3;
      if (
        a.operation === "powerOn" &&
        actor.major &&
        near.length &&
        f.vigor >= 3
      )
        return 4;
      return -10;
    }
    if (a.kind === "throwWeapon")
      return enemies.some(
        (e) => e.fighter.id === a.target && e.zone !== actor.zone,
      )
        ? 1.4
        : -1;
    if (a.kind === "inject")
      return a.item === "stamina" && missing >= 3
        ? 3
        : a.item === "medical" && f.health < f.healthMax / 2
          ? 3
          : -10;
    if (a.kind === "prepareReactive") return near.length ? -2 : 0.1;
    if (a.kind === "end") return -5;
    return -4;
  };
  const scored = actions.map((action) => ({
    action,
    score:
      score(action) +
      (profile.style === "raider"
        ? action.kind === "feint"
          ? 0.8
          : action.kind === "attack" && action.profile === "contained"
            ? 0.3
            : 0
        : profile.style === "spearman"
          ? action.kind === "guard"
            ? 0.6
            : action.kind === "prepareReactive"
              ? 1.3
              : 0
          : profile.style === "brute" &&
              action.kind === "sweep" &&
              near.length > 1
            ? 8
            : 0),
  }));
  const best = Math.max(...scored.map((a) => a.score));
  return scored
    .filter((a) => Math.abs(a.score - best) < 1e-9)
    .map((a) => a.action)
    .sort((a, b) => (canonicalJson(a) < canonicalJson(b) ? -1 : 1));
}
