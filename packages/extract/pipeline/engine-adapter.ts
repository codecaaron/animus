import { parseInternalWire } from './internal-wire';
import { parseFilesJson } from './source-ingestion';

import type { ListedLoad } from './host-expansions';
import type { ProbeEvidenceGatherer } from './probe-evidence';
import type { PreparedPackage } from './registry-packages';
import type { SourceMap } from './source-maps';
import type {
  EngineOptions,
  ExtractEngine,
  NativeModule,
} from '@animus-ui/extract';

export type ExtractorEngine = Pick<
  ExtractEngine,
  | 'prepare'
  | 'analyzePrepared'
  | 'fullManifestJson'
  | 'analysisTimings'
  | 'transformFile'
  | 'clearCache'
>;

type NativeFunctions = Pick<
  NativeModule,
  | 'loadSystemModule'
  | 'extractFacts'
  | 'extractModuleFacts'
  | 'packageLoads'
  | 'moduleSpecifiers'
  | 'systemMembership'
  | 'engineBuildId'
  | 'diagnosticCodes'
  | 'resolveSpecifier'
  | 'fingerprintFile'
  | 'fingerprintBytes'
  | 'declaresKitSource'
  | 'locatePackage'
  | 'resolveKitSourceRoot'
>;

export interface TransformFileResult {
  code: string;
  hasComponents: boolean;
  annotated?: true;
  map?: SourceMap;
}

export interface AnalyzeProjectInputs {
  filesJson: string;
  scalesJson: string;
  variableMapJson: string;
  contextualVarsJson: string | null;
  propConfigJson: string;
  groupRegistryJson: string;
  packageResolutionJson: string;
  devMode: boolean;
  emitterConfigJson: string | null;
  selectorAliasesJson: string | null;
  globalStyleBlocksJson: string | null;
  pathAliasesJson: string | null;
  keyframesJson: string | null;
  staticCssJson: string | null;
  conditionAliasesJson: string | null;
  externalDirsJson: string | null;
  transformSourcesJson: string | null;
  transformProvenanceJson?: string | null;
  declarationScalesJson?: string;
  analysisContextJson?: string;
  generatedNamesJson?: string;
  propertyRecordsJson?: string;
  positionTryJson?: string;
  viewTransitionsJson?: string;
}

export interface EngineApi extends NativeFunctions {
  analyzeProject: (
    inputs: AnalyzeProjectInputs,
    probeEvidence?: ProbeEvidenceGatherer
  ) => string;
  transformFile: (
    source: string,
    path: string,
    manifest: string,
    sourceMapSource?: string
  ) => TransformFileResult;
  clearAnalysisCache: () => void;
  fullManifestJson?: () => string;
  analysisTimings?: () => string;
}

export interface EngineStateStore {
  getEngine(): ExtractorEngine | null;
  setEngine(engine: ExtractorEngine | null): void;
  getSentSources(): Map<string, string> | null;
  setSentSources(sources: Map<string, string> | null): void;
  getDriftWarned(): boolean;
  setDriftWarned(value: boolean): void;
}

export interface NativeEngineModule extends NativeFunctions {
  ExtractEngine: new (options?: EngineOptions) => ExtractorEngine;
}

export interface EngineAdapterDeps {
  label: string;
  loadNativeEngine(): NativeEngineModule;
  store: EngineStateStore;
  passThroughUnknownPaths?: boolean;
  rehydrateFilesJson?(filesJsonRaw: string): string;
}

export function createEngineApi(deps: EngineAdapterDeps): () => EngineApi {
  const { label, loadNativeEngine, store } = deps;
  return (): EngineApi => {
    const native = loadNativeEngine();
    return {
      loadSystemModule: native.loadSystemModule,
      extractFacts: native.extractFacts,
      extractModuleFacts: native.extractModuleFacts,
      packageLoads: native.packageLoads,
      moduleSpecifiers: native.moduleSpecifiers,
      systemMembership: native.systemMembership,
      diagnosticCodes: native.diagnosticCodes,
      engineBuildId: native.engineBuildId,
      resolveSpecifier: native.resolveSpecifier,
      fingerprintFile: native.fingerprintFile,
      fingerprintBytes: native.fingerprintBytes,
      declaresKitSource: native.declaresKitSource,
      locatePackage: native.locatePackage,
      resolveKitSourceRoot: native.resolveKitSourceRoot,
      analyzeProject: (inputs, probeEvidence) => {
        const {
          filesJson: filesJsonRaw,
          scalesJson,
          variableMapJson,
          contextualVarsJson,
          propConfigJson,
          groupRegistryJson,
          packageResolutionJson,
          devMode,
          emitterConfigJson,
          selectorAliasesJson,
          globalStyleBlocksJson,
          pathAliasesJson,
          keyframesJson,
          staticCssJson,
          conditionAliasesJson,
          externalDirsJson,
          transformSourcesJson,
          transformProvenanceJson,
          declarationScalesJson,
          analysisContextJson,
          generatedNamesJson,
          propertyRecordsJson,
          positionTryJson,
          viewTransitionsJson,
        } = inputs;
        const filesJson = deps.rehydrateFilesJson
          ? deps.rehydrateFilesJson(filesJsonRaw)
          : filesJsonRaw;

        const priorEngine = store.getEngine();
        const priorSent = store.getSentSources();
        const sent = new Map<string, string>();
        for (const entry of parseFilesJson(filesJson, label)) {
          sent.set(entry.path, entry.source);
        }
        store.setSentSources(sent);

        const emitterConfig = emitterConfigJson
          ? (JSON.parse(emitterConfigJson) as {
              runtime_import?: string;
              css_module_id?: string;
              system_props_module_id?: string;
              short_class_prefix?: string;
              slot_provenance?: boolean;
            })
          : {};

        store.setEngine(null);

        const config: EngineOptions = {
          runtimeImport: emitterConfig.runtime_import ?? undefined,
          cssModuleId: emitterConfig.css_module_id ?? undefined,
          systemPropsModuleId:
            emitterConfig.system_props_module_id ?? undefined,
          themeJson: scalesJson,
          variableMapJson,
          contextualVarsJson: contextualVarsJson ?? undefined,
          configJson: propConfigJson,
          groupRegistryJson,
          selectorAliasesJson: selectorAliasesJson ?? undefined,
          conditionAliasesJson: conditionAliasesJson ?? undefined,
          globalStyleBlocksJson: globalStyleBlocksJson ?? undefined,
          keyframesJson: keyframesJson ?? undefined,
          packageResolutionJson: packageResolutionJson ?? undefined,
          pathAliasesJson: pathAliasesJson ?? undefined,
          staticCssJson: staticCssJson ?? undefined,
          externalDirsJson: externalDirsJson ?? undefined,
          transformSourcesJson: transformSourcesJson ?? undefined,
          transformProvenanceJson: transformProvenanceJson ?? undefined,
          declarationScalesJson: declarationScalesJson || undefined,
          analysisContextJson: analysisContextJson || undefined,
          generatedNamesJson: generatedNamesJson || undefined,
          propertyRecordsJson: propertyRecordsJson || undefined,
          positionTryJson: positionTryJson || undefined,
          viewTransitionsJson: viewTransitionsJson || undefined,
          shortClassPrefix: emitterConfig.short_class_prefix,
          slotProvenance: emitterConfig.slot_provenance,
          devMode,
        };
        const engine = new native.ExtractEngine(config);
        store.setEngine(engine);
        const preparedJson = engine.prepare(filesJson);
        if (probeEvidence === undefined) return engine.analyzePrepared();
        const prepared = parseInternalWire<{
          identity: string;
          bases: string[];
          loads: ListedLoad[];
          packages: PreparedPackage[];
        }>(preparedJson, 'ExtractEngine.prepare');
        let evidence: string;
        try {
          evidence = probeEvidence(
            prepared.bases,
            prepared.identity,
            prepared.loads,
            prepared.packages
          );
        } catch (error) {
          store.setEngine(priorEngine);
          store.setSentSources(priorSent);
          throw error;
        }
        return engine.analyzePrepared(evidence);
      },
      transformFile: (source, path, _manifest, sourceMapSource) => {
        const engine = store.getEngine();
        if (!engine) {
          throw new Error(
            `[${label}] extractor transform before analyze — engine instance not initialized`
          );
        }
        const sentMap = store.getSentSources();
        if (deps.passThroughUnknownPaths && sentMap && !sentMap.has(path)) {
          return { code: source, hasComponents: false };
        }
        const sent = sentMap?.get(path);
        const drifted = sent !== undefined && sent !== source;
        if (drifted && !store.getDriftWarned()) {
          store.setDriftWarned(true);
          // eslint-disable-next-line no-console
          console.warn(
            `[${label}] extractor: transform-time source for ${path} differs from analyze-time source — an upstream transform may be reverted`
          );
        }
        const result = JSON.parse(
          engine.transformFile(path, drifted ? undefined : sourceMapSource)
        ) as TransformFileResult;
        if (result.annotated && drifted) {
          return { code: source, hasComponents: false };
        }
        return result;
      },
      fullManifestJson: () => {
        const engine = store.getEngine();
        if (!engine) {
          throw new Error(
            `[${label}] extractor fullManifestJson before analyze — engine instance not initialized`
          );
        }
        return engine.fullManifestJson();
      },
      analysisTimings: () => store.getEngine()?.analysisTimings() ?? '{}',
      clearAnalysisCache: () => {
        const engine = store.getEngine();
        if (engine) engine.clearCache();
        store.setEngine(null);
      },
    };
  };
}
