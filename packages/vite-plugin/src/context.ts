import {
  buildSystemPropsModule,
  builtInExtensionPolicy,
  builtInAssetClassification,
  contentHash,
  DEFAULT_EXTENSIONS,
  findSheetAssetSpecifiers,
  hostFinding,
  parseFilesJson,
  resolveAssetFile,
  resolveVerbosity,
  runStructuralSelfCheck,
  SELF_CHECK_FAILED,
  substituteAssetPlaceholders,
  substituteFontPreloads,
  substituteSheetAssets,
  surfaceManifestDiagnostics,
  unresolvableAssetDiagnostic,
  writeAssetCopy,
  toWatchKeys,
  withinAnyRoot,
} from '@animus-ui/extract/pipeline';
import {
  CoalescingWindow,
  createBuildId,
  EnvironmentBuilds,
  engineFactory,
  engineHandle,
  ExtractionSession,
  releaseEngineHandle,
  sessionKey,
} from '@animus-ui/extract/session';
import { existsSync, rmSync } from 'fs';
import { join } from 'path';

import {
  RESOLVED_COMPONENTS_ID,
  RESOLVED_CSS_ID,
  RESOLVED_FONT_PRELOADS_ID,
  RESOLVED_SYSTEM_PROPS_ID,
  VIRTUAL_CSS_ID,
  VIRTUAL_SYSTEM_PROPS_ID,
} from './constants';
import { HotUpdateEvents } from './hot-update-events';

import type { HostLightning } from './css';
import type { AnimusExtractOptions } from './index';
import type {
  AssetSheets,
  ExcludeMatcher,
  FontPreload,
  HostAssetClassification,
  HostExtensionPolicy,
  HostLoadExpander,
  DiagnosticPolicy,
  EngineApi,
  ManifestDiagnostic,
  ProjectManifest,
  SystemConfig,
  sourceKitDependencies,
  systemKitDependencies,
} from '@animus-ui/extract/pipeline';
import type {
  SessionKey,
  SessionOutcome,
  SessionPublication,
  WatchChanges,
} from '@animus-ui/extract/session';
import type { Logger, ResolvedConfig } from 'vite';

export type KitEngine = Parameters<typeof sourceKitDependencies>[1] &
  Parameters<typeof systemKitDependencies>[2];

function emptySystemConfig(): SystemConfig {
  return {
    propConfigJson: '{}',
    groupRegistryJson: '{}',
    scalesJson: '{}',
    variableMapJson: '{}',
    variableCss: '',
    contextualVarsJson: '{}',
    selectorAliasesJson: null,
    globalStyleBlocksJson: null,
    keyframesJson: null,
  };
}

export interface ObservedOutcome {
  outcome: SessionOutcome;
  systemPropsChanged: boolean;
}

const EMPTY_SYSTEM_PROPS_MODULE = buildSystemPropsModule({
  systemPropMapJson: '{}',
  groupRegistryJson: emptySystemConfig().groupRegistryJson,
  dynamicProps: {},
  admittedTransforms: {},
  typedSystemProps: [],
  runtimeTables: undefined,
});

const NO_SHEETS: AssetSheets = {
  variableCss: '',
  globalCss: '',
  componentCss: '',
};

export class PluginContext {
  readonly options: AnimusExtractOptions;
  readonly verbose: boolean;
  readonly tracing: boolean;

  isProd = false;
  development = false;
  emissionProd = false;
  get splitsStylesheet(): boolean {
    return this.isProd && this.options.stylesheets === 'split';
  }
  rootDir = '';
  cacheDir?: string;
  logger: Logger | null = null;

  lightning: HostLightning | null = null;
  servedDirSelector = false;
  warnedLoweredDir = false;

  pathAliasesJson: string | null = null;

  resolveConditions: string[] = [];
  private viteExtensionPolicy: HostExtensionPolicy | undefined;
  get extensionPolicy(): HostExtensionPolicy {
    return this.viteExtensionPolicy ?? builtInExtensionPolicy();
  }
  set extensionPolicy(policy: HostExtensionPolicy) {
    this.viteExtensionPolicy = policy;
  }
  assetClassification: HostAssetClassification =
    builtInAssetClassification('noHost');
  loadExpander: HostLoadExpander | undefined;

  extensionsSet: ReadonlySet<string>;

  excludeMatcher!: ExcludeMatcher;

  outputExcludes: string[] = [];
  configFiles: string[] = [];

  served: SessionPublication | null = null;
  private readonly unpublishedSystem = emptySystemConfig();

  get storedManifest(): ProjectManifest | null {
    return this.served?.manifest ?? null;
  }

  get storedManifestJson(): string {
    return this.served?.manifestJson ?? '';
  }

  get system(): SystemConfig {
    return this.served?.system ?? this.unpublishedSystem;
  }

  get reverseProvenance(): Record<string, string[]> {
    return this.served?.manifest.reverse_provenance ?? {};
  }

  get systemPropsModule(): string {
    return this.served?.systemPropsModule ?? EMPTY_SYSTEM_PROPS_MODULE;
  }

  get externalPackageDirs(): string[] {
    return this.served?.externalPackageDirs ?? [];
  }

  get inKitSource(): (path: string) => boolean {
    const dirs = this.externalPackageDirs;
    if (this.kitSourceTest?.dirs !== dirs) {
      this.kitSourceTest = { dirs, test: withinAnyRoot(dirs) };
    }
    return this.kitSourceTest.test;
  }

  private kitSourceTest:
    | { dirs: readonly string[]; test: (path: string) => boolean }
    | undefined;

  get externalSourceSideEffects(): ReadonlyMap<string, boolean> {
    return this.served?.externalSourceSideEffects ?? new Map();
  }

  get externalSourceEntries(): ReadonlyMap<string, string> {
    return this.served?.externalSourceEntries ?? new Map();
  }

  get globalCss(): string {
    return substituteAssetPlaceholders(
      this.analysisSheets().globalCss,
      this.assetUrlBySpecifier
    );
  }

  get resolvedComponentCss(): string {
    return substituteAssetPlaceholders(
      this.analysisSheets().componentCss,
      this.assetUrlBySpecifier
    );
  }

  get fontPreloads(): FontPreload[] {
    return substituteFontPreloads(
      this.served?.fontPreloads,
      this.assetUrlBySpecifier
    ).map((preload) =>
      this.isProd
        ? preload
        : { ...preload, href: this.devRootRelativeUrl(preload.href) }
    );
  }

  private analysisSheets(): AssetSheets {
    return {
      ...NO_SHEETS,
      globalCss: this.served?.analysisGlobalCss ?? '',
      componentCss: this.served?.analysisComponentCss ?? '',
    };
  }

  layerDeclaration = '';

  transformOutputHashes = new Map<string, string>();

  servedComponentCss = new Map<string, string>();

  recordTransformOutput(relativePath: string, code: string): void {
    this.transformOutputHashes.set(relativePath, contentHash(code));
  }

  readonly abortedParseHashes = new Map<string, string>();

  readonly hotUpdateEvents = new HotUpdateEvents();

  private readonly reloadWindow = new CoalescingWindow(() => {
    this.devServer?.hot?.send({ type: 'full-reload' });
  });

  base = '/';
  renderBuiltUrl: ResolvedConfig['experimental']['renderBuiltUrl'];
  viteRoot = '';
  serverOrigin = '';
  publicDir = '';

  assetUrlBySpecifier = new Map<string, string>();

  assetCopyDir: string | null = null;
  assetSourceBySpecifier = new Map<string, string>();
  private assetCopyHistory = new Map<string, string[]>();
  private unservedAssetCopies = new Set<string>();
  servesFile: (path: string) => boolean = () => true;

  assetResolutionFailures = new Set<string>();

  assetPassComplete = false;

  devServer: any;

  private readonly watchedPaths = new WeakMap<object, Set<string>>();

  readonly engineApi: () => EngineApi;
  readonly kitEngine: () => KitEngine = engineFactory;
  private engineKey: SessionKey | null = null;
  readonly build = createBuildId();
  session: ExtractionSession | null = null;
  private readonly outcomeCollectors = new Set<ObservedOutcome[]>();

  constructor(options: AnimusExtractOptions) {
    this.options = options;
    const verbosity = resolveVerbosity(
      options.verbose,
      process.env.ANIMUS_DEBUG
    );
    this.verbose = verbosity !== 'quiet';
    this.tracing = verbosity === 'trace';
    this.extensionsSet = new Set(options.extensions ?? DEFAULT_EXTENSIONS);

    const build = this.build;
    const rehydrateFilesJson = (filesJsonRaw: string): string => {
      if (!filesJsonRaw.includes('"source":""')) return filesJsonRaw;
      const entries = parseFilesJson(filesJsonRaw, 'animus-extract');
      const analysisEntries =
        this.session?.corpus.published.analysisEntries ?? new Map();
      for (const entry of entries) {
        if (entry.source === '') {
          entry.source = analysisEntries.get(entry.path)?.source ?? '';
        }
      }
      return JSON.stringify(entries);
    };
    this.engineApi = () => {
      if (!this.rootDir) {
        throw new Error(
          '[animus-extract] the engine was used before the Vite root resolved'
        );
      }
      this.engineKey ??= sessionKey(build, this.rootDir);
      return engineHandle(this.engineKey, {
        label: 'animus-extract',
        rehydrateFilesJson,
      })();
    };
  }

  createSession(): ExtractionSession {
    this.session?.close();
    const options = this.options;
    const session = new ExtractionSession(
      {
        system: options.system,
        systemExport: options.systemExport,
        exclude: options.exclude,
        extensions: options.extensions,
        strict: options.strict,
        diagnostics: options.diagnostics,
        verbose: options.verbose,
        prefix: options.prefix,
        prefixContextualVars: options.prefixContextualVars,
        targets: options.targets,
        keepDirSelector: options.keepDirSelector,
        shortClassNames: options.shortClassNames,
        propOrderFile: options.propOrderFile,
        minify: options.minify,
        staticCss: options.staticCss,
        layers: options.layers,
        runtimeImport: options.runtimeImport,
        closedDynamicImports: options.closedDynamicImports,
        fontPreloads: options.fontPreloads,
        mode: this.emissionProd ? 'production' : 'development',
      },
      {
        build: this.build,
        unbundledComputedImports: true,
        engine: () => this.engineApi(),
        logger: {
          info: (line) => (this.logger ?? console).info(line),
          warn: (line) => (this.logger ?? console).warn(line),
          error: (line) => (this.logger ?? console).error(line),
        },
      }
    );
    session.persistArtifacts = false;
    session.hostSubstitutesAssets = true;
    session.hostLightning = this.lightning;
    session.driverLabel = 'animus-extract';
    session.onOutcome = (outcome) => this.observeOutcome(session, outcome);
    session.development = this.development;
    session.rootDir = this.rootDir;
    session.systemLoadCacheDir = this.cacheDir;
    session.conditions = this.resolveConditions;
    session.extensionPolicy = this.extensionPolicy;
    session.assetClassification = this.assetClassification;
    session.loadExpander = this.loadExpander;
    session.pathAliasesJson = this.pathAliasesJson;
    session.delivery = {
      cssModuleId: VIRTUAL_CSS_ID,
      systemPropsModuleId: VIRTUAL_SYSTEM_PROPS_ID,
    };
    session.structuralExclude = this.outputExcludes;
    session.buildConfigFiles = this.configFiles;
    this.session = session;
    return session;
  }

  private observeOutcome(
    session: ExtractionSession,
    outcome: SessionOutcome
  ): void {
    let systemPropsChanged = false;
    if (outcome.kind === 'held') {
      for (const [path, hash] of outcome.abortedOriginals) {
        this.abortedParseHashes.set(path, hash);
      }
    } else {
      this.abortedParseHashes.clear();
      const before = this.systemPropsModule;
      this.adoptPublication(session);
      systemPropsChanged = this.systemPropsModule !== before;
    }
    for (const collected of this.outcomeCollectors) {
      collected.push({ outcome, systemPropsChanged });
    }
  }

  submitChanges(changes: WatchChanges): Promise<ObservedOutcome[]> {
    return this.runAttempt((session) =>
      session.publication === null
        ? session.runFullPipeline([], changes.sources)
        : session.handleWatchUpdate(changes)
    );
  }

  async runAttempt(
    attempt: (session: ExtractionSession) => Promise<void>
  ): Promise<ObservedOutcome[]> {
    const session = this.session ?? this.createSession();
    const collected: ObservedOutcome[] = [];
    this.outcomeCollectors.add(collected);
    try {
      await attempt(session);
    } catch (error) {
      if (!collected.some(({ outcome }) => outcome.kind === 'held')) {
        throw error;
      }
      this.warn(error instanceof Error ? error.message : String(error));
    } finally {
      this.outcomeCollectors.delete(collected);
      this.registerSystemWatchPaths();
    }
    return collected;
  }

  adoptPublication(session: ExtractionSession): void {
    if (session.publication === null) return;
    this.served = session.publication;
    this.applyAssetSubstitutions();
  }

  readonly builds = new EnvironmentBuilds();

  close(): void {
    this.session?.close();
    this.releaseEngine();
  }

  releaseEngine(): void {
    if (this.engineKey === null) return;
    releaseEngineHandle(this.engineKey);
    this.engineKey = null;
  }

  log(msg: string): void {
    if (this.verbose) {
      (this.logger ?? console).info(`[animus] ${msg}`);
    }
  }

  trace(msg: string): void {
    if (this.tracing) {
      (this.logger ?? console).info(`[animus] ${msg}`);
    }
  }

  info(msg: string): void {
    (this.logger ?? console).info(`[animus] ${msg}`);
  }

  warn(msg: string): void {
    (this.logger ?? console).warn(`[animus] ${msg}`);
  }

  reportErrors(): ((message: string) => void) | undefined {
    if (!this.development) return undefined;
    return (message) =>
      (this.logger ?? console).error(
        /^\[animus\] /.test(message)
          ? message
          : `[animus] ${message.replace(/^\[animus-extract\] /, '')}`
      );
  }

  strictFailure(message: string, cause?: unknown): void {
    const report = this.reportErrors();
    if (!report) {
      throw new Error(message, cause === undefined ? undefined : { cause });
    }
    report(message);
  }

  devServedUrl(absPath: string): string {
    const base = this.base.endsWith('/') ? this.base.slice(0, -1) : this.base;
    const root = this.viteRoot.endsWith('/')
      ? this.viteRoot
      : `${this.viteRoot}/`;
    const path =
      this.viteRoot !== '' && absPath.startsWith(root)
        ? `/${absPath.slice(root.length)}`
        : `/@fs${absPath}`;
    return `${this.serverOrigin}${base}${path}`;
  }

  servesRootRelative(href: string): boolean {
    if (!href.startsWith('/') || href.startsWith('//')) return false;
    let path: string;
    try {
      path = decodeURI(href.split(/[?#]/)[0]!);
    } catch {
      return false;
    }
    return [this.publicDir, this.viteRoot].some(
      (dir) => dir !== '' && existsSync(join(dir, path))
    );
  }

  devRootRelativeUrl(href: string): string {
    if (!this.servesRootRelative(href)) return href;
    const base = this.base.endsWith('/') ? this.base.slice(0, -1) : this.base;
    return `${this.serverOrigin}${base}${href}`;
  }

  devAssetUrl(specifier: string, absPath: string): string {
    if (this.assetCopyDir === null) return this.devServedUrl(absPath);
    const { fileName } = writeAssetCopy(absPath, this.assetCopyDir);
    const copyPath = join(this.assetCopyDir, fileName);
    if (!this.servesFile(copyPath)) {
      if (!this.unservedAssetCopies.has(specifier)) {
        this.unservedAssetCopies.add(specifier);
        this.warn(
          `[animus-extract] the copy of asset() ${specifier} is not served under server.fs; serving the live file instead, so an edit keeps its URL`
        );
      }
      return this.devServedUrl(absPath);
    }
    if (this.assetSourceBySpecifier.get(specifier) !== absPath) {
      this.devServer?.watcher?.add(absPath);
    }
    this.assetSourceBySpecifier.set(specifier, absPath);
    this.retainAssetCopy(absPath, fileName);
    return this.devServedUrl(copyPath);
  }

  private retainAssetCopy(source: string, fileName: string): void {
    const history = this.assetCopyHistory.get(source) ?? [];
    if (history[history.length - 1] !== fileName) history.push(fileName);
    this.assetCopyHistory.set(source, history);
    while (history.length > 2) {
      const oldest = history.shift()!;
      const kept = [...this.assetCopyHistory.values()].some((copies) =>
        copies.includes(oldest)
      );
      if (!kept && this.assetCopyDir !== null) {
        rmSync(join(this.assetCopyDir, oldest), { force: true });
      }
    }
  }

  isAssetSource(absFile: string): boolean {
    const keys = new Set(toWatchKeys(absFile));
    return [...this.assetSourceBySpecifier.values()].some((source) =>
      toWatchKeys(source).some((key) => keys.has(key))
    );
  }

  refreshAssetCopies(absFile: string): void {
    const keys = new Set(toWatchKeys(absFile));
    for (const [specifier, source] of this.assetSourceBySpecifier) {
      if (!toWatchKeys(source).some((key) => keys.has(key))) continue;
      try {
        this.assetUrlBySpecifier.set(
          specifier,
          this.devAssetUrl(specifier, source)
        );
      } catch (err) {
        this.warn(
          `[animus-extract] could not copy edited asset ${source}: ${String(err)}`
        );
      }
    }
    this.invalidateSystemReloadModules(true);
  }

  assetFallback(specifier: string, message: string, cause?: unknown): void {
    if (this.options.strict) this.strictFailure(message, cause);
    else this.warn(message);
    this.keepAssetSpecifier(specifier);
  }

  assetUnresolvable(specifier: string): void {
    this.surfaceDiagnostics([unresolvableAssetDiagnostic(specifier)]);
    this.keepAssetSpecifier(specifier);
  }

  private keepAssetSpecifier(specifier: string): void {
    this.assetUrlBySpecifier.set(specifier, specifier);
    this.assetResolutionFailures.add(specifier);
  }

  surfaceDiagnostics(diagnostics: ManifestDiagnostic[]): void {
    surfaceManifestDiagnostics(
      { diagnostics },
      (message) => this.warn(message),
      this.diagnosticPolicy()
    );
  }

  diagnosticPolicy(): DiagnosticPolicy {
    return {
      levels: this.options.diagnostics,
      strict: this.options.strict,
      info: (line) => this.log(line),
      reportErrors: this.reportErrors(),
    };
  }

  sheetAssetSpecifiers(): string[] {
    return findSheetAssetSpecifiers({
      variableCss: this.system.variableCss,
      globalCss: this.analysisSheets().globalCss,
      componentCss: this.analysisSheets().componentCss,
    });
  }

  get variableCss(): string {
    return substituteSheetAssets(
      { ...NO_SHEETS, variableCss: this.system.variableCss },
      this.assetUrlBySpecifier
    ).variableCss;
  }

  private applyAssetSubstitutions(): void {
    if (!this.isProd && this.assetPassComplete) {
      for (const specifier of this.sheetAssetSpecifiers()) {
        if (this.assetResolutionFailures.delete(specifier)) {
          this.assetUrlBySpecifier.delete(specifier);
        }
        if (this.assetUrlBySpecifier.has(specifier)) continue;
        const resolved = resolveAssetFile(
          specifier,
          this.rootDir,
          this.pathAliasesJson
        );
        if (resolved) {
          this.assetUrlBySpecifier.set(
            specifier,
            this.devAssetUrl(specifier, resolved)
          );
        } else {
          this.assetUnresolvable(specifier);
        }
      }
    }
  }

  invalidateSystemReloadModules(reloadClient: boolean): void {
    const server = this.devServer;
    if (!server) return;
    for (const moduleId of [
      RESOLVED_CSS_ID,
      RESOLVED_COMPONENTS_ID,
      RESOLVED_SYSTEM_PROPS_ID,
      RESOLVED_FONT_PRELOADS_ID,
    ]) {
      const mod = server.moduleGraph.getModuleById(moduleId);
      if (mod) server.moduleGraph.invalidateModule(mod);
    }
    if (reloadClient) server.hot?.send({ type: 'full-reload' });
  }

  isSystemDependency(absFile: string): boolean {
    return this.session?.isSystemDependency(absFile) ?? false;
  }

  isConfigInput(absFile: string): boolean {
    return this.session?.isConfigInput(absFile) ?? false;
  }

  registerSystemWatchPaths(): void {
    const watcher = this.devServer?.watcher;
    const session = this.session;
    if (!watcher || !session) return;
    const directories = [
      ...new Set([
        ...session.watchPlan().directories,
        ...session.externalPackageDirs,
      ]),
    ];
    const covered = this.rootDir ? [this.rootDir, ...directories] : directories;
    const plan = session.watchPlan(covered);
    let registered = this.watchedPaths.get(watcher);
    if (registered === undefined) {
      registered = new Set();
      this.watchedPaths.set(watcher, registered);
    }
    for (const paths of [plan.files, plan.missing, directories]) {
      const added = paths.filter((path) => !registered.has(path));
      for (const path of added) registered.add(path);
      if (added.length > 0) watcher.add(added);
    }
  }

  invalidateExtractedModules(): void {
    const server = this.devServer;
    if (!server) return;

    for (const moduleId of [RESOLVED_COMPONENTS_ID, RESOLVED_SYSTEM_PROPS_ID]) {
      const mod = server.moduleGraph.getModuleById(moduleId);
      if (mod) {
        server.moduleGraph.invalidateModule(mod);
      }
    }

    this.reloadWindow.note();
  }

  runSelfVerify(): void {
    const failures = runStructuralSelfCheck({
      componentCount: Object.keys(this.storedManifest?.components ?? {}).length,
      variableCss: this.variableCss,
      globalCss: this.globalCss,
      componentCss: this.resolvedComponentCss,
      layers: this.options.layers,
      variableMapJson: this.system.variableMapJson,
    });

    this.surfaceDiagnostics(
      failures.map((message) =>
        hostFinding(SELF_CHECK_FAILED, 'stylesheet', 'self-check', message)
      )
    );

    if (failures.length === 0) {
      this.log('[animus:verify] structural self-check passed');
    }
  }
}
