import { weapons } from "./index.ts";
import {
  weapon,
  attackProfileVersion,
  profileCatalogVersion,
} from "../../schemas/src/index.ts";

const containedDamage: Readonly<Record<string, string>> = {
  daga: "1",
  "espada-corta": "1d4",
  "espada-ancha": "1d4",
  hacha: "1d6",
  espadon: "1d8",
  lanza: "1d6",
  "diskos-off": "1d8",
};
const vigor = { light: 1, medium: 2, heavy: 3 } as const;
/** New-series adapters only. The historical exported weapons remain byte-for-byte unchanged. */
export const profiledWeapons = weapons.map((model) => {
  const powered = model.id === "diskos-on";
  const contained = containedDamage[model.id];
  if (!powered && !contained)
    throw new RangeError(`Faltan valores aprobados: ${model.id}`);
  return weapon.parse({
    ...model,
    revision: model.revision + 1,
    attackProfiles: {
      version: attackProfileVersion,
      catalogVersion: profileCatalogVersion,
      physicalWeaponId: powered ? "diskos-off" : model.id,
      mode: powered ? "powered" : "physical",
      profiles: [
        ...(!powered
          ? [
              {
                id: "contained",
                label: "Contenido",
                damage: contained,
                halfExtra: "1",
                quarterExtra: "2",
                vigorCost: 0,
                energyCost: 0,
                offensiveEffects: false,
                statuses: false,
                criticalInjuries: false,
              },
            ]
          : []),
        {
          id: powered ? "special" : "precise",
          label: powered ? "Especial encendido" : "Preciso",
          damage: model.damage,
          halfExtra: model.halfExtra,
          quarterExtra: model.quarterExtra,
          vigorCost: model.vigorCost ?? vigor[model.category],
          energyCost: model.energyPerAttack,
          offensiveEffects: true,
          statuses: true,
          criticalInjuries: true,
        },
      ],
    },
  });
});
export const weaponProfileInventory = {
  version: profileCatalogVersion,
  physicalWeapons: [
    ...new Set(profiledWeapons.map((w) => w.attackProfiles!.physicalWeaponId)),
  ],
  adapters: profiledWeapons.map((w) => ({
    id: w.id,
    mode: w.attackProfiles!.mode,
    profiles: w.attackProfiles!.profiles.map((p) => p.id),
  })),
  missingValues: [] as string[],
};
