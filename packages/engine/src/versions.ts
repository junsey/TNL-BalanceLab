import { z } from "zod";
import { rngVersion } from "./rng.ts";
import { profileEngineVersion } from "./attack-profiles.ts";
import { preparationEngineVersion } from "../../schemas/src/attack-profiles.ts";
import type { TacticalSetup } from "./tactical.ts";
import {
  currentRulesVersion,
  currentEngineVersion,
  currentCalculationVersion,
  currentModelOmissions,
} from "./current-rules.ts";

export const metricsVersion = "combat-metrics-v2";
export const vigorMetricsVersion = "combat-vigor-metrics-v1";
export const reportVersionsSchema = z.strictObject({
  schemaVersion: z.literal(2),
  engineVersion: z.string().min(1),
  rulesVersion: z.string().min(1),
  catalogVersion: z.string().min(1),
  rngVersion: z.string().min(1),
  metricsVersion: z.string().min(1),
  model: z.enum(["tactical", "passive-target"]),
  naturalOnePolicy: z.string().min(1),
});
export type ReportVersions = z.infer<typeof reportVersionsSchema>;

/** Metadata for the new model; historical setup interpretation remains unchanged. */
export function currentSimulationVersions(
  catalogVersion: string,
  model: ReportVersions["model"] = "tactical",
  omissions: string[] = [],
): ReportVersions {
  return reportVersionsSchema.parse({
    schemaVersion: 2,
    engineVersion: currentEngineVersion,
    rulesVersion:
      currentRulesVersion +
      (omissions.length ? "/omitted:" + [...omissions].sort().join(",") : ""),
    catalogVersion,
    rngVersion,
    metricsVersion,
    model,
    naturalOnePolicy: "CORE:alwaysCritical",
  });
}

export function simulationVersions(
  setup: TacticalSetup,
  engineVersion?: string,
): ReportVersions {
  if (setup.rules.calculationVersion === currentCalculationVersion) {
    const expectedEngine = setup.rules.preparationsVersion
      ? preparationEngineVersion
      : setup.rules.attackProfilesVersion
        ? profileEngineVersion
        : currentEngineVersion;
    if (engineVersion !== undefined && engineVersion !== expectedEngine)
      throw new RangeError("El motor del informe no corresponde a sus reglas");
    const versions = currentSimulationVersions(
      [
        ...new Set(
          setup.participants.flatMap((p) => [
            p.fighter.catalogVersion ?? "unversioned",
            ...(setup.rules.attackProfilesVersion
              ? [
                  p.fighter.weapon.model,
                  p.fighter.reserveWeapon?.model,
                  p.fighter.stowedDagger?.model,
                  p.fighter.energy?.fallback,
                ].flatMap((model) =>
                  model?.attackProfiles
                    ? [model.attackProfiles.catalogVersion]
                    : [],
                )
              : []),
          ]),
        ),
      ]
        .sort()
        .join("/"),
      "tactical",
      currentModelOmissions(setup.rules).map((module) => module.id),
    );
    return {
      ...versions,
      engineVersion: expectedEngine,
      ...(setup.rules.attackProfilesVersion && {
        metricsVersion: vigorMetricsVersion,
      }),
      rulesVersion:
        versions.rulesVersion +
        (setup.rules.technologyVersion
          ? "/technology:" + setup.rules.technologyVersion
          : "") +
        (setup.rules.opportunityTriggerVersion
          ? "/opportunities:" + setup.rules.opportunityTriggerVersion
          : "") +
        (setup.rules.vigorAIVersion
          ? "/ai:" + setup.rules.vigorAIVersion
          : "") +
        (setup.rules.preparationsVersion
          ? "/preparations:" + setup.rules.preparationsVersion
          : "") +
        (setup.rules.attackProfilesVersion
          ? "/profiles:" + setup.rules.attackProfilesVersion
          : "") +
        (setup.rules.weaponDomainPolicy
          ? "/weapons:" + setup.rules.weaponDomainPolicy
          : ""),
    };
  }
  return {
    schemaVersion: 2,
    engineVersion:
      engineVersion ??
      (setup.rules.statusEffectsVersion
        ? "0.14.0-bleeding"
        : setup.rules.combatVersion
          ? "0.13.0-grade-effects"
          : setup.rules.calculationVersion
            ? "0.7.0-core03-sheet"
            : "HISTORICO"),
    rulesVersion: [
      setup.rules.calculationVersion ?? "legacy-vulnerability",
      setup.rules.combatVersion ?? "legacy-actions",
      ...(setup.rules.gradeEffectsVersion
        ? [setup.rules.gradeEffectsVersion]
        : []),
      ...(setup.rules.statusEffectsVersion
        ? [setup.rules.statusEffectsVersion]
        : []),
    ].join("/"),
    catalogVersion: [
      ...new Set(
        setup.participants.map(
          (p) => p.fighter.catalogVersion ?? "unversioned",
        ),
      ),
    ]
      .sort()
      .join("/"),
    rngVersion,
    metricsVersion,
    model: "tactical",
    naturalOnePolicy: setup.rules.calculationVersion
      ? "BANCO_DE_PRUEBAS:requiresImpact"
      : "HISTORICO",
  };
}

export function sameReportVersions(a: ReportVersions, b: ReportVersions) {
  return (
    Object.keys(reportVersionsSchema.shape) as (keyof ReportVersions)[]
  ).every((key) => a[key] === b[key]);
}

export function versionWarnings(
  versions: readonly (ReportVersions | undefined)[],
) {
  if (!versions.length) return [];
  if (versions.every((v) => !v))
    return [
      "Datos históricos sin versiones completas: no certifican el balance actual.",
    ];
  const first = versions.find((v) => !!v)!;
  if (versions.some((v) => !v || !sameReportVersions(v, first)))
    return [
      "Las versiones de reglas, catálogo o métricas son incompatibles; consultá los resultados por separado.",
    ];
  if (
    first.metricsVersion.includes("unversioned") ||
    first.catalogVersion.includes("unversioned")
  )
    return [
      "Datos históricos sin versiones completas: no certifican el balance actual.",
    ];
  return [];
}
