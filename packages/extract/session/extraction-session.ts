import { randomUUID } from 'crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  unlinkSync,
} from 'fs';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  posix,
  relative,
  resolve,
  sep,
} from 'path';

import {
  AliasAgreementCache,
  compareAliases,
  packageInstanceFinding,
  packageReadRecord,
} from '../pipeline/alias-agreement';
import { fileHashOrEmpty, firstChangedFile } from '../pipeline/content-hash';
import {
  bareSpecifierPackageName,
  importedKitDiagnostics,
  isPackageSpecifier,
  packageInstanceOf,
  realPath,
  taggedPackages,
} from '../pipeline/discover-packages';
import { GIT_SKIPPED, GitSkip } from '../pipeline/git-skip';
import { describeLoad, lineAtByte } from '../pipeline/host-expansions';
import { nativeLoaderResolution } from '../pipeline/host-package-resolver';
import {
  adaptedOriginals,
  assembleStylesheet,
  buildPathAliasesJson,
  buildSystemPropsModule,
  builtInExtensionPolicy,
  builtInAssetClassification,
  clearEngineCache,
  collectExternalPackageSources,
  contentHash,
  createEngineApi,
  createExcludeMatcher,
  createSourceCorpus,
  createSourceIdentity,
  DEFAULT_EXTENSIONS,
  discoverFiles,
  enforceExternalTokenContracts,
  excludeCollectedPackages,
  extractSystemFilePackages,
  nativeKitSourceRoot,
  nativePackageLocator,
  findPackageRoot,
  findSheetAssetSpecifiers,
  firstOwners,
  assertRuntimeImportSuppliesTerminals,
  DEFAULT_RUNTIME_IMPORT,
  discoveryResolver,
  hashReplacementPlans,
  isEngineTransformExtension,
  isExcludedPackageRelativePath,
  isPathWithinRoot,
  declaredWorkspacePackages,
  extensionPolicyJson,
  loadSystemConfig,
  outputSourceGuard,
  REPLACEABLE_DEFAULT_EXCLUDE,
  outputSourceDiagnostic,
  outputTreesDiagnostic,
  loweredDirDiagnostic,
  postProcessCss,
  readTsconfigAliasPairs,
  projectExternalFileOwners,
  resolveAssetFile,
  lightningTargetsFor,
  resolveLightningTargets,
  resolveMode,
  resolveVerbosity,
  runProjectAnalysis,
  serializeStaticCss,
  unitFallbackMemo,
  sharesVolumeRoot,
  snapshotFilePlans,
  diffFilePlans,
  staleDistIncludesDiagnostic,
  generatedModuleCode,
  reportSurvivingAssetPlaceholders,
  substituteSheetAssets,
  costlyFontPreloadDiagnostics,
  fontPreloadsModule,
  substituteFontPreloads,
  toWatchKeys,
  tsconfigChainPaths,
  isDeletedSource,
  unreadableDiscoveryPathDiagnostic,
  unreadableSourceDiagnostic,
  unmatchedExcludeDiagnostics,
  unresolvableAssetDiagnostic,
  hostFinding,
  CROSS_VOLUME_SOURCE,
  unresolvableIncludesDiagnostic,
  walkPackageSources,
  writeAssetCopy,
  pruneStaleAssets,
  surfaceManifestDiagnostics,
  systemLoadReads,
} from '../pipeline/index';
import { parseInternalWire } from '../pipeline/internal-wire';
import {
  DiagnosticFailure,
  effectiveLevel,
  SYSTEM_INSTANCE_MISMATCH,
} from '../pipeline/manifest-diagnostics';
import {
  hostCandidate,
  SkippedSourcesWanted,
} from '../pipeline/probe-evidence';
import { foreignPackages } from '../pipeline/registry-packages';
import { slotProvenanceLines } from '../pipeline/slot-provenance';
import { systemInstanceMismatches } from '../pipeline/system-instances';
import { LazyWatchKeys } from '../pipeline/watch-keys';
import { writeAtomically } from '../pipeline/write-atomically';
import { COALESCING_WINDOW_MS } from './coalescing-window';
import { buildPropOrderFile } from './prop-order';
import {
  buildDiagnosticsFile,
  buildTokensFile,
  buildUnusedFile,
} from './publish-lint-files';
import {
  checkLockLiveness,
  holdDirectoryClaim,
  readCliLockRecord,
  verifyCommitRecord,
} from './published-set';
import {
  ANALYSIS_COMMIT_ARTIFACT,
  ANALYSIS_INPUTS_ARTIFACT,
  ANALYSIS_STATUS_ARTIFACT,
  analysisCommitPath,
  ANIMUS_ARTIFACT_DIR,
  ANIMUS_CSS_MODULE_ID,
  artifactHash,
  CLI_COMMIT_ARTIFACT,
  envelopeCssArtifact,
  envelopeJsonArtifact,
  FONT_PRELOADS_ARTIFACT,
  MANIFEST_ARTIFACT,
  readCssEnvelope,
  readJsonEnvelope,
  REPLACEMENT_EPOCH_ARTIFACT,
  replacementEpochPath,
  SESSION_ASSETS_DIR,
  sessionArtifactDir,
  sessionsRootDir,
  STYLES_ARTIFACT,
  SYSTEM_PROPS_ARTIFACT,
  fontPreloadsPath,
  DIAGNOSTICS_ARTIFACT,
  lintFilePath,
  PROP_ORDER_ARTIFACT,
  TOKENS_ARTIFACT,
  UNUSED_ARTIFACT,
  systemPropsPath,
} from './session-paths';
import {
  claimExclusiveSessionOwner,
  createBuildId,
  engineApi,
  engineFactory,
  findSession,
  joinSession,
  sessionKey,
  getOwningWatchSession,
  claimReport,
  getManifestJson,
  getSystemAuthority,
  holdBuildClaimRecord,
  leaveSession,
  getWatchTransaction,
  observationQueue,
  SessionConfigurationConflict,
  setSystemAuthority,
  resetAnalysisStartedPromise,
  setOwningWatchSession,
  setPublication,
  setAnalysisStartedPromise,
  getSharedPackageReadRecord,
  setSessionArtifactDir,
  setWatchTransaction,
} from './singleton';
import { logBuildTimings, timingRequested } from './timing';

import type { PackageReadRecord } from '../pipeline/alias-agreement';
import type { OnUndiscoverable } from '../pipeline/discover-files';
import type {
  AnalyzeProjectInputs,
  ExtractorEngine,
} from '../pipeline/engine-adapter';
import type { ListedLoad } from '../pipeline/host-expansions';
import type { DiscoveryResolver } from '../pipeline/host-package-resolver';
import type {
  AnimusCoreOptions,
  ExternalPackageOutcome,
  HostAssetClassification,
  HostExtensionPolicy,
  HostLoadExpander,
  KitDescriptorRecord,
} from '../pipeline/index';
import type { FullProjectManifest } from '../pipeline/manifest-schema';
import type { ExtractModuleFactsResult } from '../pipeline/source-ingestion';
import type { DiagnosticsFile, TokensFile, UnusedFile } from './lint-files';
import type { PropOrderFile } from './prop-order';
import type { LintInputs } from './publish-lint-files';
import type { SessionResolutionContext } from './resolve-packages';
import type { SessionKey, SystemLoad } from './singleton';

export type SessionOptions = AnimusCoreOptions;

const REMOVED_OBSERVATION = 'removed';
const UNREADABLE_OBSERVATION = 'unreadable';

function systemLoad(system: SystemConfig): SystemLoad {
  return {
    identity: contentHash(JSON.stringify(system)),
    dependencies: system.dependencies ?? [],
  };
}

interface TakenObservations {
  taken: Map<string, string>;
  rescan: boolean;
  sources: Map<string, string>;
}

export interface SessionHost {
  build?: string;
  unbundledComputedImports?: boolean;
  engine?: () => EngineApi;
  logger?: SessionLogger;
  noBundler?: boolean;
}

export interface SessionLogger {
  info(line: string): void;
  warn(line: string): void;
  error(line: string): void;
}

const CONSOLE_LOGGER: SessionLogger = {
  info: (line) => console.error(line),
  warn: (line) => console.warn(line),
  error: (line) => console.error(line),
};

import type {
  AnimusMode,
  ExcludeMatcher,
  HostResolve,
  Verbosity,
} from '../pipeline/index';
import type {
  AssetSheets,
  DiagnosticPolicy,
  EngineApi,
  FontPreload,
  IngestionOpening,
  HostLightning,
  ManifestDiagnostic,
  ManifestFontPreload,
  ProjectManifest,
  SourceCorpus,
  SourceIngestorHost,
  SourceEntryOwnership,
  SourceIdentity,
  SourceIngestionResult,
  SystemConfig,
} from '../pipeline/index';
import type {
  AnalysisCommit,
  AnalysisStatus,
  SessionEnvelope,
} from './session-paths';

const SESSION_DIR_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const GIT_SKIP_ROUNDS = 4;

function readTextOrNull(path: string): string | null {
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
}

const STATUS_WATCHDOG_MS = 2000;

const LEGACY_FLAT_ARTIFACTS = [
  MANIFEST_ARTIFACT,
  ANALYSIS_INPUTS_ARTIFACT,
  STYLES_ARTIFACT,
  SYSTEM_PROPS_ARTIFACT,
  REPLACEMENT_EPOCH_ARTIFACT,
  ANALYSIS_COMMIT_ARTIFACT,
  ANALYSIS_STATUS_ARTIFACT,
] as const;

type FileEntry = { path: string; source: string; hash: string };

export interface WatchChanges {
  modifiedFiles?: ReadonlySet<string>;
  removedFiles?: ReadonlySet<string>;
  sources?: ReadonlyMap<string, string>;
}

interface ArtifactWriteRecord {
  payload: string;
  diskHash: string;
}

interface SessionArtifactRecords {
  manifest: ArtifactWriteRecord | null;
  inputs: ArtifactWriteRecord | null;
  styles: ArtifactWriteRecord | null;
}

class AbortedParseRejection extends Error {}

class DeferredReloadRefusal extends Error {}

interface KitInstanceRead {
  readonly resolver: DiscoveryResolver;
  readonly packageNames: string[];
  readonly kitMembers: Map<string, string>;
  readonly diagnostics: ManifestDiagnostic[];
  readonly instances: Readonly<Record<string, string>>;
}

const AUTHORITY_READS = 3;

async function instancesOf(
  read: Promise<KitInstanceRead>
): Promise<Readonly<Record<string, string>>> {
  try {
    return (await read).instances;
  } catch {
    return {};
  }
}

function canonicalPath(path: string): string | null {
  try {
    return realpathSync.native(path);
  } catch {
    return null;
  }
}

function misspelledHostSources(
  hostSources: ReadonlyMap<string, string>,
  readPaths: ReadonlySet<string>
): Array<{ path: string; read: string[] }> {
  const misses = [...hostSources.keys()].filter((path) => !readPaths.has(path));
  if (misses.length === 0) return [];
  const readByCanonical = new Map<string, string[]>();
  for (const readPath of readPaths) {
    const canonical = canonicalPath(readPath);
    if (canonical === null) continue;
    readByCanonical.set(canonical, [
      ...(readByCanonical.get(canonical) ?? []),
      readPath,
    ]);
  }
  return misses.flatMap((path) => {
    const canonical = canonicalPath(path);
    const read =
      canonical === null ? undefined : readByCanonical.get(canonical);
    return read === undefined ? [] : [{ path, read }];
  });
}

export const SESSION_ARTIFACT: unique symbol = Symbol(
  'animus.session-artifact'
);

export interface DeliveryIds {
  cssModuleId: string;
  systemPropsModuleId: string | typeof SESSION_ARTIFACT;
}

export interface WatchPlan {
  files: string[];
  missing: string[];
  directories: string[];
}

export interface SessionPublication {
  manifest: ProjectManifest;
  manifestJson: string;
  analysisGlobalCss: string;
  analysisComponentCss: string;
  fontPreloads: FontPreload[];
  styles: string;
  systemPropsModule: string;
  system: SystemConfig;
  packageMap: Record<string, string>;
  ownership: Readonly<Record<string, SourceEntryOwnership>>;
  analyzedHashes: ReadonlyMap<string, string>;
  packageReadRecord: PackageReadRecord | null;
  replacementEpoch: string;
  externalPackageDirs: string[];
  externalSourceEntries: Map<string, string>;
  externalSourceSideEffects: Map<string, boolean>;
}

export type SessionOutcome =
  | {
      kind: 'published';
      publication: SessionPublication;
      pass: 'full' | 'incremental';
      planChanged: string[];
      endedHold: boolean;
      redeliver: string[];
    }
  | {
      kind: 'held';
      abortedOriginals: ReadonlyMap<string, string>;
    };

interface SystemDependencies {
  keys: LazyWatchKeys;
  paths: string[];
  missing: string[];
  hashes: Map<string, string>;
}

type AnalysisReplay = Omit<
  Parameters<typeof runProjectAnalysis>[1],
  'warn' | 'info' | 'reportErrors' | 'onDiagnostics'
>;

interface AssetFingerprints {
  ofFile: (path: string) => string;
  ofBytes: (bytes: Buffer) => string;
}

export class ExtractionSession {
  rootDir: string | null = null;
  hostResolve: HostResolve | null = null;
  private kitInstanceMap: Readonly<Record<string, string>> = {};
  private readonly aliasCache = new AliasAgreementCache();
  private readonly unitFallback = unitFallbackMemo();
  pathAliasesJson: string | null = null;
  aliasesFromTsconfig = false;
  configInputPaths: string[] = [];
  private configInputKeys = new Set<string>();
  private configInputHashes = new Map<string, string>();
  conditions: readonly string[] = [];
  systemLoadCacheDir?: string;
  private hostExtensionPolicy: HostExtensionPolicy | undefined;
  get extensionPolicy(): HostExtensionPolicy {
    return this.hostExtensionPolicy ?? builtInExtensionPolicy();
  }
  set extensionPolicy(policy: HostExtensionPolicy) {
    this.hostExtensionPolicy = policy;
  }
  assetClassification: HostAssetClassification =
    builtInAssetClassification('noHost');
  loadExpander: HostLoadExpander | undefined;

  private assetCopyCache = new Map<
    string,
    {
      sourcePath: string;
      fingerprint: string;
      fileName: string;
      url: string;
    }
  >();
  assetDependencyPaths = new Set<string>();
  private assetDependencyKeys = new Set<string>();
  delivery: DeliveryIds = {
    cssModuleId: ANIMUS_CSS_MODULE_ID,
    systemPropsModuleId: SESSION_ARTIFACT,
  };
  persistAnalysisInputs = false;
  hostSubstitutesAssets = false;
  hostLightning: HostLightning | null = null;
  writesFontPreloadsModule = false;
  private readonly reportedFontPreloadCosts = new Set<string>();
  persistArtifacts = true;
  development = false;

  externalPackageDirs: string[] = [];
  foreignPackages: string[] = [];
  externalLinkedDirs: string[] = [];
  externalOutputDirs: string[] = [];
  private externalDirOwners: Record<string, string> = {};
  private externalFileOwners: Record<string, string> = {};
  externalSourceEntries = new Map<string, string>();
  externalSourceSideEffects = new Map<string, boolean>();
  private sourceIdentity: SourceIdentity | null = null;
  externalRootOwners = new Map<string, Set<string>>();
  private externalRootExtensions = new Map<string, ReadonlySet<string>>();
  externalWatchRoots: string[] = [];
  private externalInventory = new Map<
    string,
    Map<string, { hash: string; abs: string }>
  >();
  readonly stickyDiagnostics = new Map<string, string>();
  onExternalRootResolved: ((canonicalRoot: string) => void) | null = null;
  onExternalRootsCommitted: ((canonicalRoots: string[]) => void) | null = null;
  onCycleSettled: ((cause: unknown) => void) | null = null;
  onOutcome: ((outcome: SessionOutcome) => void) | null = null;
  publication: SessionPublication | null = null;

  get heldSources(): ReadonlyMap<string, { hash: string; source: string }> {
    return this.fileCache;
  }

  private lastAnalysisInputs: AnalyzeProjectInputs | null = null;

  get analysisInputs(): AnalyzeProjectInputs | null {
    return this.lastAnalysisInputs;
  }

  private lastAnalysis: AnalysisReplay | null = null;

  analyzeWith(
    sources: ReadonlyArray<{ path: string; source: string }>,
    options: { devMode?: boolean } = {}
  ): FullProjectManifest {
    const analysis = this.lastAnalysis;
    if (analysis === null) {
      throw new Error(
        '[animus] analyzeWith needs a completed analysis of the project first'
      );
    }
    const replaced = new Set(sources.map((entry) => entry.path));
    let engine: ExtractorEngine | null = null;
    const api = createEngineApi({
      label: 'animus analyzeWith',
      loadNativeEngine: engineFactory,
      store: {
        getEngine: () => engine,
        setEngine: (next) => {
          engine = next;
        },
        getSentSources: () => null,
        setSentSources: () => {},
        getDriftWarned: () => true,
        setDriftWarned: () => {},
      },
    });
    let diagnostics: readonly ManifestDiagnostic[] = [];
    const result = runProjectAnalysis(api, {
      ...analysis,
      fileEntries: [
        ...analysis.fileEntries.filter((entry) => !replaced.has(entry.path)),
        ...sources.map(({ path, source }) => ({
          path,
          source,
          hash: contentHash(source),
        })),
      ],
      devMode: options.devMode ?? analysis.devMode,
      gitSkip: undefined,
      warn: () => {},
      reportErrors: () => {},
      onDiagnostics: (all) => {
        diagnostics = all;
      },
    });
    const manifest = JSON.parse(
      result.fullManifestJson()
    ) as FullProjectManifest;
    manifest.diagnostics = [...diagnostics];
    return manifest;
  }
  private stagedPublication: Omit<
    SessionPublication,
    | 'ownership'
    | 'externalPackageDirs'
    | 'externalSourceEntries'
    | 'externalSourceSideEffects'
  > | null = null;

  private readonly options: SessionOptions;
  private readonly staticCssJson: string | null;
  private system: SystemConfig | null = null;
  private ingestionFailureDiagnostics: ManifestDiagnostic[] = [];
  private skippedSources: readonly string[] = [];
  private ingestionOpenings: readonly IngestionOpening[] = [];
  private ingestionAdapted: ReadonlyMap<string, readonly string[]> = new Map();
  private lastPackageMap: Record<string, string> = {};

  private fileCache = new Map<string, { hash: string; source: string }>();
  private hostSuppliedKeys = new Set<string>();

  readonly corpus: SourceCorpus = createSourceCorpus(this.corpusHost());

  private corpusHost(): SourceIngestorHost {
    const label = () => this.driverLabel;
    return {
      engineApi: () => this.engine(),
      get prefix() {
        return `[${label()}]`;
      },
      strict: () => !!this.options.strict,
      warn: (message: string) => this.warn(message),
      reportErrors: () => this.reportErrors(),
      extensions: () => this.extensionPolicy,
      rootDir: () => this.rootDir!,
    };
  }

  private systemDependencyKeys = new LazyWatchKeys([]);

  watchPlan(covered: readonly string[] = []): WatchPlan {
    const system =
      this.rootDir === null ? [] : [resolve(this.rootDir, this.options.system)];
    return {
      files: [
        ...new Set([
          ...system,
          ...this.systemDependencyPaths,
          ...this.assetDependencyPaths,
          ...this.configInputPaths,
        ]),
      ],
      missing: this.systemMissingPaths.filter(
        (path) => !covered.some((root) => isPathWithinRoot(root, path))
      ),
      directories: [...this.externalWatchRoots],
    };
  }

  changedSystemDependency(): string | undefined {
    return firstChangedFile(this.systemDependencyHashes);
  }

  isSystemDependency(path: string): boolean {
    return toWatchKeys(path).some((key) => this.systemDependencyKeys.has(key));
  }

  isConfigInput(path: string): boolean {
    return (
      toWatchKeys(path).some((key) => this.configInputKeys.has(key)) ||
      this.scanConfig.git.isIgnoreInput(path)
    );
  }

  systemDependencyPaths: string[] = [];
  systemMissingPaths: string[] = [];

  private systemDependencyHashes: Map<string, string> = new Map();
  private lastSystemPropsHash: string | null = null;
  lintFilesWrittenTo: string | null = null;
  private artifactRecords: SessionArtifactRecords = {
    manifest: null,
    inputs: null,
    styles: null,
  };
  private lastCommit: AnalysisCommit | null = null;
  private releasePublicationClaim: (() => void) | null = null;
  readonly sessionId: string;
  private readonly verbosity: Verbosity;
  private readonly timed: boolean;
  private readonly startupMode: AnimusMode;
  private joinedKey: SessionKey | null = null;
  private participant: string | null = null;
  private detached = false;
  private lastEpochValue: string | null = null;
  private statusAttemptId = 0;
  private statusAttemptOpen = false;
  private heldRejection: string | null = null;
  private systemReloadOwed = false;
  private lastGoodSystemDependencies: SystemDependencies = {
    keys: new LazyWatchKeys([]),
    paths: [],
    missing: [],
    hashes: new Map(),
  };
  private attemptRecordedSystemDependencies = false;
  private firstEmissionComplete = false;
  private debouncePending = new Map<string, string>();
  private sessionStartHygieneDone = false;
  private lightning: HostLightning | null = null;
  private checkedTargets: HostLightning | null | undefined;

  private targetSupport(): HostLightning | undefined {
    if (this.checkedTargets === undefined) {
      const { targets, source } = lightningTargetsFor(
        this.options.targets,
        this.rootDir!
      );
      this.checkedTargets =
        source === 'browserslist defaults'
          ? null
          : { targets, features: this.hostLightning?.features ?? {} };
    }
    return this.checkedTargets ?? undefined;
  }

  constructor(
    options: SessionOptions,
    private readonly host: SessionHost = {}
  ) {
    this.options = options;
    this.sessionId = host.build ?? createBuildId();
    this.staticCssJson = serializeStaticCss(options.staticCss);
    this.verbosity = resolveVerbosity(
      options.verbose,
      process.env.ANIMUS_DEBUG
    );
    this.timed = timingRequested(
      this.verbosity !== 'quiet',
      process.env.ANIMUS_TIMING_JSON
    );
    this.startupMode = resolveMode(options.mode, () =>
      process.env.NODE_ENV === 'production' ? 'production' : 'development'
    ).mode;
  }

  private reportUndiscoverable(rootDir: string): OnUndiscoverable {
    return (path, err) =>
      this.surfaceHostDiagnostics([
        unreadableDiscoveryPathDiagnostic(relative(rootDir, path), err),
      ]);
  }

  private surfaceHostDiagnostics(diagnostics: ManifestDiagnostic[]): void {
    if (this.reportedThisPass(`diagnostics:${JSON.stringify(diagnostics)}`)) {
      return;
    }
    surfaceManifestDiagnostics(
      { diagnostics },
      (message) => this.warn(message),
      this.hostPolicy()
    );
  }

  private hostPolicy(): DiagnosticPolicy {
    return {
      levels: this.options.diagnostics,
      strict: this.options.strict,
      info: (line) => this.log(line),
      reportErrors: this.reportErrors(),
    };
  }

  private clearIngestionFailure(relPath: string): boolean {
    const before = this.ingestionFailureDiagnostics.length;
    this.ingestionFailureDiagnostics = this.ingestionFailureDiagnostics.filter(
      (diagnostic) => diagnostic.file !== relPath
    );
    return this.ingestionFailureDiagnostics.length !== before;
  }

  private get runtimeImport(): string {
    return this.options.runtimeImport ?? DEFAULT_RUNTIME_IMPORT;
  }

  get sessionDir(): string {
    return sessionArtifactDir(this.rootDir!, this.sessionId);
  }

  get key(): SessionKey {
    return this.joinBuild();
  }

  joinBuild(): SessionKey {
    if (this.joinedKey === null) {
      const key = sessionKey(this.sessionId, this.rootDir!);
      const participant = `${this.driverLabel}#${randomUUID()}`;
      joinSession(key, participant, this.options);
      this.participant = participant;
      this.joinedKey = key;
    }
    return this.joinedKey;
  }

  get verbose(): boolean {
    return this.verbosity !== 'quiet';
  }

  private engine(): EngineApi {
    return this.host.engine?.() ?? engineApi(this.key);
  }

  private get logger(): SessionLogger {
    return this.host.logger ?? CONSOLE_LOGGER;
  }

  private log(msg: string): void {
    if (this.verbose) this.logger.info(`[animus] ${msg}`);
  }

  private warn(msg: string): void {
    if (this.reportedThisPass(`warn:${msg}`)) return;
    this.logger.warn(`[animus] ${msg}`);
  }

  private reportErrors(): ((message: string) => void) | undefined {
    return this.development
      ? (message) => this.logger.error(message)
      : undefined;
  }

  private now(): number {
    return this.timed ? performance.now() : 0;
  }
  private elapsed(t: number): number {
    return this.timed ? Math.round(performance.now() - t) : 0;
  }

  driverLabel = 'animus-next';

  lastExternalOutcomes: ExternalPackageOutcome[] = [];
  kitDescriptors: KitDescriptorRecord[] = [];
  private packageInstances: Record<string, string> = {};
  private packageReadRecord: PackageReadRecord | null = null;

  lastComponentCount: number | null = null;

  get variableMapJson(): string | null {
    return this.system?.variableMapJson ?? null;
  }

  staleAssetPruning: 'full-pipeline' | 'every-cycle' = 'full-pipeline';

  structuralExclude: string[] = [];
  buildConfigFiles: readonly string[] = [];
  systemLoadMs = 0;

  private scanConfigMemo: {
    excludeMatcher: ExcludeMatcher;
    extensionsSet: ReadonlySet<string>;
    git: GitSkip;
    excluded: (fullPath: string, relativePath: string) => boolean;
  } | null = null;

  private passReports: Set<string> | null = null;

  private pullOnNextPass: readonly string[] = [];

  get scanConfig(): {
    excludeMatcher: ExcludeMatcher;
    extensionsSet: ReadonlySet<string>;
    git: GitSkip;
    excluded: (fullPath: string, relativePath: string) => boolean;
  } {
    if (this.scanConfigMemo === null) {
      const extensionsSet: ReadonlySet<string> = new Set(
        this.options.extensions ?? DEFAULT_EXTENSIONS
      );
      const excludes = createExcludeMatcher(
        this.options.exclude,
        this.structuralExclude
      );
      const uncounted = createExcludeMatcher(
        this.options.exclude,
        this.structuralExclude
      );
      const git = new GitSkip(this.options.analyzeIgnored, extensionsSet);
      this.scanConfigMemo = {
        excludeMatcher: {
          patterns: excludes.patterns,
          stats: () => excludes.stats(),
          unmatched: () => excludes.unmatched(),
          matches: (full, rel) =>
            excludes.matches(full, rel) || git.walkSkips(full, rel),
          explain: (full, rel) =>
            excludes.explain(full, rel) ??
            (git.walkSkips(full, rel) ? GIT_SKIPPED : null),
          skipsDirectory: (full, rel) => git.skipsDirectory(full, rel),
        },
        extensionsSet,
        git,
        excluded: (full, rel) => uncounted.explain(full, rel) !== null,
      };
    }
    return this.scanConfigMemo;
  }

  async handleWatchUpdate(changes: WatchChanges): Promise<void> {
    try {
      await this.routeWatchUpdate(changes);
    } catch (error) {
      this.onCycleSettled?.(error);
      throw error;
    }
    this.onCycleSettled?.(null);
  }

  private async routeWatchUpdate(changes: WatchChanges): Promise<void> {
    const hasBatch =
      (changes.modifiedFiles?.size ?? 0) > 0 ||
      (changes.removedFiles?.size ?? 0) > 0;
    if (hasBatch) {
      await this.awaitObservation(this.recordObservation(changes));
      return;
    }
    const inflight = getWatchTransaction(this.key);
    if (inflight) {
      await inflight;
      return;
    }
    if (this.system && !this.detached) await this.runWatchAttempt(changes);
  }

  private recordObservation(changes: WatchChanges): number {
    const queue = observationQueue(this.key);
    const observed = new Map<string, string>();
    for (const path of changes.modifiedFiles ?? []) {
      let state: string;
      try {
        state = contentHash(
          changes.sources?.get(path) ?? readFileSync(path, 'utf-8')
        );
      } catch {
        state = UNREADABLE_OBSERVATION;
      }
      observed.set(path, state);
    }
    for (const path of changes.removedFiles ?? []) {
      observed.set(path, REMOVED_OBSERVATION);
    }
    const revision = ++queue.revision;
    const active = queue.active;
    if (
      active !== null &&
      [...observed].every(
        ([path, state]) =>
          !queue.untaken.has(path) && active.taken.get(path) === state
      )
    ) {
      queue.revisions.set(revision, active.transaction);
      return revision;
    }
    for (const [path, state] of observed) {
      queue.untaken.set(path, state);
      const supplied = changes.sources?.get(path);
      if (supplied === undefined) queue.suppliedSources.delete(path);
      else queue.suppliedSources.set(path, supplied);
    }
    queue.revisions.set(revision, null);
    return revision;
  }

  private async awaitObservation(revision: number): Promise<void> {
    const queue = observationQueue(this.key);
    for (;;) {
      const taken = queue.revisions.get(revision);
      if (taken !== null && taken !== undefined) {
        queue.revisions.delete(revision);
        await taken;
        return;
      }
      const inflight = getWatchTransaction(this.key);
      if (inflight) {
        await inflight.catch(() => undefined);
        continue;
      }
      const owner =
        this.system && !this.detached ? this : getOwningWatchSession(this.key);
      if (
        owner === null &&
        !this.detached &&
        getManifestJson(this.key) !== null
      ) {
        await this.runFullPipeline();
        continue;
      }
      if (owner === null || !owner.startObservedAttempt()) {
        queue.revisions.delete(revision);
        return;
      }
    }
  }

  startObservedAttempt(): boolean {
    if (!this.system || this.detached) return false;
    const { taken, rescan, sources } = this.takeObservations();
    const modifiedFiles = new Set<string>();
    const removedFiles = new Set<string>();
    for (const [path, state] of taken) {
      (state === REMOVED_OBSERVATION ? removedFiles : modifiedFiles).add(path);
    }
    this.settleTaken(
      taken,
      this.runWatchAttempt({ modifiedFiles, removedFiles, sources }, rescan)
    );
    return true;
  }

  private takeObservations(): TakenObservations {
    const queue = observationQueue(this.key);
    const taken = new Map(queue.untaken);
    const rescan = queue.rescan;
    const sources = new Map(queue.suppliedSources);
    queue.untaken.clear();
    queue.suppliedSources.clear();
    queue.rescan = false;
    return { taken, rescan, sources };
  }

  private settleTaken(
    taken: Map<string, string>,
    transaction: Promise<void>
  ): void {
    const queue = observationQueue(this.key);
    for (const [revision, attempt] of queue.revisions) {
      if (attempt === null) queue.revisions.set(revision, transaction);
    }
    queue.active = { taken, transaction };
    const settle = () => {
      if (queue.active?.transaction === transaction) queue.active = null;
    };
    transaction.then(settle, settle);
  }

  private runWatchAttempt(
    changes: WatchChanges,
    rescan = false
  ): Promise<void> {
    const transaction = Promise.resolve().then(() =>
      rescan
        ? this.runFullPipeline([], changes.sources)
        : this.processWatchUpdate(changes)
    );
    setWatchTransaction(this.key, transaction);
    const settle = () => {
      if (getWatchTransaction(this.key) === transaction) {
        setWatchTransaction(this.key, null);
      }
    };
    transaction.then(settle, settle);
    return transaction;
  }

  private async processWatchUpdate(changes: WatchChanges): Promise<void> {
    const rootDir = this.rootDir!;

    try {
      changes = this.reconcileExternalRoots(changes);
    } catch (err) {
      this.warn(`external root reconciliation failed: ${String(err)}`);
    }

    const changed = [
      ...(changes.modifiedFiles ?? []),
      ...(changes.removedFiles ?? []),
    ];

    let assetChanged = false;
    let systemHit: string | undefined;
    let configHit: string | undefined;
    try {
      if (changed.length === 0) {
        systemHit = firstChangedFile(this.systemDependencyHashes);
        if (systemHit === undefined) {
          configHit = firstChangedFile(this.configInputHashes);
        }
      } else {
        systemHit = changed.find((path) => this.isSystemDependency(path));
      }
    } catch (err) {
      this.warn(`HMR system-reload check failed: ${String(err)}`);
    }

    configHit ??= changed.find((path) => this.isConfigInput(path));
    const debtRetry = this.systemReloadOwed && this.heldRejection === null;
    if (systemHit || configHit || debtRetry) {
      this.log(
        systemHit
          ? `system reload: system dependency changed (${relative(rootDir, systemHit)})`
          : configHit
            ? `system reload: configuration changed (${relative(rootDir, configHit)})`
            : 'system reload: retrying the reload a failure left owed'
      );
      this.resetForHmr();
      try {
        const promise = this.runFullPipeline(
          this.pendingFromBatch(changes),
          changes.sources
        );
        setAnalysisStartedPromise(this.key, promise);
        await promise;
      } catch (err) {
        try {
          this.beginStatusAttempt();
          this.writeAnalysisStatus(
            'failed',
            this.pendingFromBatch(changes),
            String(err)
          );
        } catch (statusErr) {
          this.warn(`failed-status write failed: ${String(statusErr)}`);
        }
        throw err;
      }
      return;
    }

    if (
      changed.some((path) =>
        toWatchKeys(path).some((key) => this.assetDependencyKeys.has(key))
      )
    ) {
      this.assetCopyCache.clear();
      assetChanged = true;
    }

    const { excludeMatcher, extensionsSet } = this.scanConfig;

    const priorCacheEntries = new Map<
      string,
      { hash: string; source: string } | null
    >();
    const priorExternalFileOwners = { ...this.externalFileOwners };
    const priorHostSuppliedKeys = new Set(this.hostSuppliedKeys);
    const recordPrior = (key: string) => {
      if (!priorCacheEntries.has(key)) {
        priorCacheEntries.set(key, this.fileCache.get(key) ?? null);
      }
    };

    const inventoryUpdates: Array<{
      root: string;
      key: string;
      hash: string | null;
      abs: string;
    }> = [];
    const ownerRemovals: string[] = [];
    const removedProjectFiles = new Map<string, string>();

    let removedAny = false;
    if (changes.removedFiles) {
      for (const removedPath of changes.removedFiles) {
        let key: string;
        let owningRoot: string | null = null;
        const resolved =
          this.sourceIdentity?.resolveDeletedSourceId(removedPath);
        if (resolved) {
          key = resolved.sourceKey;
          owningRoot = resolved.owningRoot;
        } else if (isPathWithinRoot(rootDir, removedPath)) {
          key = relative(rootDir, removedPath);
        } else {
          continue;
        }
        recordPrior(key);
        this.clearIngestionFailure(key);
        this.hostSuppliedKeys.delete(key);
        if (this.fileCache.delete(key)) {
          removedAny = true;
          if (!owningRoot) removedProjectFiles.set(key, removedPath);
          if (owningRoot) {
            inventoryUpdates.push({
              root: owningRoot,
              key,
              hash: null,
              abs: removedPath,
            });
            ownerRemovals.push(key, key + '.tsx');
          }
        }
      }
    }

    let targets: Array<{ abs: string; key: string; owningRoot: string | null }>;
    if (changes.modifiedFiles) {
      targets = [];
      for (const modifiedPath of changes.modifiedFiles) {
        const classified = this.classifyWatchPath(modifiedPath, {
          excludeMatcher,
          extensionsSet,
        });
        if (classified) targets.push({ abs: modifiedPath, ...classified });
      }
    } else {
      const { git } = this.scanConfig;
      git.beginWalk();
      targets = discoverFiles(
        rootDir,
        rootDir,
        excludeMatcher,
        extensionsSet,
        this.reportUndiscoverable(rootDir)
      ).map((abs) => ({ abs, key: relative(rootDir, abs), owningRoot: null }));
      git.endWalk(targets.map((target) => target.key));
    }

    const changedPaths: string[] = [];
    const inOutput = outputSourceGuard(rootDir, this.structuralExclude);
    let readFailuresChanged = false;

    for (const target of targets) {
      const relPath = target.key;
      const outputDir = inOutput(target.abs);
      if (outputDir !== null) {
        this.surfaceHostDiagnostics([
          outputSourceDiagnostic(relPath, outputDir),
        ]);
        continue;
      }
      let source: string;
      try {
        const supplied = changes.sources?.get(target.abs);
        source = supplied ?? readFileSync(target.abs, 'utf-8');
        if (supplied === undefined) this.hostSuppliedKeys.delete(relPath);
        else this.hostSuppliedKeys.add(relPath);
      } catch (err) {
        if (isDeletedSource(err)) continue;
        this.clearIngestionFailure(relPath);
        this.ingestionFailureDiagnostics = [
          ...this.ingestionFailureDiagnostics,
          unreadableSourceDiagnostic(relPath, err),
        ];
        readFailuresChanged = true;
        continue;
      }
      if (this.clearIngestionFailure(relPath)) readFailuresChanged = true;
      const rawHash = contentHash(source);

      const cached = this.fileCache.get(relPath);
      const hash = rawHash;

      if (!cached || cached.hash !== hash) {
        changedPaths.push(relPath);
        recordPrior(relPath);
        this.fileCache.set(relPath, { hash, source });
        if (target.owningRoot) {
          const owner = this.externalRootOwners
            .get(target.owningRoot)
            ?.values()
            .next().value;
          if (owner !== undefined) {
            this.externalFileOwners[relPath] ??= owner;
          }
          inventoryUpdates.push({
            root: target.owningRoot,
            key: target.key,
            hash: rawHash,
            abs: target.abs,
          });
        }
      }
    }

    if (
      changedPaths.length > 0 ||
      removedAny ||
      readFailuresChanged ||
      assetChanged
    ) {
      const pending: Array<[string, string]> = changedPaths.map((rel) => [
        rel,
        this.fileCache.get(rel)!.hash,
      ]);

      const commitObservedBatch = () => {
        for (const update of inventoryUpdates) {
          let inventory = this.externalInventory.get(update.root);
          if (!inventory) {
            inventory = new Map();
            this.externalInventory.set(update.root, inventory);
          }
          if (update.hash === null) inventory.delete(update.key);
          else
            inventory.set(update.key, { hash: update.hash, abs: update.abs });
        }
        for (const key of ownerRemovals) {
          delete this.externalFileOwners[key];
        }
      };
      let ingested: SourceIngestionResult;
      try {
        this.beginStatusAttempt();
        ingested = await this.corpus.prepare({
          fileCache: this.fileCache,
          externalFileOwners: this.externalFileOwners,
        });
        this.throwOnAbortedParse(ingested);
        this.skippedSources = ingested.skippedOriginals ?? [];
        this.ingestionOpenings = ingested.openings ?? [];
        this.ingestionAdapted = adaptedOriginals(ingested.ownership);
        if (this.systemReloadOwed) {
          this.log(
            'system reload: publishing the reload a parse hold deferred'
          );
          const stale = this.staleHostSuppliedSources(changes.sources);
          if (stale.length > 0) {
            throw new DeferredReloadRefusal(
              `[${this.driverLabel}] system reload not published: its full ` +
                `read would take ${stale.join(', ')} from disk, which does ` +
                `not hold the bytes the host supplied; the last generation ` +
                `stays served, and the reload publishes with the next ` +
                `change once the disk holds them`
            );
          }
          this.resetForHmr();
          await this.runFullPipeline(pending, changes.sources);
          return;
        }
        this.externalFileOwners = projectExternalFileOwners(
          ingested,
          this.externalFileOwners
        );

        resetAnalysisStartedPromise(this.key);
        const promise = this.runIncrementalPipeline(
          ingested.analysisEntries,
          pending
        );
        setAnalysisStartedPromise(this.key, promise);
        try {
          await promise;
        } catch (err) {
          if (!(err instanceof SkippedSourcesWanted)) throw err;
          this.pullOnNextPass = this.withSkippedImports(
            err.paths,
            changes.sources
          );
          await this.runFullPipeline(pending, changes.sources);
          return;
        }
      } catch (err) {
        if (
          err instanceof AbortedParseRejection ||
          err instanceof DeferredReloadRefusal
        ) {
          commitObservedBatch();
        } else {
          for (const [key, prior] of priorCacheEntries) {
            const removed = removedProjectFiles.get(key);
            if (removed !== undefined && !existsSync(removed)) continue;
            if (prior === null) this.fileCache.delete(key);
            else this.fileCache.set(key, prior);
          }
          this.externalFileOwners = priorExternalFileOwners;
          this.hostSuppliedKeys = priorHostSuppliedKeys;
        }
        if (this.statusAttemptOpen) {
          this.debouncePending.clear();
          this.writeAnalysisStatus('failed', pending, String(err));
        }
        throw err;
      }
      this.publishSourceIngestion(ingested, 'incremental', (path) =>
        this.fileCache.get(path)
      );
      commitObservedBatch();
    } else if (this.statusAttemptOpen) {
      this.debouncePending.clear();
      if (this.heldRejection === null) this.writeAnalysisStatus('idle', []);
      else this.writeAnalysisStatus('failed', [], this.heldRejection);
    }
  }

  private throwOnAbortedParse(prepared: SourceIngestionResult): void {
    const rejection = this.corpus.rejection(prepared);
    if (!rejection) return;
    this.heldRejection = rejection.message;
    this.onOutcome?.({ kind: 'held', abortedOriginals: rejection.originals });
    throw new AbortedParseRejection(rejection.message);
  }

  private holdObservedEntries(
    entries: readonly FileEntry[],
    supplied: ReadonlySet<string>
  ): void {
    for (const entry of entries) {
      const fromHost = supplied.has(entry.path);
      if (this.hostSuppliedKeys.has(entry.path) && !fromHost) continue;
      this.fileCache.set(entry.path, {
        hash: entry.hash,
        source: entry.source,
      });
      if (fromHost) this.hostSuppliedKeys.add(entry.path);
    }
  }

  private staleHostSuppliedSources(
    carried: ReadonlyMap<string, string> | undefined
  ): string[] {
    const stale: string[] = [];
    for (const key of this.hostSuppliedKeys) {
      const held = this.fileCache.get(key);
      const abs = resolve(this.rootDir!, key);
      if (held === undefined || carried?.has(abs)) continue;
      let onDisk: string | null;
      try {
        onDisk = readFileSync(abs, 'utf-8');
      } catch {
        onDisk = null;
      }
      if (onDisk === null || contentHash(onDisk) !== held.hash) stale.push(key);
    }
    return stale.sort();
  }

  private publishSourceIngestion(
    result: SourceIngestionResult,
    pass: 'full' | 'incremental',
    raw: (path: string) => { hash?: string; source: string } | undefined
  ): void {
    const endedHold = this.heldRejection !== null;
    const previousOwnership = this.corpus.published.ownership;
    this.heldRejection = null;
    const held = new Map(
      result.originalEntries.map((entry) => [
        entry.path,
        { hash: entry.hash, source: entry.source },
      ])
    );
    for (const path of result.skippedOriginals ?? []) {
      const entry = raw(path);
      if (entry) {
        held.set(path, {
          hash: entry.hash ?? contentHash(entry.source),
          source: entry.source,
        });
      }
    }
    this.fileCache = held;
    this.corpus.publish(result);
    const staged = this.stagedPublication;
    if (staged === null) return;
    this.stagedPublication = null;
    const previous = this.publication;
    const publication: SessionPublication = {
      ...staged,
      ownership: result.ownership,
      externalPackageDirs: this.externalPackageDirs,
      externalSourceEntries: this.externalSourceEntries,
      externalSourceSideEffects: this.externalSourceSideEffects,
    };
    this.publication = publication;
    setPublication(this.key, publication);
    this.onOutcome?.({
      kind: 'published',
      publication,
      pass,
      planChanged: diffFilePlans(
        snapshotFilePlans(previous?.manifest ?? null),
        snapshotFilePlans(publication.manifest)
      ),
      endedHold,
      redeliver: endedHold
        ? Object.values(result.ownership)
            .filter(
              (owner) =>
                previousOwnership[owner.originalPath]?.originalHash !==
                owner.originalHash
            )
            .map((owner) => owner.originalPath)
        : [],
    });
  }

  async runFullPipeline(
    pending: Array<[string, string]> = [],
    sources: ReadonlyMap<string, string> = new Map()
  ): Promise<void> {
    if (this.releasePublicationClaim === null) {
      const releaseOwner = claimExclusiveSessionOwner(
        this.key,
        `${this.driverLabel}:${this.sessionDir}`
      );
      if (this.persistArtifacts) {
        mkdirSync(this.sessionDir, { recursive: true });
        holdBuildClaimRecord(this.key, () =>
          holdDirectoryClaim(this.sessionDir, { build: this.sessionId })
        );
      }
      this.releasePublicationClaim = releaseOwner;
    }

    const priorSystem = this.system;
    const priorRegistration = this.snapshotWatchRegistration();
    this.attemptRecordedSystemDependencies = false;

    const nested = getWatchTransaction(this.key) !== null;
    const observations = nested ? null : this.takeObservations();
    const taken = observations?.taken ?? null;
    const transaction = this.runPipelineTransaction(
      pending,
      new Map([...(observations?.sources ?? []), ...sources])
    );
    if (taken !== null) {
      setWatchTransaction(this.key, transaction);
      this.settleTaken(taken, transaction);
    }
    try {
      await transaction;
    } catch (error) {
      this.system = priorSystem;
      this.restoreWatchRegistration(priorRegistration);
      if (
        priorSystem !== null &&
        (this.development || error instanceof AbortedParseRejection)
      ) {
        this.systemReloadOwed = true;
      }
      throw error;
    } finally {
      if (!nested) setWatchTransaction(this.key, null);
    }
    this.systemReloadOwed = false;
    this.lastGoodSystemDependencies = {
      keys: this.systemDependencyKeys,
      paths: this.systemDependencyPaths,
      missing: this.systemMissingPaths,
      hashes: this.systemDependencyHashes,
    };
    this.commitSystemAuthority();
  }

  private recordSystemDependencies(
    systemPath: string,
    dependencies: string[],
    missing: string[]
  ): void {
    const keys = new LazyWatchKeys([systemPath, ...dependencies, ...missing]);
    const hashes = new Map<string, string>();
    for (const dep of dependencies.length > 0 ? dependencies : [systemPath]) {
      try {
        hashes.set(dep, contentHash(readFileSync(dep, 'utf-8')));
      } catch {
        hashes.set(dep, '');
      }
    }
    for (const path of missing) hashes.set(path, '');
    this.systemDependencyKeys = keys;
    this.systemDependencyPaths = dependencies;
    this.systemMissingPaths = missing;
    this.systemDependencyHashes = hashes;
    this.attemptRecordedSystemDependencies = true;
  }

  private readConfigInputs(rootDir: string): void {
    this.configInputPaths = [
      join(rootDir, 'package.json'),
      ...tsconfigChainPaths(rootDir),
      ...this.scanConfig.git.inputs,
    ];
    this.configInputKeys = new Set(
      this.configInputPaths.flatMap((path) => toWatchKeys(path))
    );
    this.configInputHashes = new Map(
      this.configInputPaths.map((path) => [path, fileHashOrEmpty(path)])
    );
    if (this.aliasesFromTsconfig) {
      this.pathAliasesJson =
        buildPathAliasesJson(readTsconfigAliasPairs(rootDir), rootDir)?.json ??
        null;
    }
  }

  private snapshotWatchRegistration() {
    return {
      assetDependencyPaths: new Set(this.assetDependencyPaths),
      assetDependencyKeys: new Set(this.assetDependencyKeys),
      kitDescriptors: this.kitDescriptors,
      lastExternalOutcomes: this.lastExternalOutcomes,
    };
  }

  private restoreWatchRegistration(
    prior: ReturnType<ExtractionSession['snapshotWatchRegistration']>
  ): void {
    Object.assign(this, prior);
    const lastGood = this.lastGoodSystemDependencies;
    if (!this.attemptRecordedSystemDependencies) {
      this.systemDependencyKeys = lastGood.keys;
      this.systemDependencyPaths = lastGood.paths;
      this.systemMissingPaths = lastGood.missing;
      this.systemDependencyHashes = lastGood.hashes;
      return;
    }
    this.systemMissingPaths = [
      ...new Set([...lastGood.missing, ...this.systemMissingPaths]),
    ];
    this.systemDependencyKeys = lastGood.keys.union(this.systemDependencyKeys);
    this.systemDependencyPaths = [
      ...new Set([...lastGood.paths, ...this.systemDependencyPaths]),
    ];
    this.systemDependencyHashes = new Map([
      ...this.systemDependencyHashes,
      ...lastGood.hashes,
    ]);
  }

  private commitSystemAuthority(): void {
    setSystemAuthority(this.key, {
      ...systemLoad(this.system!),
      context: this.resolutionContextText(this.kitInstanceMap),
      label: this.resolutionContextLabel(this.kitInstanceMap),
      others: new Map(),
    });
  }

  private async runPipelineTransaction(
    pending: Array<[string, string]>,
    hostSources: ReadonlyMap<string, string>
  ): Promise<void> {
    const { git } = this.scanConfig;
    const deciding = git.beginPass(this.rootDir!, this.pullOnNextPass);
    this.pullOnNextPass = [];
    if (!deciding) {
      this.log(
        `git does not answer for the root (no repository holds it, or git ` +
          `fails), so nothing under it is skipped: a build without .git ` +
          `analyses every file a checkout's build skips, and its output can ` +
          `differ`
      );
    }
    const started = this.now();
    const outerReports = this.passReports;
    this.passReports = new Set();
    try {
      return await this.runRounds(pending, hostSources, git, started);
    } finally {
      this.passReports = outerReports;
    }
  }

  private async runRounds(
    pending: Array<[string, string]>,
    hostSources: ReadonlyMap<string, string>,
    git: GitSkip,
    started: number
  ): Promise<void> {
    for (let round = 1; ; round += 1) {
      const roundStarted = this.now();
      try {
        await this.runPipelineRound(pending, hostSources);
      } catch (error) {
        if (!(error instanceof SkippedSourcesWanted)) throw error;
        if (error.unlisted.length > 0) {
          git.failOpen({
            why: 'load',
            sites: this.loadSites(error.unlisted, hostSources),
            hostLists: error.hostLists,
          });
        } else {
          git.pull(this.withSkippedImports(error.paths, hostSources));
          if (round + 1 >= GIT_SKIP_ROUNDS) git.failOpen({ why: 'rounds' });
        }
        continue;
      }
      const note = git.summary(round, roundStarted - started);
      if (note !== null) this.log(note);
      return;
    }
  }

  private reportedThisPass(key: string): boolean {
    if (this.passReports === null) return false;
    if (this.passReports.has(key)) return true;
    this.passReports.add(key);
    return false;
  }

  private loadSites(
    loads: readonly ListedLoad[],
    hostSources: ReadonlyMap<string, string>
  ): string[] {
    const sources = new Map<string, Buffer | null>();
    const read = (importer: string): Buffer | null => {
      if (!sources.has(importer)) {
        const abs = resolve(this.rootDir!, importer);
        let source = hostSources.get(abs);
        try {
          source ??= readFileSync(abs, 'utf-8');
        } catch {}
        sources.set(
          importer,
          source === undefined ? null : Buffer.from(source)
        );
      }
      return sources.get(importer) ?? null;
    };
    return loads.map((load) => {
      const source = read(load.importer);
      return describeLoad(load, source && lineAtByte(source, load.start));
    });
  }

  private withSkippedImports(
    paths: readonly string[],
    hostSources: ReadonlyMap<string, string> = new Map()
  ): string[] {
    const found = new Set(paths);
    const { moduleSpecifiers } = this.engine();
    if (moduleSpecifiers === undefined) return [...found];
    const rootDir = this.rootDir!;
    const { git, excluded } = this.scanConfig;
    for (let next = [...paths]; next.length > 0;) {
      const entries = next.flatMap((path) => {
        const abs = resolve(rootDir, path);
        const source = hostSources.get(abs) ?? readTextOrNull(abs);
        return source === null ? [] : [{ path, source }];
      });
      next = [];
      const { files, bases } = parseInternalWire<{
        files: Record<string, string[]>;
        bases?: Record<string, Record<string, string>>;
      }>(
        moduleSpecifiers(
          JSON.stringify(entries),
          this.pathAliasesJson ?? undefined
        ),
        'moduleSpecifiers'
      );
      for (const [importer, specifiers] of Object.entries(files)) {
        for (const specifier of specifiers) {
          const base = specifier.startsWith('.')
            ? posix.join(posix.dirname(importer), specifier)
            : bases?.[importer]?.[specifier];
          if (base === undefined) continue;
          const host = hostCandidate(
            rootDir,
            base,
            found,
            this.extensionPolicy
          );
          if (host?.reading !== 'unanalysed') continue;
          const file = host.candidate.split('?')[0];
          const abs = resolve(rootDir, file);
          if (
            !found.has(file) &&
            !excluded(abs, file) &&
            git.skips(abs, file)
          ) {
            found.add(file);
            next.push(file);
          }
        }
      }
    }
    return [...found];
  }

  private async runPipelineRound(
    pending: Array<[string, string]>,
    hostSources: ReadonlyMap<string, string>
  ): Promise<void> {
    const pipelineStart = this.now();
    const bt: Record<string, number> = {};

    this.runSessionStartHygiene();
    setSessionArtifactDir(this.key, this.sessionDir);

    const rootDir = this.rootDir!;
    const priorSourceState = this.snapshotSourceState();
    const resolvedSystemPath = resolve(rootDir, this.options.system);
    this.readConfigInputs(rootDir);

    const hostContext = this.hostResolutionContext();
    this.log(`extension order: ${hostContext.extensions.resolverVersion}`);
    const kitRead = this.readKitInstances(hostContext, resolvedSystemPath);
    const instances = await instancesOf(kitRead);
    const context: SessionResolutionContext = { ...hostContext, instances };
    this.kitInstanceMap = instances;
    let t = this.now();
    try {
      this.system = this.loadSystemUnder(context);
    } catch (error) {
      const reads = systemLoadReads(error);
      this.recordSystemDependencies(
        resolvedSystemPath,
        reads.dependencies,
        reads.missing
      );
      throw error;
    }
    this.assetCopyCache.clear();
    this.assetDependencyPaths.clear();
    this.assetDependencyKeys.clear();
    this.recordSystemDependencies(
      resolvedSystemPath,
      this.system.dependencies ?? [],
      this.system.missing ?? []
    );
    bt.systemLoad = this.elapsed(t);
    this.systemLoadMs = bt.systemLoad;

    t = this.now();
    const { excludeMatcher, extensionsSet, git } = this.scanConfig;
    git.beginWalk();
    const files = discoverFiles(
      rootDir,
      rootDir,
      excludeMatcher,
      extensionsSet,
      this.reportUndiscoverable(rootDir)
    );
    git.endWalk(files.map((file) => relative(rootDir, file)));
    const systemPackageRoot = findPackageRoot(resolvedSystemPath);
    const discovered = new Set(files);
    for (const rel of git.pulledFiles()) {
      const pulled = resolve(rootDir, rel);
      if (!discovered.has(pulled) && existsSync(pulled)) {
        discovered.add(pulled);
        files.push(pulled);
      }
    }
    const outsideRoot =
      files.length === 0
        ? []
        : [resolvedSystemPath, ...this.systemDependencyPaths];
    for (const dependency of outsideRoot) {
      if (
        !discovered.has(dependency) &&
        !isPathWithinRoot(rootDir, dependency) &&
        !dependency.split(sep).includes('node_modules') &&
        extensionsSet.has(extname(dependency)) &&
        findPackageRoot(dependency) === systemPackageRoot
      ) {
        discovered.add(dependency);
        files.push(dependency);
      }
    }
    if (claimReport(this.key, 'unmatched-excludes')) {
      this.surfaceHostDiagnostics(
        unmatchedExcludeDiagnostics(excludeMatcher.unmatched())
      );
    }

    bt.fileDiscovery = this.elapsed(t);

    t = this.now();
    const rawEntries: FileEntry[] = [];
    const ingestionFailures: ManifestDiagnostic[] = [];
    const readPaths = new Set<string>();
    const supplied = new Set<string>();
    for (const filePath of files) {
      const relPath = relative(rootDir, filePath);
      readPaths.add(filePath);
      let source: string;
      try {
        const hostSource = hostSources.get(filePath);
        source = hostSource ?? readFileSync(filePath, 'utf-8');
        if (hostSource !== undefined) supplied.add(relPath);
      } catch (err) {
        if (!isDeletedSource(err)) {
          ingestionFailures.push(unreadableSourceDiagnostic(relPath, err));
        }
        continue;
      }
      rawEntries.push({ path: relPath, source, hash: contentHash(source) });
    }

    bt.fileRead = this.elapsed(t);
    const rawPaths = new Set(rawEntries.map((entry) => entry.path));
    const outputTrees = outputTreesDiagnostic(rawEntries, this.options.exclude);
    if (outputTrees !== null && claimReport(this.key, 'output-trees')) {
      this.surfaceHostDiagnostics([outputTrees]);
    }

    t = this.now();
    const {
      resolver,
      packageNames,
      kitMembers,
      diagnostics: discoveryDiagnostics,
    } = await kitRead;
    const factsOf = (entries: readonly FileEntry[]) =>
      this.corpus.facts(entries);
    discoveryDiagnostics.push(
      ...importedKitDiagnostics(
        rawEntries,
        this.engine(),
        rootDir,
        packageNames,
        factsOf
      )
    );

    const rawExternalFiles = new Map<string, string>();

    const collected = await collectExternalPackageSources({
      extensions: context.extensions,
      kitSourceRoot: nativeKitSourceRoot(
        this.engine(),
        rootDir,
        context.conditions,
        context.workspaces,
        extensionPolicyJson(context.extensions)
      ),
      locatePackage: nativePackageLocator(this.engine(), context.workspaces),
      specifiers: packageNames,
      resolveSpecifier: async (specifier) =>
        kitMembers.get(specifier) ??
        (await resolver.resolveSpecifier(specifier)),
      locateFrom: (specifier) => {
        const file = kitMembers.get(specifier);
        return file === undefined ? rootDir : dirname(file);
      },
      unresolvedReason: resolver.unresolvedReason,
      requireSourceEntry: resolver.requireSourceEntry,
      rootDir,
      extensionsSet,
      hasEntry: (relPath) => rawPaths.has(relPath),
      hostOutputDirs: this.structuralExclude.map((dir) =>
        resolve(rootDir, dir)
      ),
      onSourceRead: (source, _relPath, absPath) => {
        rawExternalFiles.set(absPath, contentHash(source));
      },
      onUnreadable: (relPath, err) => {
        if (!isDeletedSource(err)) {
          ingestionFailures.push(unreadableSourceDiagnostic(relPath, err));
        }
      },
      onPackageResolved: (_specifier, packageDir) => {
        if (!this.onExternalRootResolved) return;
        if (!sharesVolumeRoot(rootDir, packageDir)) return;
        let canonical = packageDir;
        try {
          canonical = realpathSync(packageDir);
        } catch {}
        this.onExternalRootResolved(canonical);
      },
    });

    this.lastExternalOutcomes = collected.outcomes;
    this.ingestionFailureDiagnostics = ingestionFailures;
    if (resolver.hostFirst) {
      discoveryDiagnostics.push(
        ...systemInstanceMismatches({
          rootDir,
          specifiers: packageNames,
          instances: collected.packageInstances,
          evaluated: this.systemDependencyPaths,
          loaderResolve: (specifier) =>
            nativeLoaderResolution(this.engine(), context)(
              specifier,
              dirname(resolvedSystemPath)
            ).path ?? null,
        })
      );
    }

    this.surfaceHostDiagnostics([
      ...discoveryDiagnostics,
      ...collected.diagnostics,
    ]);
    const systemFile = relative(rootDir, resolvedSystemPath);
    this.surfaceHostDiagnostics(
      [
        unresolvableIncludesDiagnostic(collected.outcomes, systemFile),
        staleDistIncludesDiagnostic(collected.outcomes, systemFile),
      ].filter((diagnostic) => diagnostic !== null)
    );

    const rejectedSpecifiers = new Set<string>();
    const crossVolumeDetails: string[] = [];
    for (const [dir, specifiers] of Object.entries(collected.dirOwnerSets)) {
      if (sharesVolumeRoot(rootDir, dir)) continue;
      for (const specifier of specifiers) rejectedSpecifiers.add(specifier);
      crossVolumeDetails.push(`${specifiers.join(', ')} → ${dir}`);
    }
    if (rejectedSpecifiers.size > 0) {
      const message =
        `external package source root(s) on a different volume than the ` +
        `project root (${rootDir}): ${crossVolumeDetails.join('; ')} — ` +
        `cross-volume workspace sources are unsupported; the package(s) are ` +
        `excluded from extraction and watching`;
      this.surfaceHostDiagnostics([
        hostFinding(CROSS_VOLUME_SOURCE, systemFile, 'includes', message),
      ]);
    }
    for (const message of this.stickyDiagnostics.values()) {
      this.warn(message);
    }
    const admitted = excludeCollectedPackages(
      collected,
      rejectedSpecifiers,
      rootDir
    );
    this.kitDescriptors = admitted.kitDescriptors;
    this.packageInstances = admitted.packageInstances;

    try {
      const identity = createSourceIdentity(rootDir);
      this.externalRootOwners = new Map();
      this.externalRootExtensions = new Map();
      for (const [dir, specifiers] of Object.entries(admitted.dirOwnerSets)) {
        const canonical = identity.registerExternalRoot(dir);
        const owners = this.externalRootOwners.get(canonical) ?? new Set();
        for (const specifier of specifiers) owners.add(specifier);
        this.externalRootOwners.set(canonical, owners);
        const exts = admitted.dirExtensions[dir];
        if (exts) this.externalRootExtensions.set(canonical, new Set(exts));
      }
      this.sourceIdentity = identity;
      this.externalWatchRoots = identity.externalRoots();
      this.externalInventory = new Map();
      for (const [absPath, rawHash] of rawExternalFiles) {
        const resolved = identity.resolveSourceId(absPath);
        if (!resolved?.owningRoot) continue;
        let inventory = this.externalInventory.get(resolved.owningRoot);
        if (!inventory) {
          inventory = new Map();
          this.externalInventory.set(resolved.owningRoot, inventory);
        }
        inventory.set(resolved.sourceKey, { hash: rawHash, abs: absPath });
      }

      const packageMap = admitted.packageMap;
      this.lastPackageMap = packageMap;
      this.externalDirOwners = firstOwners(admitted.dirOwnerSets);
      this.externalFileOwners = admitted.fileOwners;
      this.externalSourceEntries = admitted.sourceEntries;
      this.externalSourceSideEffects = admitted.sourceEntrySideEffects;
      for (const entry of admitted.entries) {
        const entryPath = resolve(rootDir, entry.path);
        readPaths.add(entryPath);
        const hostSource = hostSources.get(entryPath);
        if (hostSource !== undefined) supplied.add(entry.path);
        const source = hostSource ?? entry.source;
        rawEntries.push({
          path: entry.path,
          source,
          hash: contentHash(source),
        });
      }

      this.externalPackageDirs = admitted.packageDirs;
      this.externalLinkedDirs = admitted.linkedDirs;
      this.externalOutputDirs = admitted.outputDirs;

      bt.packageResolve = this.elapsed(t);

      const misspelled = misspelledHostSources(hostSources, readPaths).map(
        ({ path, read }) =>
          `${relative(rootDir, path)} (read as ${read.map((readPath) => relative(rootDir, readPath)).join(', ')})`
      );
      if (misspelled.length > 0) {
        throw new DeferredReloadRefusal(
          `[${this.driverLabel}] reload not published: the host supplied ` +
            `bytes for ${misspelled.join(', ')}, which the full read reaches ` +
            `only under another spelling; the last generation stays served`
        );
      }

      this.beginStatusAttempt();
      let accepted: SourceIngestionResult;
      const readEntries = this.withoutOutputSources(rawEntries);
      t = this.now();
      const tagged = taggedPackages(
        readEntries,
        this.engine(),
        rootDir,
        packageNames,
        factsOf
      );
      bt.taggedPackages = this.elapsed(t);
      t = this.now();
      this.foreignPackages = foreignPackages(tagged.located, tagged.kits);
      bt.foreignPackages = this.elapsed(t);
      try {
        accepted = await this.corpus.prepare(readEntries);
        this.throwOnAbortedParse(accepted);
        this.skippedSources = accepted.skippedOriginals ?? [];
        this.ingestionOpenings = accepted.openings ?? [];
        this.ingestionAdapted = adaptedOriginals(accepted.ownership);
      } catch (err) {
        if (err instanceof AbortedParseRejection) {
          this.holdObservedEntries(readEntries, supplied);
        }
        this.debouncePending.clear();
        this.writeAnalysisStatus('failed', pending, String(err));
        throw err;
      }
      this.externalFileOwners = projectExternalFileOwners(
        accepted,
        this.externalFileOwners
      );
      bt.fileCount = accepted.analysisEntries.length;
      clearEngineCache(() => this.engine());
      await this.analyzeAndEmit(
        accepted.analysisEntries,
        packageMap,
        false,
        bt,
        pipelineStart,
        pending
      );
      this.publishSourceIngestion(accepted, 'full', (path) =>
        rawEntries.find((entry) => entry.path === path)
      );
      this.hostSuppliedKeys = supplied;

      this.onExternalRootsCommitted?.(this.externalWatchRoots);

      setOwningWatchSession(this.key, this);
    } catch (err) {
      this.restoreSourceState(priorSourceState);
      throw err;
    }
  }

  private withoutOutputSources(entries: FileEntry[]): FileEntry[] {
    const inOutput = outputSourceGuard(this.rootDir!, this.structuralExclude);
    const refused: ManifestDiagnostic[] = [];
    const kept = entries.filter((entry) => {
      const outputDir = inOutput(resolve(this.rootDir!, entry.path));
      if (outputDir === null) return true;
      refused.push(outputSourceDiagnostic(entry.path, outputDir));
      return false;
    });
    this.surfaceHostDiagnostics(refused);
    return kept;
  }

  private snapshotSourceState() {
    return {
      sourceIdentity: this.sourceIdentity,
      externalRootOwners: new Map(
        [...this.externalRootOwners].map(([root, owners]) => [
          root,
          new Set(owners),
        ])
      ),
      externalRootExtensions: new Map(this.externalRootExtensions),
      externalWatchRoots: [...this.externalWatchRoots],
      externalInventory: new Map(
        [...this.externalInventory].map(([root, inventory]) => [
          root,
          new Map(inventory),
        ])
      ),
      lastPackageMap: this.lastPackageMap,
      externalDirOwners: this.externalDirOwners,
      externalFileOwners: this.externalFileOwners,
      externalSourceEntries: this.externalSourceEntries,
      externalSourceSideEffects: this.externalSourceSideEffects,
      externalPackageDirs: this.externalPackageDirs,
      externalLinkedDirs: this.externalLinkedDirs,
      externalOutputDirs: this.externalOutputDirs,
      ingestionFailureDiagnostics: this.ingestionFailureDiagnostics,
    };
  }

  private restoreSourceState(
    snapshot: ReturnType<ExtractionSession['snapshotSourceState']>
  ): void {
    Object.assign(this, snapshot);
  }

  private loadSystemUnder(context: SessionResolutionContext): SystemConfig {
    return loadSystemConfig(() => this.engine(), {
      systemPath: resolve(this.rootDir!, this.options.system),
      systemExport: this.options.systemExport,
      rootDir: this.rootDir!,
      prefix: this.options.prefix,
      prefixContextualVars: this.options.prefixContextualVars,
      conditions: context.conditions,
      workspaces: context.workspaces,
      extensions: context.extensions,
      instances: context.instances,
      cache: {
        directory: this.systemLoadCacheDir,
        report: (outcome) =>
          this.log(
            `system load (${context.conditions.join(', ') || 'default conditions'}): ${outcome}`
          ),
      },
    });
  }

  private async readKitInstances(
    context: SessionResolutionContext,
    systemPath: string
  ): Promise<KitInstanceRead> {
    const rootDir = this.rootDir!;
    const resolver = discoveryResolver(this.hostResolve, this.engine(), {
      rootDir,
      conditions: context.conditions,
      workspaces: context.workspaces,
      extensions: context.extensions,
    });
    const answers = new Map<string, Promise<string | null>>();
    const hostAnswer = (specifier: string): Promise<string | null> => {
      let answer = answers.get(specifier);
      if (answer === undefined) {
        answer = resolver.resolveSpecifier(specifier);
        answers.set(specifier, answer);
      }
      return answer;
    };
    const diagnostics: ManifestDiagnostic[] = [];
    const kitMembers = new Map<string, string>();
    const systemPackageRoot = findPackageRoot(systemPath);
    const packageNames = await extractSystemFilePackages(
      systemPath,
      this.engine(),
      (diagnostic) => diagnostics.push(diagnostic),
      (specifier, importer) =>
        findPackageRoot(importer) === systemPackageRoot
          ? hostAnswer(specifier)
          : resolver.loaderResolve(specifier, dirname(importer)),
      context.extensions,
      kitMembers
    );
    const instances = new Map<string, string>();
    if (resolver.hostFirst) {
      const locate = nativePackageLocator(this.engine(), context.workspaces);
      const roots = new Map<string, Set<string>>();
      for (const specifier of packageNames) {
        if (!isPackageSpecifier(specifier)) continue;
        const name = bareSpecifierPackageName(specifier);
        const member = kitMembers.get(specifier);
        const answer = member ?? (await hostAnswer(specifier));
        if (answer === null) continue;
        const located = locate(
          name,
          member === undefined ? rootDir : dirname(member)
        );
        const root = realPath(
          packageInstanceOf(answer, located || null, rootDir)
        );
        roots.set(name, (roots.get(name) ?? new Set()).add(root));
      }
      for (const [name, reached] of roots) {
        if (reached.size === 1) {
          instances.set(name, [...reached][0]!);
          continue;
        }
        const shown = [...reached]
          .map((root) => relative(rootDir, root).split(sep).join('/'))
          .join(' and ');
        throw new DiagnosticFailure(
          `[animus] ${SYSTEM_INSTANCE_MISMATCH} — ${name}: the system reaches '${name}' as two instances, ${shown}, and Animus evaluates one instance of a package for the whole system, so the system it evaluates and the source the bundle serves cannot agree — make the system and its kits resolve '${name}' to one instance`
        );
      }
    }
    return {
      resolver: { ...resolver, resolveSpecifier: hostAnswer },
      packageNames,
      kitMembers,
      diagnostics,
      instances: Object.fromEntries(instances),
    };
  }

  private hostResolutionContext(): SessionResolutionContext {
    return {
      conditions: this.conditions,
      workspaces: declaredWorkspacePackages(this.rootDir!),
      extensions: this.extensionPolicy,
    };
  }

  private resolutionContextText(
    instances: Readonly<Record<string, string>>
  ): string {
    return JSON.stringify([
      this.conditions,
      extensionPolicyJson(this.extensionPolicy),
      Object.entries(instances).sort(([a], [b]) => (a < b ? -1 : 1)),
    ]);
  }

  private resolutionContextLabel(
    instances: Readonly<Record<string, string>>
  ): string {
    const kits = Object.entries(instances)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, root]) => `${name} → ${relative(this.rootDir!, root)}`);
    return (
      `${this.driverLabel} with conditions [${this.conditions.join(', ')}] ` +
      `and extension order ${this.extensionPolicy.resolverVersion}` +
      (kits.length > 0 ? ` and kit instances [${kits.join(', ')}]` : '')
    );
  }

  async agreeWithSystemAuthority(): Promise<void> {
    let authority = getSystemAuthority(this.key);
    if (authority === null) return;
    let hostContext: SessionResolutionContext;
    let instances: Readonly<Record<string, string>>;
    for (let read = 1; ; read++) {
      hostContext = this.hostResolutionContext();
      instances = await instancesOf(
        this.readKitInstances(
          hostContext,
          resolve(this.rootDir!, this.options.system)
        )
      );
      const current = getSystemAuthority(this.key);
      if (current === null) return;
      const settled =
        current.context === authority.context &&
        current.identity === authority.identity;
      authority = current;
      if (settled) break;
      if (read === AUTHORITY_READS) {
        throw new SessionConfigurationConflict(
          this.key,
          current.label,
          this.resolutionContextLabel(instances),
          [
            `the build's system, committed again under another context or system during each of ${AUTHORITY_READS} checks`,
          ],
          'A participant agrees only with a settled system: let the build ' +
            'finish loading it, then check again.'
        );
      }
    }
    const context = this.resolutionContextText(instances);
    if (context === authority.context) return;
    let own = authority.others.get(context);
    if (own === undefined) {
      own = systemLoad(this.loadSystemUnder({ ...hostContext, instances }));
      authority.others.set(context, own);
    }
    if (own.identity === authority.identity) return;
    const shared = new Set(authority.dependencies);
    const mine = new Set(own.dependencies);
    const differing = [
      ...authority.dependencies.filter((path) => !mine.has(path)),
      ...own.dependencies.filter((path) => !shared.has(path)),
    ].map((path) => relative(this.rootDir!, path));
    throw new SessionConfigurationConflict(
      this.key,
      authority.label,
      this.resolutionContextLabel(instances),
      differing.length > 0
        ? [`system modules ${differing.join(', ')}`]
        : ['the evaluated system'],
      'Every participant of one build must evaluate the same system: give ' +
        'each compiler conditions and kit aliases that select the same ' +
        'system modules.'
    );
  }

  close(): void {
    this.releasePublicationClaim?.();
    this.releasePublicationClaim = null;
    this.hostSuppliedKeys.clear();
    if (this.joinedKey === null || this.participant === null) return;
    if (getOwningWatchSession(this.joinedKey) === this) {
      setOwningWatchSession(this.joinedKey, null);
    }
    leaveSession(this.joinedKey, this.participant);
    this.participant = null;
    this.detached = true;
  }

  reattach(): void {
    if (!this.detached) return;
    this.detached = false;
    this.system = null;
    this.joinedKey = null;
  }

  async catchUp(): Promise<boolean> {
    if (getManifestJson(this.key) === null) return false;
    await this.awaitObservation(this.recordRescan());
    return true;
  }

  private recordRescan(): number {
    const queue = observationQueue(this.key);
    queue.rescan = true;
    const revision = ++queue.revision;
    queue.revisions.set(revision, null);
    return revision;
  }

  resetForHmr(): void {
    resetAnalysisStartedPromise(this.key);
    this.artifactRecords = { manifest: null, inputs: null, styles: null };
    this.lastSystemPropsHash = null;
  }

  private pendingFromBatch(changes: WatchChanges): Array<[string, string]> {
    const { excludeMatcher, extensionsSet } = this.scanConfig;
    const pending: Array<[string, string]> = [];
    for (const path of changes.modifiedFiles ?? []) {
      const classified = this.classifyWatchPath(path, {
        excludeMatcher,
        extensionsSet,
      });
      if (!classified) continue;
      try {
        pending.push([
          classified.key,
          contentHash(
            changes.sources?.get(path) ?? readFileSync(path, 'utf-8')
          ),
        ]);
      } catch {}
    }
    return pending;
  }

  private reconcileExternalRoots(changes: WatchChanges): WatchChanges {
    const identity = this.sourceIdentity;
    if (!identity) return changes;
    if (!changes.modifiedFiles && !changes.removedFiles) return changes;
    if (this.externalWatchRoots.length === 0) return changes;

    const { extensionsSet } = this.scanConfig;
    const dirtyRoots = new Set<string>();
    const modified = new Set<string>();
    const removed = new Set<string>();

    const rootHitFor = (path: string): string | null => {
      const containing = identity.containingExternalRoot(path);
      if (!containing) return null;
      try {
        return statSync(path).isDirectory() ? containing : null;
      } catch {
        return identity.resolveDeletedSourceId(path) ? null : containing;
      }
    };

    for (const path of changes.modifiedFiles ?? []) {
      const root = rootHitFor(path);
      if (root) dirtyRoots.add(root);
      else modified.add(path);
    }
    for (const path of changes.removedFiles ?? []) {
      const root = rootHitFor(path);
      if (root) dirtyRoots.add(root);
      else removed.add(path);
    }

    for (const root of dirtyRoots) {
      const previous =
        this.externalInventory.get(root) ??
        new Map<string, { hash: string; abs: string }>();
      const seen = new Set<string>();
      const walked = walkPackageSources(
        root,
        this.externalRootExtensions.get(root) ?? extensionsSet,
        this.reportUndiscoverable(this.rootDir!)
      );
      if (walked.length === 0 && previous.size > 0) {
        this.warn(
          `external root rewalk found no files under ${root} while its ` +
            `inventory holds ${previous.size} — reconciling as full deletion`
        );
      }
      for (const abs of walked) {
        const resolved = identity.resolveSourceId(abs);
        if (!resolved || resolved.owningRoot !== root) continue;
        seen.add(resolved.sourceKey);
        let rawHash: string;
        try {
          rawHash = contentHash(readFileSync(abs, 'utf-8'));
        } catch {
          modified.add(abs);
          continue;
        }
        if (
          previous.get(resolved.sourceKey)?.hash !== rawHash ||
          this.ingestionFailureDiagnostics.some(
            (diagnostic) => diagnostic.file === resolved.sourceKey
          )
        ) {
          modified.add(abs);
        }
      }
      for (const [key, entry] of previous) {
        if (!seen.has(key)) removed.add(entry.abs);
      }
    }

    return {
      modifiedFiles: modified,
      removedFiles: removed,
      sources: changes.sources,
    };
  }

  private classifyWatchPath(
    absPath: string,
    scan: { excludeMatcher: ExcludeMatcher; extensionsSet: ReadonlySet<string> }
  ): { key: string; owningRoot: string | null } | null {
    const ext = extname(absPath);
    const rootDir = this.rootDir!;
    const external =
      this.sourceIdentity?.containingExternalRoot(absPath) != null
        ? this.sourceIdentity.resolveSourceId(absPath)
        : null;
    if (external === null && isPathWithinRoot(rootDir, absPath)) {
      if (!scan.extensionsSet.has(ext)) return null;
      const rel = relative(rootDir, absPath);
      if (scan.excludeMatcher.matches(absPath, rel)) {
        return null;
      }
      return { key: rel, owningRoot: null };
    }
    const resolved = external ?? this.sourceIdentity?.resolveSourceId(absPath);
    if (!resolved) return null;
    if (resolved.owningRoot === null) {
      if (!scan.extensionsSet.has(ext)) return null;
      if (
        scan.excludeMatcher.matches(
          resolve(rootDir, resolved.sourceKey),
          resolved.sourceKey
        )
      ) {
        return null;
      }
      return { key: resolved.sourceKey, owningRoot: null };
    }
    const rootExtensions =
      this.externalRootExtensions.get(resolved.owningRoot) ??
      scan.extensionsSet;
    if (!rootExtensions.has(ext)) return null;
    if (isExcludedPackageRelativePath(resolved.pathInRoot)) {
      return null;
    }
    return { key: resolved.sourceKey, owningRoot: resolved.owningRoot };
  }

  private async runIncrementalPipeline(
    fileEntries: FileEntry[],
    pending: Array<[string, string]> = []
  ): Promise<void> {
    const bt: Record<string, number> = {};
    const pipelineStart = this.now();

    await this.analyzeAndEmit(
      fileEntries,
      this.lastPackageMap,
      true,
      bt,
      pipelineStart,
      pending
    );
  }

  private async analyzeAndEmit(
    fileEntries: FileEntry[],
    packageMap: Record<string, string>,
    devMode: boolean,
    bt: Record<string, number>,
    pipelineStart: number,
    pending: Array<[string, string]> = []
  ): Promise<void> {
    this.beginStatusAttempt();
    this.debouncePending.clear();
    this.writeAnalysisStatus('starting', pending);
    try {
      await this.analyzeAndEmitAttempt(
        fileEntries,
        packageMap,
        devMode,
        bt,
        pipelineStart,
        pending
      );
      this.firstEmissionComplete = true;
      this.writeAnalysisStatus('idle', []);
    } catch (err) {
      if (!(err instanceof SkippedSourcesWanted)) {
        this.writeAnalysisStatus('failed', pending, String(err));
      }
      throw err;
    }
  }

  private engineDevMode(pipelineDefault: boolean): boolean {
    if (this.options.mode !== undefined) {
      return this.options.mode === 'development';
    }
    return pipelineDefault;
  }

  private async analyzeAndEmitAttempt(
    fileEntries: FileEntry[],
    packageMap: Record<string, string>,
    devMode: boolean,
    bt: Record<string, number>,
    pipelineStart: number,
    pending: Array<[string, string]>
  ): Promise<void> {
    const system = this.system!;

    const analysisOptions = {
      fileEntries,
      packageMap,
      system,
      emitter: {
        runtimeImport: this.runtimeImport,
        cssModuleId: this.delivery.cssModuleId,
        systemPropsModuleId:
          this.delivery.systemPropsModuleId === SESSION_ARTIFACT
            ? systemPropsPath(this.sessionDir)
            : this.delivery.systemPropsModuleId,
        shortClassPrefix: this.options.shortClassNames?.prefix,
        slotProvenance: this.verbose,
      },
      pathAliasesJson: this.pathAliasesJson,
      staticCssJson: this.staticCssJson,
      externalDirs: this.externalPackageDirs.map((dir) =>
        relative(this.rootDir!, dir)
      ),
      rootDir: this.rootDir!,
      assets: this.assetClassification,
      adapted: this.ingestionAdapted,
      loadExpander: this.loadExpander,
      gitSkip: this.scanConfig.git.readings(
        this.extensionPolicy,
        this.scanConfig.excluded
      ),
      devMode: this.engineDevMode(devMode),
      analysisContext: {
        skippedSources: [
          ...this.skippedSources,
          ...this.ingestionFailureDiagnostics.map((d) => d.file),
        ].map((file) =>
          isAbsolute(file) ? relative(this.rootDir!, file) : file
        ),
        unbundledComputedImports: this.host.unbundledComputedImports,
        openings: [...this.ingestionOpenings],
        propOrder: this.options.lintFiles === true,
        exclude: this.options.exclude ?? REPLACEABLE_DEFAULT_EXCLUDE,
        foreignPackages: this.foreignPackages,
        packageDirs: this.externalPackageDirs.map((dir) =>
          relative(this.rootDir!, dir)
        ),
        linkedDirs: this.externalLinkedDirs.map((dir) =>
          relative(this.rootDir!, dir)
        ),
        outputDirs: this.externalOutputDirs.map((dir) =>
          relative(this.rootDir!, dir)
        ),
        extensions: this.extensionPolicy,
        configFiles: this.buildConfigFiles.map((file) =>
          relative(this.rootDir!, file).split(sep).join('/')
        ),
        systemModules: [
          ...new Set(
            [
              resolve(this.rootDir!, this.options.system),
              ...this.systemDependencyPaths,
            ].map((file) => relative(this.rootDir!, file).split(sep).join('/'))
          ),
        ],
        closedDynamicImports: (this.options.closedDynamicImports ?? []).map(
          (site) => ({
            ...site,
            importer: relative(
              this.rootDir!,
              resolve(this.rootDir!, site.importer)
            )
              .split(sep)
              .join('/'),
          })
        ),
        fontPreloads: this.options.fontPreloads,
      },
    };

    this.writeAnalysisStatus('analyzing', pending);
    const replay: AnalysisReplay = {
      ...analysisOptions,
      strict: this.options.strict,
      diagnostics: this.options.diagnostics,
      extraDiagnostics: [
        ...this.ingestionFailureDiagnostics,
        ...(await this.compareAliasesWithHost(fileEntries)),
      ],
      kitDescriptors: this.kitDescriptors,
      targetSupport: this.targetSupport(),
      ...(devMode && { unitFallback: this.unitFallback }),
    };
    const result = runProjectAnalysis(() => this.engine(), {
      ...replay,
      warn: (message) => this.warn(message),
      info: (message) => this.log(message),
      reportErrors: this.reportErrors(),
      ...(this.options.lintFiles === true && {
        onDiagnostics: (diagnostics: readonly ManifestDiagnostic[]) =>
          this.publishDiagnostics(fileEntries, diagnostics),
      }),
    });
    this.lastAnalysisInputs = result.inputs;
    this.lastAnalysis = replay;
    if (result.manifest) {
      assertRuntimeImportSuppliesTerminals(this.runtimeImport, result.manifest);
    }

    enforceExternalTokenContracts(
      {
        diagnostics: result.manifest?.diagnostics,
        fileOwners: this.externalFileOwners,
        dirOwners: this.externalDirOwners,
        sourceThemeManifestsJson: system.sourceThemeManifestsJson,
      },
      (message) => this.warn(message),
      this.hostPolicy()
    );

    bt.jsonSerialize = result.timings.serializeMs;
    bt.rustExtract = result.timings.extractMs;
    bt.probeEvidence = result.timings.probeEvidenceMs;
    bt.jsonParse = result.timings.parseMs;

    const manifest = result.manifest;
    this.lastComponentCount = Object.keys(manifest?.components ?? {}).length;

    const analysisMs =
      (bt.jsonSerialize ?? 0) + (bt.rustExtract ?? 0) + (bt.jsonParse ?? 0);
    if (!devMode) bt.analysis = analysisMs;
    if (manifest?.report && claimReport(this.key, 'extraction')) {
      this.log(
        `Extracted ${manifest.report.components_extracted ?? '?'}/${manifest.report.components_total ?? '?'} components (${analysisMs}ms)`
      );
    }

    const { sheets, fontPreloads } = this.substituteAssetReferences(
      {
        variableCss: system.variableCss,
        globalCss: result.globalCss,
        componentCss: result.componentCss,
      },
      manifest?.font_preloads?.map(({ names: _names, ...preload }) => preload),
      !devMode || this.staleAssetPruning === 'every-cycle'
    );
    this.reportCostlyFontPreloads(manifest?.font_preloads);

    const { declaration, variables, body } = assembleStylesheet({
      layers: this.options.layers,
      ...sheets,
      split: true,
    });

    this.lightning ??= this.hostLightning ?? {
      targets: resolveLightningTargets(this.options.targets, this.rootDir!),
      features: {},
    };
    const processedBody = postProcessCss(body, {
      minify: this.options.minify ?? this.startupMode === 'production',
      ...this.lightning,
      keepDirSelector: this.options.keepDirSelector,
      reportFailure: (diagnostic) => this.surfaceHostDiagnostics([diagnostic]),
      onLoweredDir: () => {
        const diagnostic = loweredDirDiagnostic(
          "Animus's CSS post-processing",
          'targets'
        );
        const policy = this.hostPolicy();
        if (
          effectiveLevel(diagnostic, policy) === 'error' ||
          claimReport(this.key, 'lowered-dir')
        ) {
          surfaceManifestDiagnostics(
            { diagnostics: [diagnostic] },
            (message) => this.warn(message),
            policy
          );
        }
      },
    });

    const fullCss = [declaration, variables, processedBody]
      .filter(Boolean)
      .join('\n');
    if (!this.hostSubstitutesAssets) {
      reportSurvivingAssetPlaceholders(
        fullCss,
        (message) => this.warn(message),
        this.hostPolicy()
      );
    }
    reportSurvivingAssetPlaceholders(
      generatedModuleCode(manifest),
      (message) => this.warn(message),
      this.hostPolicy(),
      'generated runtime modules'
    );

    const systemPropsContent = buildSystemPropsModule({
      systemPropMapJson: JSON.stringify(manifest?.system_prop_map ?? {}),
      groupRegistryJson: system.groupRegistryJson,
      dynamicProps: manifest?.dynamic_props ?? {},
      admittedTransforms: manifest?.admitted_transforms ?? {},
      typedSystemProps: manifest?.typed_system_props ?? [],
      runtimeTables: manifest?.runtime_tables,
      propNameLists: manifest?.prop_name_lists,
      supersededBy: manifest?.superseded_by,
    });

    this.writeAnalysisStatus('committing', pending);

    const epoch = hashReplacementPlans(
      snapshotFilePlans(manifest),
      systemPropsContent
    );
    if (this.lastCommit === null) {
      this.lastCommit = this.seedCommitFromDisk();
    }
    const generation = (this.lastCommit?.generation ?? 0) + 1;

    const manifestJson = this.persistArtifacts
      ? result.fullManifestJson()
      : result.manifestJson;
    this.publishPayloadArtifact(
      'manifest',
      MANIFEST_ARTIFACT,
      manifestJson,
      epoch,
      generation,
      envelopeJsonArtifact
    );
    if (this.persistAnalysisInputs) {
      this.publishPayloadArtifact(
        'inputs',
        ANALYSIS_INPUTS_ARTIFACT,
        JSON.stringify({
          analyzedHashes: Object.fromEntries(
            fileEntries.map((entry) => [entry.path, entry.hash])
          ),
          ...result.inputs,
        }),
        epoch,
        generation,
        envelopeJsonArtifact
      );
    }
    this.publishPayloadArtifact(
      'styles',
      STYLES_ARTIFACT,
      fullCss,
      epoch,
      generation,
      envelopeCssArtifact
    );

    if (devMode) {
      const systemPropsHash = contentHash(systemPropsContent);
      if (systemPropsHash !== this.lastSystemPropsHash) {
        this.writeSessionArtifact(SYSTEM_PROPS_ARTIFACT, systemPropsContent);
        this.lastSystemPropsHash = systemPropsHash;
      }
    } else {
      this.writeSessionArtifact(SYSTEM_PROPS_ARTIFACT, systemPropsContent);
    }
    if (this.writesFontPreloadsModule)
      this.writeFontPreloadsModule(fontPreloads);

    this.publishAnalysisCommit(epoch, generation);
    if (manifest) {
      this.publishLintFiles(manifest, fileEntries, system, () =>
        this.persistArtifacts ? manifestJson : result.fullManifestJson()
      );
    }
    this.publishReplacementEpoch(epoch);
    this.stagedPublication = {
      manifest,
      manifestJson,
      analysisGlobalCss: sheets.globalCss,
      analysisComponentCss: sheets.componentCss,
      fontPreloads,
      styles: fullCss,
      systemPropsModule: systemPropsContent,
      system,
      packageMap,
      analyzedHashes: new Map(
        fileEntries.map((entry) => [entry.path, entry.hash])
      ),
      packageReadRecord: this.packageReadRecord,
      replacementEpoch: epoch,
    };

    bt.total = this.elapsed(pipelineStart);
    logBuildTimings(
      bt,
      manifest?.timing,
      (msg) => this.logger.info(`[animus] ${msg}`),
      this.timed,
      result.timings.engine
    );
    if (manifest?.slot_provenance) {
      const lines = slotProvenanceLines(
        manifest.slot_provenance,
        manifest.components
      );
      for (const line of lines) {
        this.log(line);
      }
    }
  }

  private beginStatusAttempt(): void {
    if (!this.statusAttemptOpen) {
      this.statusAttemptId += 1;
      this.statusAttemptOpen = true;
    }
  }

  private async compareAliasesWithHost(
    fileEntries: FileEntry[]
  ): Promise<ManifestDiagnostic[]> {
    const record = packageReadRecord({
      rootDir: this.rootDir!,
      roots: this.packageInstances,
      redirected: new Set(this.externalSourceEntries.keys()),
      analysed: fileEntries.map((entry) => entry.path),
      rendersBuilder: (file) => this.rendersBuilder(file),
    });
    this.packageReadRecord = record;
    const { moduleSpecifiers } = this.engine();
    if (this.host.noBundler) return [];
    if (this.hostResolve === null || moduleSpecifiers === undefined) {
      this.log('path aliases: no host resolver, comparison unavailable');
      return [];
    }
    try {
      const { findings, unavailable } = await compareAliases({
        rootDir: this.rootDir!,
        fileEntries,
        pathAliasesJson: this.pathAliasesJson,
        order: this.extensionPolicy,
        readings: {
          isAsset: this.assetClassification.isAsset,
          adapted: this.ingestionAdapted,
        },
        moduleSpecifiers,
        resolve: this.hostResolve,
        cache: this.aliasCache,
        packages: record,
      });
      for (const finding of findings) {
        record.reported.add(`${finding.file}\0${finding.component}`);
      }
      if (unavailable > 0) {
        this.log(
          `path aliases: ${unavailable} aliased import(s) the host's resolver failed on are unavailable, not agreeing`
        );
      }
      return findings;
    } catch (error) {
      this.log(`path aliases: comparison unavailable (${String(error)})`);
      return [];
    }
  }

  private rendersBuilder(file: string): boolean {
    if (!isEngineTransformExtension(file)) return false;
    const extract = this.engine().extractModuleFacts;
    const path = relative(this.rootDir!, file);
    try {
      const facts = parseInternalWire<ExtractModuleFactsResult>(
        extract(
          JSON.stringify([{ path, source: readFileSync(file, 'utf-8') }])
        ),
        'module facts'
      ).files[path];
      return (
        facts === undefined || facts.parsePanicked || facts.chains.length > 0
      );
    } catch {
      return true;
    }
  }

  reportHostResolution(
    importer: string,
    request: string,
    resolved: string
  ): void {
    const record = getSharedPackageReadRecord(this.key);
    if (record === null) return;
    const finding = packageInstanceFinding(
      record,
      relative(record.rootDir, importer).split(sep).join(posix.sep),
      request,
      resolved
    );
    if (finding === null) return;
    const key = `${finding.file}\0${finding.component}`;
    if (record.reported.has(key)) return;
    record.reported.add(key);
    this.surfaceHostDiagnostics([finding]);
  }

  private writeAnalysisStatus(
    state: AnalysisStatus['state'],
    pending: Array<[string, string]>,
    diagnostic?: string
  ): void {
    const status: AnalysisStatus = {
      schema: 2,
      sessionId: this.sessionId,
      attemptId: this.statusAttemptId,
      state,
      pending,
      deadlineAt: Date.now() + COALESCING_WINDOW_MS + STATUS_WATCHDOG_MS,
    };
    if (diagnostic !== undefined) status.diagnostic = diagnostic;
    status.ready = this.firstEmissionComplete;
    this.writeSessionArtifact(ANALYSIS_STATUS_ARTIFACT, JSON.stringify(status));
    if (state === 'idle' || state === 'failed') {
      this.statusAttemptOpen = false;
    }
  }

  noteDebouncedWatchEvents(absPaths: Iterable<string>): void {
    if (!this.rootDir) return;
    const additions = this.pendingFromBatch({
      modifiedFiles: new Set(absPaths),
    });
    if (additions.length === 0) return;
    this.beginStatusAttempt();
    for (const [key, hash] of additions) this.debouncePending.set(key, hash);
    if (this.debounceStatusWriteScheduled) return;
    this.debounceStatusWriteScheduled = true;
    queueMicrotask(() => {
      this.debounceStatusWriteScheduled = false;
      if (this.debouncePending.size === 0) return;
      try {
        this.writeAnalysisStatus('debouncing', [
          ...this.debouncePending.entries(),
        ]);
      } catch (err) {
        this.warn(`debounce status write failed: ${String(err)}`);
      }
    });
  }

  private debounceStatusWriteScheduled = false;

  private publishPayloadArtifact(
    key: 'manifest' | 'inputs' | 'styles',
    name: string,
    payload: string,
    epoch: string,
    generation: number,
    wrap: (payload: string, envelopeJson: string) => string
  ): void {
    this.artifactRecords[key] ??= this.seedPayloadRecord(
      key,
      name,
      payload,
      wrap
    );
    const held = this.heldPayload(key, payload);
    if (this.artifactRecords[key]?.payload === held) return;
    const envelope: SessionEnvelope = {
      sessionId: this.sessionId,
      generation,
      replacementEpoch: epoch,
    };
    const bytes = wrap(payload, JSON.stringify(envelope));
    this.writeSessionArtifact(name, bytes);
    this.artifactRecords[key] = {
      payload: held,
      diskHash: artifactHash(this.engine(), bytes),
    };
  }

  private heldPayload(
    key: 'manifest' | 'inputs' | 'styles',
    payload: string
  ): string {
    return key === 'inputs' ? artifactHash(this.engine(), payload) : payload;
  }

  private seedPayloadRecord(
    key: 'manifest' | 'inputs' | 'styles',
    name: string,
    payload: string,
    wrap: (payload: string, envelopeJson: string) => string
  ): ArtifactWriteRecord | null {
    let bytes: string;
    try {
      bytes = readFileSync(join(this.sessionDir, name), 'utf-8');
    } catch {
      return null;
    }
    let envelope: SessionEnvelope | undefined;
    try {
      envelope =
        key === 'styles' ? readCssEnvelope(bytes) : readJsonEnvelope(bytes);
    } catch {
      return null;
    }
    if (!envelope || wrap(payload, JSON.stringify(envelope)) !== bytes) {
      return null;
    }
    return {
      payload: this.heldPayload(key, payload),
      diskHash: artifactHash(this.engine(), bytes),
    };
  }

  private seedCommitFromDisk(): AnalysisCommit | null {
    try {
      const parsed = JSON.parse(
        readFileSync(analysisCommitPath(this.sessionDir), 'utf-8')
      ) as AnalysisCommit;
      return parsed.schema === 1 &&
        parsed.sessionId === this.sessionId &&
        typeof parsed.generation === 'number'
        ? parsed
        : null;
    } catch {
      return null;
    }
  }

  private publishAnalysisCommit(epoch: string, generation: number): void {
    const manifestHash = this.artifactRecords.manifest?.diskHash ?? '';
    const inputsHash = this.persistAnalysisInputs
      ? (this.artifactRecords.inputs?.diskHash ?? '')
      : undefined;
    const stylesHash = this.artifactRecords.styles?.diskHash ?? '';
    const prev = this.lastCommit;
    if (
      prev !== null &&
      prev.manifestHash === manifestHash &&
      prev.inputsHash === inputsHash &&
      prev.stylesHash === stylesHash &&
      prev.replacementEpoch === epoch
    ) {
      return;
    }
    const commit: AnalysisCommit = {
      schema: 1,
      sessionId: this.sessionId,
      generation,
      replacementEpoch: epoch,
      manifestHash,
      stylesHash,
    };
    if (inputsHash !== undefined) commit.inputsHash = inputsHash;
    this.writeSessionArtifact(ANALYSIS_COMMIT_ARTIFACT, JSON.stringify(commit));
    this.lastCommit = commit;
  }

  private publishReplacementEpoch(epoch: string): void {
    if (!this.persistArtifacts) {
      this.lastEpochValue = epoch;
      return;
    }
    const onDisk = this.diskEpochValue();
    if (this.lastEpochValue === null) {
      this.lastEpochValue = onDisk;
    }
    if (epoch !== onDisk) {
      this.writeSessionArtifact(
        REPLACEMENT_EPOCH_ARTIFACT,
        JSON.stringify({ schema: 1, sessionId: this.sessionId, epoch })
      );
    }
    if (epoch !== this.lastEpochValue) {
      this.lastEpochValue = epoch;
      this.reconcileSiblingEpochs(epoch);
    }
  }

  private siblingListing: { mtimeMs: number; entries: string[] } | null = null;

  private reconcileSiblingEpochs(epoch: string): void {
    const rootPath = sessionsRootDir(this.rootDir!);
    let entries: string[];
    try {
      const mtimeMs = statSync(rootPath).mtimeMs;
      if (this.siblingListing?.mtimeMs === mtimeMs) {
        entries = this.siblingListing.entries;
      } else {
        entries = readdirSync(rootPath);
        this.siblingListing = { mtimeMs, entries };
      }
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry === this.sessionId) continue;
      const siblingDir = join(rootPath, entry);
      const siblingEpochPath = join(siblingDir, REPLACEMENT_EPOCH_ARTIFACT);
      try {
        const parsed = JSON.parse(readFileSync(siblingEpochPath, 'utf-8')) as {
          epoch?: string;
        };
        if (parsed.epoch === epoch) continue;
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') continue;
      }
      const ownerPid = this.liveSiblingOwnerPid(siblingDir);
      if (ownerPid !== null) {
        this.warn(
          `sibling session ${entry} still has a live owner (pid ${ownerPid}) ` +
            `and its replacement epoch disagrees with this session's ` +
            `(${epoch}) — leaving its epoch artifact in place`
        );
        continue;
      }
      try {
        unlinkSync(siblingEpochPath);
      } catch {}
    }
  }

  private liveSiblingOwnerPid(siblingDir: string): number | null {
    const build = basename(siblingDir);
    if (findSession(sessionKey(build, this.rootDir!)) !== undefined) {
      return process.pid;
    }
    let claim: ReturnType<typeof readCliLockRecord>;
    try {
      claim = readCliLockRecord(siblingDir);
    } catch {
      return null;
    }
    if (claim.kind !== 'held') return null;
    if (claim.record.pid === process.pid) return null;
    return checkLockLiveness(claim.record).live ? claim.record.pid : null;
  }

  private diskEpochValue(): string | null {
    try {
      const parsed = JSON.parse(
        readFileSync(replacementEpochPath(this.sessionDir), 'utf-8')
      ) as {
        schema?: number;
        epoch?: string;
      };
      return parsed.schema === 1 && typeof parsed.epoch === 'string'
        ? parsed.epoch
        : null;
    } catch {
      return null;
    }
  }

  private cliWriterHoldsLock(animusDir: string): boolean {
    const lock = readCliLockRecord(animusDir);
    if (lock.kind === 'none') return false;
    return lock.kind === 'indeterminate' || checkLockLiveness(lock.record).live;
  }

  private runSessionStartHygiene(): void {
    if (this.sessionStartHygieneDone || !this.persistArtifacts) return;
    this.sessionStartHygieneDone = true;
    const animusDir = join(this.rootDir!, ANIMUS_ARTIFACT_DIR);
    const isCliPublishedSet =
      this.cliWriterHoldsLock(animusDir) ||
      verifyCommitRecord(animusDir).length === 0;
    const cliPublishedNames: readonly string[] = [
      MANIFEST_ARTIFACT,
      STYLES_ARTIFACT,
      SYSTEM_PROPS_ARTIFACT,
    ];
    for (const name of LEGACY_FLAT_ARTIFACTS) {
      if (isCliPublishedSet && cliPublishedNames.includes(name)) continue;
      try {
        unlinkSync(join(animusDir, name));
      } catch {}
    }
    if (!isCliPublishedSet) {
      try {
        unlinkSync(join(animusDir, CLI_COMMIT_ARTIFACT));
      } catch {}
    }
    let entries: string[];
    try {
      entries = readdirSync(sessionsRootDir(this.rootDir!));
    } catch {
      return;
    }
    const cutoff = Date.now() - SESSION_DIR_MAX_AGE_MS;
    for (const entry of entries) {
      if (entry === this.sessionId) continue;
      const dir = join(sessionsRootDir(this.rootDir!), entry);
      try {
        if (statSync(dir).mtimeMs >= cutoff) continue;
        if (this.liveSiblingOwnerPid(dir) !== null) continue;
        rmSync(dir, { recursive: true, force: true });
      } catch {}
    }
  }

  private writeFontPreloadsModule(preloads: readonly FontPreload[]): void {
    const content = fontPreloadsModule(preloads);
    let written: string | null = null;
    try {
      written = readFileSync(fontPreloadsPath(this.sessionDir), 'utf-8');
    } catch {}
    if (content !== written) {
      this.writeSessionArtifact(FONT_PRELOADS_ARTIFACT, content);
    }
  }

  private lintInputs(fileEntries: readonly FileEntry[]): LintInputs {
    return {
      rootDir: this.rootDir!,
      analysed: fileEntries,
      adapted: this.ingestionAdapted,
      witnesses: new Map([
        ...this.systemDependencyHashes,
        ...this.configInputHashes,
        ...this.buildConfigFiles.map((file): [string, string] => [
          file,
          fileHashOrEmpty(file),
        ]),
      ]),
    };
  }

  private writeLintFile(
    name: string,
    payload: PropOrderFile | DiagnosticsFile | TokensFile | UnusedFile
  ): boolean {
    const path = lintFilePath(this.rootDir!, name);
    const content = `${JSON.stringify(payload)}\n`;
    if (readTextOrNull(path) === content) return true;
    try {
      writeAtomically(path, content);
      return true;
    } catch (error) {
      this.warn(`lint file not written to ${path}: ${String(error)}`);
      return false;
    }
  }

  private publishDiagnostics(
    fileEntries: readonly FileEntry[],
    diagnostics: readonly ManifestDiagnostic[]
  ): void {
    if (this.rootDir === null) return;
    this.writeLintFile(
      DIAGNOSTICS_ARTIFACT,
      buildDiagnosticsFile(this.lintInputs(fileEntries), diagnostics, {
        levels: this.options.diagnostics,
        strict: this.options.strict,
      })
    );
  }

  private publishLintFiles(
    manifest: ProjectManifest,
    fileEntries: readonly FileEntry[],
    system: SystemConfig,
    fullManifestJson: () => string
  ): void {
    if (this.rootDir === null || this.options.lintFiles !== true) return;
    const inputs = this.lintInputs(fileEntries);
    const { fileFacts } = JSON.parse(
      fullManifestJson()
    ) as Partial<FullProjectManifest>;
    const written = [
      this.writeLintFile(
        PROP_ORDER_ARTIFACT,
        buildPropOrderFile(
          inputs.rootDir,
          manifest,
          fileEntries,
          inputs.witnesses,
          inputs.adapted
        )
      ),
      this.writeLintFile(
        TOKENS_ARTIFACT,
        buildTokensFile(inputs, manifest, fileFacts ?? {}, system)
      ),
      this.writeLintFile(UNUSED_ARTIFACT, buildUnusedFile(inputs, manifest)),
    ];
    if (written.every(Boolean)) {
      this.lintFilesWrittenTo = join(inputs.rootDir, ANIMUS_ARTIFACT_DIR);
    }
  }

  private writeSessionArtifact(name: string, content: string): void {
    if (this.persistArtifacts)
      writeAtomically(join(this.sessionDir, name), content);
  }

  private assetFingerprints(): AssetFingerprints {
    const { fingerprintFile, fingerprintBytes } = this.engine();
    return {
      ofFile: (path) =>
        fingerprintFile(path) ?? contentHash(readFileSync(path)),
      ofBytes: fingerprintBytes,
    };
  }

  private substituteAssetReferences(
    sheets: AssetSheets,
    preloads: FontPreload[] | undefined,
    pruneSuperseded: boolean
  ) {
    const specifiers = findSheetAssetSpecifiers(sheets);
    const assetsDir = join(this.sessionDir, SESSION_ASSETS_DIR);
    const expected = new Set<string>();
    this.assetDependencyPaths.clear();
    this.assetDependencyKeys.clear();

    if (this.hostSubstitutesAssets) {
      return { sheets, fontPreloads: preloads ?? [] };
    }
    const urlBySpecifier = new Map<string, string>();
    for (const specifier of specifiers) {
      const cached = this.assetCopyCache.get(specifier);
      if (cached && existsSync(join(assetsDir, cached.fileName))) {
        try {
          if (
            this.assetFingerprints().ofFile(cached.sourcePath) ===
            cached.fingerprint
          ) {
            this.trackAssetDependency(cached.sourcePath);
            expected.add(cached.fileName);
            urlBySpecifier.set(specifier, cached.url);
            continue;
          }
        } catch {}
      }
      const resolvedPath = this.resolveAssetSpecifier(specifier);
      if (!resolvedPath) {
        this.reportUnresolvableAsset(specifier);
        urlBySpecifier.set(specifier, specifier);
        continue;
      }
      const { fileName, bytes } = writeAssetCopy(resolvedPath, assetsDir);
      this.trackAssetDependency(resolvedPath);
      expected.add(fileName);
      const url = `./${SESSION_ASSETS_DIR}/${fileName}`;
      urlBySpecifier.set(specifier, url);
      this.assetCopyCache.set(specifier, {
        sourcePath: resolvedPath,
        fingerprint: this.assetFingerprints().ofBytes(bytes),
        fileName,
        url,
      });
    }

    if (pruneSuperseded) pruneStaleAssets(assetsDir, expected);

    return {
      sheets: substituteSheetAssets(sheets, urlBySpecifier),
      fontPreloads: substituteFontPreloads(preloads, urlBySpecifier),
    };
  }

  private reportCostlyFontPreloads(
    preloads: ManifestFontPreload[] | undefined
  ): void {
    const diagnostics = costlyFontPreloadDiagnostics(
      preloads,
      this.options.fontPreloads !== undefined,
      (specifier) => {
        const path = this.resolveAssetSpecifier(specifier);
        if (path === null) return undefined;
        try {
          return statSync(path).size;
        } catch {
          return undefined;
        }
      }
    ).filter((diagnostic) => {
      const key = `${diagnostic.component}\0${diagnostic.message}`;
      if (this.reportedFontPreloadCosts.has(key)) return false;
      this.reportedFontPreloadCosts.add(key);
      return true;
    });
    if (diagnostics.length === 0) return;
    this.surfaceHostDiagnostics(diagnostics);
  }

  private reportUnresolvableAsset(specifier: string): void {
    this.surfaceHostDiagnostics([unresolvableAssetDiagnostic(specifier)]);
  }

  private trackAssetDependency(path: string): void {
    this.assetDependencyPaths.add(path);
    for (const key of toWatchKeys(path)) this.assetDependencyKeys.add(key);
  }

  private resolveAssetSpecifier(specifier: string): string | null {
    const resolved = resolveAssetFile(
      specifier,
      this.rootDir!,
      this.pathAliasesJson
    );
    if (resolved) return resolved;

    const segments = specifier.split('/');
    const packageName = specifier.startsWith('@')
      ? segments.slice(0, 2).join('/')
      : segments[0];
    const subpath = specifier.slice(packageName.length + 1);
    if (!subpath) return null;
    const sourceEntry =
      this.externalSourceEntries.get(packageName) ??
      [...this.externalSourceEntries].find(
        ([declared]) =>
          declared === packageName || declared.startsWith(`${packageName}/`)
      )?.[1];
    if (sourceEntry) {
      const candidate = join(findPackageRoot(sourceEntry), subpath);
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }
}
