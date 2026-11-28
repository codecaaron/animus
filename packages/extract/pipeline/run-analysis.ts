import { kitDescriptorDiagnostics } from './kit-descriptor';
import {
  collectSelectorAliasDiagnostics,
  effectiveLevel,
  knownDiagnosticCodes,
  surfaceManifestDiagnostics,
  systemLoadDiagnostics,
} from './manifest-diagnostics';
import {
  gatherProbeEvidence,
  type HostReadings,
  type ProbeEvidenceGatherer,
} from './probe-evidence';
import { checkCustomProperties } from './property-diagnostics';
import {
  unsupportedFeatures,
  withoutLoweredFeatures,
  type UnsupportedFeature,
} from './target-support';
import { applyUnitFallback } from './unit-fallback';

import type { FontPreloadEntry } from './core-options';
import type { AnalyzeProjectInputs, EngineApi } from './engine-adapter';
import type { HostAssetClassification } from './host-assets';
import type { HostLoadExpander } from './host-expansions';
import type { KitDescriptorRecord } from './kit-descriptor';
import type {
  DiagnosticLevels,
  ManifestDiagnostic,
} from './manifest-diagnostics';
import type { ProjectManifest } from './manifest-schema';
import type { ExtensionOrder } from './native-resolution';
import type { HostLightning } from './post-process-css';
import type { IngestionOpening } from './source-ingestion';
import type { SystemConfig } from './system-config';

export interface EmitterConfig {
  runtimeImport: string;
  cssModuleId: string;
  systemPropsModuleId?: string;
  shortClassPrefix?: string;
  slotProvenance?: boolean;
}

export interface ProjectAnalysisResult {
  manifest: ProjectManifest;
  manifestJson: string;
  fullManifestJson: () => string;
  globalCss: string;
  componentCss: string;
  inputs: AnalyzeProjectInputs;
  timings: {
    serializeMs: number;
    extractMs: number;
    parseMs: number;
    engine?: Record<string, number>;
    probeEvidenceMs: number;
  };
}

export interface AnalysisOptions {
  fileEntries: Array<{ path: string; source: string; hash?: string }>;
  packageMap: Record<string, string>;
  system: SystemConfig;
  emitter: EmitterConfig;
  pathAliasesJson: string | null;
  staticCssJson?: string | null;
  externalDirs?: string[];
  devMode: boolean;
  analysisContext?: AnalysisContext;
  rootDir?: string;
  assets?: HostAssetClassification;
  adapted?: ReadonlyMap<string, readonly string[]>;
  loadExpander?: HostLoadExpander;
  gitSkip?: Pick<HostReadings, 'skipped' | 'missing'>;
  extraDiagnostics?: import('./manifest-diagnostics').ManifestDiagnostic[];
  unitFallback?: (css: string) => string;
  kitDescriptors?: readonly KitDescriptorRecord[];
  targetSupport?: HostLightning;
}

type AnalysisContextWire = {
  [K in keyof Required<AnalysisContext>]: AnalysisContext[K];
};

export interface AnalysisContext {
  skippedSources?: string[];
  unbundledComputedImports?: boolean;
  packageDirs?: string[];
  linkedDirs?: string[];
  outputDirs?: string[];
  extensions?: ExtensionOrder;
  openings?: IngestionOpening[];
  systemModules?: string[];
  foreignPackages?: string[];
  configFiles?: string[];
  closedDynamicImports?: Array<{
    importer: string;
    enclosingFunction: string;
    targets: 'build-chunks';
  }>;
  fontPreloads?: FontPreloadEntry[];
  propOrder?: boolean;
  exclude?: readonly string[];
  unsupportedFeatures?: Record<string, UnsupportedFeature>;
}

type EmitterConfigWire = {
  runtime_import: string;
  css_module_id: string;
  system_props_module_id?: string;
  short_class_prefix?: string;
  slot_provenance?: boolean;
};

export function buildAnalysisInputs(
  opts: AnalysisOptions
): AnalyzeProjectInputs {
  const emitterConfig: EmitterConfigWire = {
    runtime_import: opts.emitter.runtimeImport,
    css_module_id: opts.emitter.cssModuleId,
  };
  if (opts.emitter.systemPropsModuleId) {
    emitterConfig.system_props_module_id = opts.emitter.systemPropsModuleId;
  }
  if (opts.emitter.shortClassPrefix) {
    emitterConfig.short_class_prefix = opts.emitter.shortClassPrefix;
  }
  if (opts.emitter.slotProvenance) {
    emitterConfig.slot_provenance = true;
  }
  const inputs: AnalyzeProjectInputs = {
    filesJson: JSON.stringify(opts.fileEntries),
    scalesJson: opts.system.scalesJson,
    variableMapJson: opts.system.variableMapJson,
    contextualVarsJson: opts.system.contextualVarsJson,
    propConfigJson: opts.system.propConfigJson,
    groupRegistryJson: opts.system.groupRegistryJson,
    packageResolutionJson: JSON.stringify(opts.packageMap),
    devMode: opts.devMode,
    emitterConfigJson: JSON.stringify(emitterConfig),
    selectorAliasesJson: opts.system.selectorAliasesJson,
    globalStyleBlocksJson: opts.system.globalStyleBlocksJson,
    pathAliasesJson: opts.pathAliasesJson,
    keyframesJson: opts.system.keyframesJson,
    staticCssJson: opts.staticCssJson ?? null,
    conditionAliasesJson: opts.system.conditionAliasesJson ?? null,
    transformSourcesJson: opts.system.transformSourcesJson ?? null,
    transformProvenanceJson: opts.system.transformProvenanceJson ?? null,
    externalDirsJson:
      opts.externalDirs?.length && hasSourceThemeManifests(opts.system)
        ? JSON.stringify(opts.externalDirs)
        : null,
  };
  if (opts.system.declarationScalesJson) {
    inputs.declarationScalesJson = opts.system.declarationScalesJson;
  }
  if (opts.system.generatedNamesJson) {
    inputs.generatedNamesJson = opts.system.generatedNamesJson;
  }
  if (opts.system.propertyRecordsJson) {
    inputs.propertyRecordsJson = opts.system.propertyRecordsJson;
  }
  if (opts.system.positionTryJson) {
    inputs.positionTryJson = opts.system.positionTryJson;
  }
  if (opts.system.viewTransitionsJson) {
    inputs.viewTransitionsJson = opts.system.viewTransitionsJson;
  }
  const context = analysisContextJson(
    opts.targetSupport
      ? {
          ...opts.analysisContext,
          unsupportedFeatures: wireFeatures(
            unsupportedFeatures(opts.targetSupport.targets)
          ),
        }
      : opts.analysisContext
  );
  if (context !== undefined) inputs.analysisContextJson = context;
  return inputs;
}

function wireFeatures(
  features: Map<string, UnsupportedFeature>
): AnalysisContext['unsupportedFeatures'] {
  return features.size > 0 ? Object.fromEntries(features) : undefined;
}

export function analysisContextJson(
  context: AnalysisContext | undefined
): string | undefined {
  if (
    !(
      context?.skippedSources?.length ||
      context?.unbundledComputedImports ||
      context?.packageDirs?.length ||
      context?.extensions ||
      context?.openings?.length ||
      context?.systemModules?.length ||
      context?.configFiles?.length ||
      context?.closedDynamicImports?.length ||
      context?.foreignPackages?.length ||
      context?.fontPreloads ||
      context?.propOrder ||
      context?.unsupportedFeatures
    )
  ) {
    return undefined;
  }
  const wire = {
    skippedSources: context.skippedSources ?? [],
    unbundledComputedImports: context.unbundledComputedImports ?? false,
    packageDirs: context.packageDirs ?? [],
    linkedDirs: context.linkedDirs ?? [],
    outputDirs: context.outputDirs ?? [],
    extensions: context.extensions && {
      appended: context.extensions.appended,
      nodeNext: context.extensions.nodeNext,
      alias: context.extensions.alias,
    },
    openings: context.openings?.length ? context.openings : undefined,
    systemModules: context.systemModules ?? [],
    configFiles: context.configFiles ?? [],
    closedDynamicImports: context.closedDynamicImports ?? [],
    foreignPackages: context.foreignPackages ?? [],
    fontPreloads: context.fontPreloads,
    propOrder: context.propOrder === true ? true : undefined,
    exclude: context.exclude,
    unsupportedFeatures: context.unsupportedFeatures,
  } satisfies AnalysisContextWire;
  return JSON.stringify(wire);
}

function hasSourceThemeManifests(system: SystemConfig): boolean {
  const json = system.sourceThemeManifestsJson ?? '';
  return json.length > 0 && json !== '{}';
}

const surfacedSystems = new WeakSet<SystemConfig>();

function systemDiagnostics(
  system: SystemConfig,
  strict: boolean | undefined,
  levels: DiagnosticLevels | undefined
): ManifestDiagnostic[] {
  const diagnostics = [
    ...collectSelectorAliasDiagnostics(system.selectorAliasesJson),
    ...systemLoadDiagnostics(system),
  ];
  const blocking = diagnostics.some(
    (d) => effectiveLevel(d, { strict, levels }) === 'error'
  );
  if (surfacedSystems.has(system) && !blocking) return [];
  surfacedSystems.add(system);
  return diagnostics;
}

export function runProjectAnalysis(
  engineApi: () => Pick<
    EngineApi,
    | 'analysisTimings'
    | 'analyzeProject'
    | 'diagnosticCodes'
    | 'fullManifestJson'
    | 'packageLoads'
  >,
  opts: AnalysisOptions & {
    warn: (message: string) => void;
    info?: (message: string) => void;
    strict?: boolean;
    diagnostics?: DiagnosticLevels;
    reportErrors?: (message: string) => void;
    onDiagnostics?: (diagnostics: readonly ManifestDiagnostic[]) => void;
  }
): ProjectAnalysisResult {
  const {
    analysisTimings,
    analyzeProject,
    diagnosticCodes,
    fullManifestJson,
    packageLoads,
  } = engineApi();

  let t = performance.now();
  const inputs = buildAnalysisInputs(opts);
  const serializeMs = Math.round(performance.now() - t);

  t = performance.now();
  const gather =
    opts.rootDir === undefined
      ? undefined
      : gatherProbeEvidence(
          opts.rootDir,
          new Set(opts.fileEntries.map((entry) => entry.path)),
          opts.analysisContext?.extensions,
          {
            isAsset: opts.assets?.isAsset,
            adapted: opts.adapted,
            expander: opts.loadExpander,
            packageLoads,
            ...opts.gitSkip,
          }
        );
  let probeEvidence = 0;
  const timedGather: ProbeEvidenceGatherer | undefined =
    gather &&
    ((...args) => {
      const start = performance.now();
      try {
        return gather(...args);
      } finally {
        probeEvidence += performance.now() - start;
      }
    });
  const manifestJson: string = analyzeProject(inputs, timedGather);
  const extractMs = Math.round(performance.now() - t);
  const probeEvidenceMs = Math.round(probeEvidence);
  const engine = analysisTimings
    ? (JSON.parse(analysisTimings()) as Record<string, number>)
    : undefined;

  t = performance.now();
  const manifest = JSON.parse(manifestJson) as ProjectManifest;
  let publishedJson = manifestJson;
  let fullJson = fullManifestJson;
  if (opts.targetSupport && manifest.diagnostics) {
    const kept = withoutLoweredFeatures(
      manifest.diagnostics,
      opts.targetSupport
    );
    if (kept.length !== manifest.diagnostics.length) {
      manifest.diagnostics = kept;
      publishedJson = JSON.stringify(manifest);
      fullJson =
        fullManifestJson &&
        (() => {
          const full = JSON.parse(fullManifestJson()) as ProjectManifest;
          full.diagnostics = kept;
          return JSON.stringify(full);
        });
    }
  }
  const systemErrors = systemLoadDiagnostics(opts.system).filter(
    (diagnostic) => diagnostic.kind === 'error'
  );
  const kitDiagnostics = kitDescriptorDiagnostics(
    opts.kitDescriptors ?? [],
    manifest
  );
  if (systemErrors.length > 0 || kitDiagnostics.length > 0) {
    manifest.diagnostics = [
      ...systemErrors,
      ...kitDiagnostics,
      ...(manifest.diagnostics ?? []),
    ];
  }
  const componentCss = (opts.unitFallback ?? applyUnitFallback)(manifest.css);
  const propertyDiagnostics = checkCustomProperties({
    system: opts.system,
    manifest,
    componentCss,
    globalCss: manifest.sheets.global,
  });
  const prepend = [
    ...systemDiagnostics(opts.system, opts.strict, opts.diagnostics),
    ...propertyDiagnostics,
    ...(opts.extraDiagnostics ?? []),
  ];
  opts.onDiagnostics?.([...prepend, ...(manifest.diagnostics ?? [])]);
  surfaceManifestDiagnostics(manifest, opts.warn, {
    strict: opts.strict,
    info: opts.info,
    reportErrors: opts.reportErrors,
    levels: opts.diagnostics,
    knownCodes: opts.diagnostics
      ? knownDiagnosticCodes(diagnosticCodes())
      : undefined,
    prepend,
  });
  const parseMs = Math.round(performance.now() - t);

  return {
    manifest,
    manifestJson: publishedJson,
    fullManifestJson: fullJson ?? (() => publishedJson),
    globalCss: manifest.sheets.global,
    componentCss,
    inputs,
    timings: { serializeMs, extractMs, parseMs, engine, probeEvidenceMs },
  };
}

export function clearEngineCache(
  engineApi: () => Pick<EngineApi, 'clearAnalysisCache'>
): void {
  try {
    const { clearAnalysisCache } = engineApi();
    clearAnalysisCache();
  } catch {}
}
