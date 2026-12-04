import { currentCombatFixture } from "./current-combat.ts";
import { vigorAIVersion } from "../../engine/src/profiles.ts";
import { currentCreatureCatalog } from "./coliseum.ts";
import { weapons, armors } from "./index.ts";
import { profiledWeapons } from "./weapon-attack-profiles.ts";
import {
  profileCombatVersion,
  activePreparationVersion,
} from "../../schemas/src/attack-profiles.ts";
import { applyLabLoadout, currentLoadout } from "../../engine/src/loadout.ts";
/** Approved human stats; different versions are the only rule change between paired series. */
export function profileCombatFixture(
  seed: string,
  options: {
    series: "baseline" | "vigor";
    weapon?: string;
    twoDaggers?: boolean;
    armor?: string | null;
    rangedFixture?: boolean;
    targetCreature?: string;
  },
) {
  const setup = currentCombatFixture(seed);
  const models = options.series === "vigor" ? profiledWeapons : weapons;
  setup.roundLimit = 40;
  setup.disabled.opportunities = false;
  setup.maneuvers = {
    version: 1,
    sneakVigor: 1,
    kickVigor: 1,
    sweepSurcharge: 1,
  };
  if (options.series === "vigor") {
    setup.rules.attackProfilesVersion = profileCombatVersion;
    setup.rules.preparationsVersion = activePreparationVersion;
    setup.rules.vigorAIVersion = vigorAIVersion;
  }
  for (const p of setup.participants) {
    p.fighter = applyLabLoadout(
      p.fighter,
      {
        ...currentLoadout(p.fighter),
        primary: options.weapon ?? "daga",
        reserve: options.twoDaggers ? "daga" : null,
        right: "weapon",
        left: options.twoDaggers
          ? "reserve"
          : ["espadon", "lanza", "diskos-off", "diskos-on"].includes(
                options.weapon ?? "",
              )
            ? "weapon"
            : null,
        armor: options.armor ?? null,
        twoDaggers: options.twoDaggers ?? false,
        keepShield: false,
      },
      { weapons: models, armors },
    );
    p.fighter.actorType = "human";
    if (options.weapon === "diskos-off") {
      p.fighter.weapon.model = models.find((w) => w.id === "diskos-on")!;
      p.fighter.energy = {
        capacity: 10,
        remaining: 10,
        perRound: 0,
        betweenEncounters: 0,
        mode: "off",
        fallback: models.find((w) => w.id === "diskos-off")!,
        extended: false,
        controls: {
          powerOn: { action: "minor", vigor: 0, energy: 0 },
          powerOff: { action: "minor", vigor: 0, energy: 0 },
          extend: { action: "minor", vigor: 0, energy: 0 },
          retract: { action: "minor", vigor: 0, energy: 0 },
        },
      };
    }
    p.zone = "0,0";
    if (options.rangedFixture)
      p.fighter.weapon.model = { ...p.fighter.weapon.model, throwable: true };
  }
  if (options.targetCreature) {
    const preset = currentCreatureCatalog.find(
      (p) => p.id === options.targetCreature && !p.pending.length,
    );
    if (!preset) throw new RangeError("Criatura de ensayo no disponible");
    setup.participants[1] = {
      fighter: preset.instantiate(seed + ":target", "creature-target").fighter,
      zone: "0,0",
    };
  }
  return setup;
}
