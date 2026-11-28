import {
  analysedOutputs,
  builtInAssetClassification,
  chainSourceMap,
  DiagnosticFailure,
  droppedExtensionMessage,
  editCode,
  ENGINE_TRANSFORM_EXTENSIONS,
  esbuildAssetClassification,
  esbuildExtensionPolicy,
  esbuildOutputTargets,
  extensionIdFilter,
  hostFinding,
  isEngineTransformExtension,
  isPathWithinRoot,
  keepsKitSourceEffects,
  literalPattern,
  mergeOutputTargets,
  noOutputTargets,
  outputExclusions,
  rollupExtensionPolicy,
  rollupOutputTargets,
  servedFiles,
  sourceIdFilter,
  STYLESHEET_SLICES,
  STYLESHEET_UNWRITTEN,
  resolveVerbosity,
  stylesheetSliceFiles,
  surfaceManifestDiagnostics,
  viteAssetClassification,
  viteExtensionPolicy,
  viteHostExpander,
  viteOutputTargets,
  webpackExtensionPolicy,
  webpackHostExpander,
  webpackOutputTargets,
} from '@animus-ui/extract/pipeline';
import {
  ANIMUS_CSS_MODULE_ID,
  collectSessionAssets,
  createBuildId,
  engineApi,
  EnvironmentBuilds,
  ExtractionSession,
  getAnalyzedHashes,
  getManifestJson,
  getSessionArtifactDir,
  getSharedCss,
  getSharedFontPreloads,
  getSharedSystemProps,
  SESSION_ASSETS_DIR,
  TURBOPACK_SYSTEM_PROPS_ID,
} from '@animus-ui/extract/session';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { resolveHostMode, resolveHostOptions } from './options';

import type { AnimusUnpluginOptions } from './options';
import type {
  AnimusMode,
  CodeEdit,
  DiagnosticPolicy,
  FontPreload,
  HostAssetClassification,
  HostExtensionPolicy,
  HostLoadExpander,
  ManifestDiagnostic,
  MappedCode,
  WebpackRuleEntry,
  HostResolve,
  OutputTargets,
  PublishedManifest,
  ServedFiles,
  SourceMap,
  TransformFileResult,
} from '@animus-ui/extract/pipeline';
import type {
  BuildingEnvironment,
  SessionKey,
} from '@animus-ui/extract/session';
import type {
  ExternalIdResult,
  UnpluginBuildContext,
  UnpluginContext,
  UnpluginFactory,
} from 'unplugin';

const STYLES_VIRTUAL_ID = 'animus:styles';

const PROPS_VIRTUAL_ID = 'animus:system-props';

const WEBPACK_PROPS_REQUEST = '@animus-ui/unplugin/system-props';

export const CSS_ASSET_NAME = 'animus.css';

export const FONT_PRELOADS_ASSET_NAME = 'animus-font-preloads.json';
export const STYLESHEETS_ASSET_NAME = 'animus-stylesheets.json';

const SLICE_FILE_RE = new RegExp(
  `^animus\\.(?:${STYLESHEET_SLICES.join('|')})\\.[0-9a-f]{8}\\.css$`
);

function outputDirOf(output: { dir?: string; file?: string }): string | null {
  if (output.dir !== undefined) return resolve(output.dir);
  return output.file === undefined ? null : dirname(resolve(output.file));
}

function pruneSlices(outDir: string | null, kept: readonly string[]): void {
  if (outDir === null) return;
  let names: string[];
  try {
    names = readdirSync(outDir);
  } catch {
    return;
  }
  for (const name of names) {
    if (SLICE_FILE_RE.test(name) && !kept.includes(name)) {
      rmSync(join(outDir, name), { force: true });
    }
  }
  if (kept.length === 0) {
    rmSync(join(outDir, STYLESHEETS_ASSET_NAME), { force: true });
  }
}

const TRANSFORM_FILTER = extensionIdFilter([
  ...ENGINE_TRANSFORM_EXTENSIONS,
  'cjs',
]);

const RESOLVE_FILTER = new RegExp(
  `^(?:[^/\\x00]|.*/${literalPattern(ANIMUS_CSS_MODULE_ID)}$)`
);

const DEV_DEFINE_RE = /\b__ANIMUS_DEV__\b(?!\s*=[^=])/g;

export interface HostState {
  pipeline: Promise<void> | null;
  mode: AnimusMode | null;
  cssText: string;
  fontPreloads: FontPreload[];
  systemPropsJs: string;
  kitRedirects: Map<string, string>;
  kitSideEffects: Map<string, boolean>;
  redirectTargets: Set<string>;
  externalPackageDirs: string[];
  watchPaths: string[];
  transformFile:
    | ((
        source: string,
        path: string,
        manifestJson: string,
        sourceMapSource?: string
      ) => TransformFileResult)
    | null;
  sessionDir: string | null;
  key: SessionKey | null;
  served: ServedFiles;
  analyzedFiles: string[];
}

function createHostState(): HostState {
  return {
    pipeline: null,
    mode: null,
    cssText: '',
    fontPreloads: [],
    served: { listed: new Set(), dropped: new Map() },
    analyzedFiles: [],
    systemPropsJs: '',
    kitRedirects: new Map(),
    kitSideEffects: new Map(),
    redirectTargets: new Set(),
    externalPackageDirs: [],
    watchPaths: [],
    transformFile: null,
    sessionDir: null,
    key: null,
  };
}

function shouldClaimTransform(
  filePath: string,
  state: Pick<HostState, 'externalPackageDirs' | 'redirectTargets'>
): boolean {
  if (!filePath.includes('node_modules')) return true;
  return (
    state.redirectTargets.has(filePath) ||
    state.externalPackageDirs.some((dir) => isPathWithinRoot(dir, filePath))
  );
}

function disposeSessionDir(state: HostState): void {
  if (state.sessionDir) {
    rmSync(state.sessionDir, { recursive: true, force: true });
    state.sessionDir = null;
  }
}

async function drivePipeline(
  state: HostState,
  run: () => Promise<void>
): Promise<void> {
  const attempt = run();
  state.pipeline = attempt;
  try {
    await attempt;
  } catch (error) {
    if (!state.sessionDir && state.key !== null) {
      state.sessionDir = getSessionArtifactDir(state.key);
    }
    disposeSessionDir(state);
    throw error;
  }
}

function resolveAnimusId(id: string): string | null {
  if (id === ANIMUS_CSS_MODULE_ID || id.endsWith(`/${ANIMUS_CSS_MODULE_ID}`)) {
    return STYLES_VIRTUAL_ID;
  }
  if (id === STYLES_VIRTUAL_ID || id === PROPS_VIRTUAL_ID) return id;
  if (id === TURBOPACK_SYSTEM_PROPS_ID || id === WEBPACK_PROPS_REQUEST) {
    return PROPS_VIRTUAL_ID;
  }
  return null;
}

function devDefineEdits(code: string, isDev: boolean): CodeEdit[] {
  if (!code.includes('__ANIMUS_DEV__')) return [];
  const value = isDev ? 'true' : 'false';
  return [...code.matchAll(DEV_DEFINE_RE)].map((match): CodeEdit => [
    match.index,
    match.index + match[0].length,
    value,
  ]);
}

export function transformWithEngine(
  code: string,
  id: string,
  ctx: {
    rootDir: string;
    manifestJson: string;
    transformFile: (
      source: string,
      path: string,
      manifestJson: string,
      sourceMapSource?: string
    ) => TransformFileResult;
    served?: ServedFiles;
    sourceMapSource?: string;
  }
): MappedCode | null {
  const filename = relative(ctx.rootDir, resolve(id)).split('\\').join('/');
  const drop = ctx.served?.dropped.get(filename);
  if (drop !== undefined) throw new Error(droppedExtensionMessage(drop));
  const result = ctx.transformFile(
    code,
    filename,
    ctx.manifestJson,
    ctx.sourceMapSource
  );
  if (result.hasComponents || result.annotated) {
    return { code: result.code, map: result.map ?? null };
  }
  if (ctx.served?.listed.has(filename)) {
    throw new Error(
      `[animus] the analysis extracted components from ${filename}, but its ` +
        `transform found none`
    );
  }
  return null;
}

function manifestServedFiles(manifestJson: string | null): ServedFiles {
  if (manifestJson === null) return { listed: new Set(), dropped: new Map() };
  return servedFiles(JSON.parse(manifestJson) as PublishedManifest);
}

function isEsbuildExternal(
  specifier: string,
  external: readonly string[] | undefined
): boolean {
  return (external ?? []).some((pattern) => {
    if (!pattern.includes('*')) {
      return specifier === pattern || specifier.startsWith(`${pattern}/`);
    }
    const [prefix, suffix] = pattern.split('*', 2);
    return (
      specifier.length >= prefix.length + suffix.length &&
      specifier.startsWith(prefix) &&
      specifier.endsWith(suffix)
    );
  });
}

interface TransformMapRequest {
  wanted: boolean;
  input?: SourceMap | string | null;
}

function transformMapRequest(
  context: UnpluginBuildContext,
  framework: string,
  viteSourceMap: boolean
): TransformMapRequest {
  if (framework === 'vite') return { wanted: viteSourceMap };
  if (framework === 'rollup' || framework === 'rolldown') {
    return { wanted: true };
  }
  const native = context.getNativeBuildContext?.();
  if (native?.framework === 'esbuild') {
    return { wanted: Boolean(native.build.initialOptions.sourcemap) };
  }
  if (native?.framework === 'webpack' || native?.framework === 'rspack') {
    const input = native.inputSourceMap as
      | SourceMap
      | string
      | null
      | undefined;
    return {
      wanted: Boolean(native.loaderContext?.sourceMap) && input != null,
      input,
    };
  }
  return { wanted: false };
}

function moduleFilePath(id: string): string {
  const query = id.indexOf('?');
  return query === -1 ? id : id.slice(0, query);
}

function canResolve(
  context: UnpluginBuildContext & UnpluginContext
): context is UnpluginBuildContext & UnpluginContext & RollupResolveContext {
  return 'resolve' in context;
}

function hasEnvironment(
  context: UnpluginBuildContext
): context is UnpluginBuildContext & { environment: BuildingEnvironment } {
  return 'environment' in context;
}

const KIT_SOURCE_RESOLVE = 'animus:kit-source-resolve';

interface RollupResolveContext {
  resolve(
    id: string,
    importer: string,
    options: { skipSelf: boolean }
  ): Promise<{
    id: string;
    external?: boolean | 'absolute' | 'relative';
    moduleSideEffects?: boolean | 'no-treeshake' | null;
  } | null>;
}

interface OwnOutputReporter {
  warn(message: string): void;
  error(message: string): never;
}

interface EsbuildOptionsLike {
  outdir?: string;
  outfile?: string;
  absWorkingDir?: string;
  write?: boolean;
  define?: Record<string, string>;
  conditions?: string[];
  resolveExtensions?: string[];
}

interface RspackLikeCompiler extends WebpackLikeCompiler {
  options: WebpackLikeCompiler['options'] & {
    module: {
      rules: Array<{
        test: (resource: string) => boolean;
        issuer?: (issuer: string) => boolean;
        sideEffects: boolean;
      }>;
    };
  };
}

interface WebpackRuleExperiments {
  css?: boolean | 'auto';
  asyncWebAssembly?: boolean | 'auto';
  syncWebAssembly?: boolean;
}

interface WebpackNormalizedOptions {
  module?: { defaultRules?: ReadonlyArray<WebpackRuleEntry> };
}

function ruleText(rules: ReadonlyArray<WebpackRuleEntry> | undefined): string {
  return JSON.stringify(rules ?? null, (_key, value: WebpackRuleValue) =>
    value instanceof RegExp
      ? `/${value.source}/${value.flags}`
      : value instanceof Function
        ? String(value)
        : value
  );
}

type WebpackRuleValue =
  | RegExp
  | ((...args: never[]) => boolean)
  | string
  | number
  | boolean
  | null
  | readonly WebpackRuleValue[]
  | { [key: string]: WebpackRuleValue };

function defaultRulesAreWebpacks(compiler: WebpackLikeCompiler): boolean {
  const config = compiler.webpack?.config;
  if (config === undefined) {
    throw new Error("webpack's option defaults are not available");
  }
  const { css, asyncWebAssembly, syncWebAssembly } =
    compiler.options.experiments ?? {};
  const fresh = config.getNormalizedWebpackOptions({
    experiments: { css, asyncWebAssembly, syncWebAssembly },
  });
  config.applyWebpackOptionsDefaults(fresh);
  return (
    ruleText(fresh.module?.defaultRules) ===
    ruleText(compiler.options.module?.defaultRules)
  );
}

interface WrappedContextOptions {
  wrappedContextRegExp?: RegExp;
  wrappedContextRecursive?: boolean;
}

interface WebpackLikeCompiler {
  options: {
    mode?: string;
    output?: { path?: string };
    module?: {
      parser?: Record<string, WrappedContextOptions | undefined>;
      rules?: ReadonlyArray<WebpackRuleEntry>;
      defaultRules?: ReadonlyArray<WebpackRuleEntry>;
    };
    experiments?: WebpackRuleExperiments;
    resolve?: {
      conditionNames?: string[];
      extensions?: string[];
      extensionAlias?: Record<string, string | string[]>;
      byDependency?: Record<
        string,
        | {
            extensions?: string[];
            extensionAlias?: Record<string, string | string[]>;
          }
        | undefined
      >;
    };
  };
  watchMode?: boolean;
  resolverFactory?: {
    get(
      type: 'normal' | 'context',
      options: { dependencyType: string }
    ): {
      options: {
        extensions: Iterable<string>;
        mainFiles: Iterable<string>;
        modules: ReadonlyArray<string | readonly string[]>;
        fullySpecified?: boolean;
        enforceExtension?: boolean;
        symlinks?: boolean;
        alias?: ReadonlyArray<{ name: string }>;
        fallback?: ReadonlyArray<{ name: string }>;
      };
    };
  };
  webpack?: {
    version?: string;
    DefinePlugin?: new (defs: Record<string, string>) => WebpackLikeApplied;
    config?: {
      getNormalizedWebpackOptions(config: {
        experiments: WebpackRuleExperiments;
      }): WebpackNormalizedOptions;
      applyWebpackOptionsDefaults(options: WebpackNormalizedOptions): void;
    };
  };
  rspack?: {
    rspackVersion?: string;
    DefinePlugin?: new (defs: Record<string, string>) => WebpackLikeApplied;
  };
  hooks: {
    done: { tap: (name: string, fn: () => void) => void };
    afterEmit?: { tap: (name: string, fn: () => void) => void };
    failed?: { tap: (name: string, fn: () => void) => void };
    watchClose?: { tap: (name: string, fn: () => void) => void };
    normalModuleFactory: {
      tap: (
        name: string,
        fn: (nmf: {
          hooks: {
            afterResolve: {
              tap: (
                name: string,
                fn: (resolveData: KitResolveData) => void
              ) => void;
            };
          };
        }) => void
      ) => void;
    };
  };
}
interface KitResolveData {
  request: string;
  createData?: {
    resource?: string;
    settings?: { sideEffects?: boolean };
  };
}
interface WebpackLikeApplied {
  apply: (compiler: WebpackLikeCompiler) => void;
}

function wrappedContextDefaults(
  parser: Record<string, WrappedContextOptions | undefined> | undefined
): boolean {
  return Object.entries(parser ?? {})
    .filter(([type]) => type === 'javascript' || type.startsWith('javascript/'))
    .every(
      ([, options]) =>
        (options?.wrappedContextRegExp === undefined ||
          (options.wrappedContextRegExp.source === '.*' &&
            options.wrappedContextRegExp.flags === '')) &&
        options?.wrappedContextRecursive !== false
    );
}

interface ResolvingContext {
  resolve(
    source: string,
    importer?: string,
    options?: { skipSelf?: boolean }
  ): Promise<{ id: string } | null>;
}

function hasPluginResolve(
  context: UnpluginBuildContext | ResolvingContext
): context is ResolvingContext {
  return 'resolve' in context;
}

function pluginResolver(
  context: UnpluginBuildContext | ResolvingContext
): HostResolve | null {
  if (!hasPluginResolve(context)) return null;
  return async (specifier, importer) =>
    (await context.resolve(specifier, importer, { skipSelf: true }))?.id ??
    null;
}

const PLUGIN_NAME = 'animus-host';

const ESBUILD_WATCH_HINT =
  'If this is an esbuild watch or serve context, pass watch: true to the Animus esbuild plugin.';

export const unpluginFactory: UnpluginFactory<AnimusUnpluginOptions> = (
  rawOptions,
  meta
) => {
  const { root, options, watch, sourcemap } = resolveHostOptions(rawOptions);
  const state = createHostState();
  const buildId = createBuildId();
  let activeSession: ExtractionSession | null = null;
  let modeOracle: AnimusMode | null = null;
  let watching = (): boolean => modeOracle === 'development';
  let esbuildOptions: EsbuildOptionsLike | null = null;
  let hostConditions: readonly string[] = [];
  let hostExtensions: HostExtensionPolicy | undefined;
  let hostAssets: HostAssetClassification =
    builtInAssetClassification('noHost');
  let hostLoadExpander: HostLoadExpander | undefined;
  let hostResolver: HostResolve | null = null;
  let learnedOutputTargets = noOutputTargets();
  let hostOutputTargets = (): OutputTargets => learnedOutputTargets;
  let signalPipelineStarted!: () => void;
  const pipelineStarted = new Promise<void>((res) => {
    signalPipelineStarted = res;
  });

  const effectiveMode = (): AnimusMode =>
    resolveHostMode(options.mode, modeOracle);

  const rollupLike =
    meta.framework === 'rollup' ||
    meta.framework === 'rolldown' ||
    meta.framework === 'vite';

  let viteSourceMap = false;
  const loadFilter = [
    new RegExp(`^${literalPattern(STYLES_VIRTUAL_ID)}$`),
    new RegExp(`^${literalPattern(PROPS_VIRTUAL_ID)}$`),
    sourceIdFilter(options.extensions),
  ];

  const needsInlineDefine =
    meta.framework !== 'esbuild' &&
    meta.framework !== 'webpack' &&
    meta.framework !== 'rspack';

  const unbundledComputedImports =
    meta.framework === 'rollup' ||
    meta.framework === 'rolldown' ||
    meta.framework === 'esbuild' ||
    meta.framework === 'vite';

  async function startPipeline(): Promise<void> {
    signalPipelineStarted();
    if (
      activeSession !== null &&
      (meta.framework === 'webpack' || meta.framework === 'rspack')
    ) {
      disposeSessionDir(state);
      releaseClaim();
    }
    try {
      await runClaimedPipeline();
    } catch (error) {
      releaseClaim();
      if (
        meta.framework === 'esbuild' &&
        !watch &&
        error instanceof DiagnosticFailure
      ) {
        throw new Error(`${String(error)}\n${ESBUILD_WATCH_HINT}`, {
          cause: error,
        });
      }
      throw error;
    }
  }

  function releaseClaim(): void {
    activeSession?.close();
    activeSession = null;
  }

  async function runClaimedPipeline(): Promise<void> {
    await drivePipeline(state, async () => {
      const mode = effectiveMode();
      state.mode = mode;
      const session = new ExtractionSession(
        { ...options, mode },
        { unbundledComputedImports, build: buildId }
      );
      activeSession = session;
      session.development = watching();
      session.driverLabel = 'animus-unplugin';
      session.rootDir = root;
      session.conditions = hostConditions;
      if (hostExtensions) session.extensionPolicy = hostExtensions;
      session.assetClassification = hostAssets;
      session.loadExpander = hostLoadExpander;
      session.hostResolve = hostResolver;
      session.delivery = {
        ...session.delivery,
        systemPropsModuleId: TURBOPACK_SYSTEM_PROPS_ID,
      };
      session.structuralExclude = outputExclusions(root, hostOutputTargets());
      session.aliasesFromTsconfig = true;
      state.key = session.key;
      try {
        await session.runFullPipeline();
      } catch (error) {
        const plan = session.watchPlan();
        state.watchPaths = [...plan.files, ...plan.missing];
        throw error;
      }
      state.sessionDir = getSessionArtifactDir(session.key);
      const analyzed = getAnalyzedHashes(session.key);
      if (!analyzed || analyzed.size === 0) {
        throw new Error(
          `[animus] discovery found zero source files under ${root} — ` +
            `check the plugin's \`root\` and \`exclude\` options`
        );
      }
      state.cssText = getSharedCss(session.key);
      state.fontPreloads = getSharedFontPreloads(session.key);
      state.served = manifestServedFiles(getManifestJson(session.key));
      state.systemPropsJs = getSharedSystemProps(session.key);
      state.kitRedirects = new Map(session.externalSourceEntries);
      state.kitSideEffects = new Map(session.externalSourceSideEffects);
      state.redirectTargets = new Set(state.kitRedirects.values());
      state.externalPackageDirs = [...session.externalPackageDirs];
      state.analyzedFiles = [...analyzed.keys()].map((key) =>
        resolve(root, key)
      );
      const plan = session.watchPlan();
      state.watchPaths = [
        ...new Set([...state.analyzedFiles, ...plan.files, ...plan.missing]),
      ];
      state.transformFile = engineApi(session.key).transformFile;
    });
  }

  const builds = new EnvironmentBuilds();
  const tracksEnvironments =
    meta.framework === 'rollup' ||
    meta.framework === 'rolldown' ||
    meta.framework === 'vite';

  function environmentOf(context: UnpluginBuildContext): BuildingEnvironment {
    return hasEnvironment(context) ? context.environment : builds.single;
  }

  async function openEnvironmentBuild(
    context: UnpluginBuildContext
  ): Promise<boolean> {
    if (!tracksEnvironments) return false;
    return builds.open(environmentOf(context));
  }

  function closeEnvironmentBuild(context: UnpluginBuildContext): boolean {
    if (!tracksEnvironments) return true;
    return builds.end(environmentOf(context));
  }

  async function joinPipeline(): Promise<void> {
    await pipelineStarted;
    await state.pipeline;
  }

  let publishedSlices: string[] = [];

  function emitCssAsset(context: UnpluginBuildContext): void {
    publishedSlices = [];
    if (!state.cssText) return;
    const assets = collectSessionAssets(state.sessionDir);
    const slices =
      options.stylesheets === 'split'
        ? stylesheetSliceFiles(state.cssText, 'animus')
        : [];
    publishedSlices = slices.map(({ name }) => name);
    const sliceManifest =
      slices.length === 0
        ? null
        : JSON.stringify(slices.map(({ name }) => name));
    const preloadManifest =
      state.fontPreloads.length === 0
        ? null
        : JSON.stringify(state.fontPreloads);
    if (meta.framework === 'esbuild') {
      const outDir =
        esbuildOptions?.outdir ??
        (esbuildOptions?.outfile ? dirname(esbuildOptions.outfile) : null);
      const unwritten = (message: string) =>
        reportFindings(
          [
            hostFinding(
              STYLESHEET_UNWRITTEN,
              CSS_ASSET_NAME,
              'esbuild',
              message
            ),
          ],
          (line) => console.warn(line)
        );
      if (outDir === null) {
        unwritten(
          'the build has no outdir/outfile, so the extracted stylesheet was not written'
        );
        return;
      }
      if (esbuildOptions?.write === false) {
        unwritten(
          'a `write: false` build: the extracted stylesheet and its asset ' +
            'files were NOT produced (no in-memory output seam); use ' +
            '`write: true` or the standalone `animus build` CLI for in-memory ' +
            'pipelines'
        );
        return;
      }
      const base = esbuildOptions?.absWorkingDir ?? process.cwd();
      const absOut = resolve(base, outDir);
      mkdirSync(absOut, { recursive: true });
      writeFileSync(join(absOut, CSS_ASSET_NAME), state.cssText);
      for (const { name, css } of slices) {
        writeFileSync(join(absOut, name), css);
      }
      if (sliceManifest !== null) {
        writeFileSync(join(absOut, STYLESHEETS_ASSET_NAME), sliceManifest);
      }
      pruneSlices(absOut, publishedSlices);
      const preloadsPath = join(absOut, FONT_PRELOADS_ASSET_NAME);
      if (preloadManifest === null) rmSync(preloadsPath, { force: true });
      else writeFileSync(preloadsPath, preloadManifest);
      if (assets.length > 0) {
        mkdirSync(join(absOut, SESSION_ASSETS_DIR), { recursive: true });
        for (const { name, bytes } of assets) {
          writeFileSync(join(absOut, SESSION_ASSETS_DIR, name), bytes);
        }
      }
      return;
    }
    context.emitFile({
      type: 'asset',
      fileName: CSS_ASSET_NAME,
      source: state.cssText,
    });
    for (const { name, css } of slices) {
      context.emitFile({ type: 'asset', fileName: name, source: css });
    }
    if (sliceManifest !== null) {
      context.emitFile({
        type: 'asset',
        fileName: STYLESHEETS_ASSET_NAME,
        source: sliceManifest,
      });
    }
    if (preloadManifest !== null) {
      context.emitFile({
        type: 'asset',
        fileName: FONT_PRELOADS_ASSET_NAME,
        source: preloadManifest,
      });
    }
    for (const { name, bytes } of assets) {
      context.emitFile({
        type: 'asset',
        fileName: `${SESSION_ASSETS_DIR}/${name}`,
        source: bytes,
      });
    }
  }

  function reportFindings(
    diagnostics: ManifestDiagnostic[],
    warn: (line: string) => void,
    policy: Pick<DiagnosticPolicy, 'strict' | 'reportErrors'> = {}
  ): void {
    surfaceManifestDiagnostics(
      { diagnostics },
      (line) => warn(`[animus] ${line}`),
      {
        levels: options.diagnostics,
        strict: options.strict,
        info: (line) => {
          if (
            resolveVerbosity(options.verbose, process.env.ANIMUS_DEBUG) !==
            'quiet'
          ) {
            console.error(`[animus] ${line}`);
          }
        },
        ...policy,
      }
    );
  }

  function checkOwnOutput(
    context: OwnOutputReporter,
    output: { dir?: string; file?: string }
  ): void {
    const targets = rollupOutputTargets(output);
    learnedOutputTargets = mergeOutputTargets([learnedOutputTargets, targets]);
    const finding = analysedOutputs(root, targets, state.analyzedFiles);
    if (finding === null) return;
    reportFindings([finding], (line) => context.warn(line), {
      strict: options.strict && !watching(),
      reportErrors: (message) => context.error(message),
    });
  }

  function registerWatchTargets(context: UnpluginBuildContext): void {
    if (meta.framework === 'esbuild') return;
    for (const path of state.watchPaths) {
      try {
        context.addWatchFile(path);
      } catch {}
    }
  }

  return {
    name: PLUGIN_NAME,
    enforce: 'pre',

    async buildStart() {
      if (rollupLike) hostResolver = pluginResolver(this);
      try {
        if (await openEnvironmentBuild(this)) await joinPipeline();
        else await startPipeline();
      } finally {
        registerWatchTargets(this);
      }
    },

    resolveId: {
      filter: { id: RESOLVE_FILTER },
      async handler(id, importer) {
        const virtual = resolveAnimusId(id);
        if (virtual !== null) return virtual;
        if (id.startsWith('.') && importer !== undefined && rollupLike) {
          await joinPipeline();
        }
        if (
          id.startsWith('.') &&
          importer !== undefined &&
          rollupLike &&
          state.externalPackageDirs.some((dir) =>
            isPathWithinRoot(dir, moduleFilePath(importer))
          )
        ) {
          if (!canResolve(this)) return null;
          const resolved = await this.resolve(id, importer, { skipSelf: true });
          if (
            resolved === null ||
            resolved.external ||
            !keepsKitSourceEffects(
              moduleFilePath(resolved.id),
              state.externalPackageDirs
            )
          ) {
            return null;
          }
          const kept: ExternalIdResult & { moduleSideEffects: boolean } = {
            id: resolved.id,
            moduleSideEffects: true,
          };
          return kept;
        }
        if (
          id.startsWith('.') ||
          id.startsWith('/') ||
          id.startsWith('\0') ||
          id.startsWith('animus:')
        ) {
          return null;
        }
        if (meta.framework === 'esbuild') return null;
        await joinPipeline();
        const target = state.kitRedirects.get(id);
        if (target === undefined) return null;
        const moduleSideEffects = state.kitSideEffects.get(id);
        if (moduleSideEffects === undefined) return target;
        const redirect: ExternalIdResult & { moduleSideEffects: boolean } = {
          id: target,
          moduleSideEffects,
        };
        return redirect;
      },
    },

    loadInclude(id) {
      return (
        id === STYLES_VIRTUAL_ID ||
        id === PROPS_VIRTUAL_ID ||
        state.redirectTargets.has(moduleFilePath(id))
      );
    },

    load: {
      filter: { id: loadFilter },
      async handler(id) {
        if (id === STYLES_VIRTUAL_ID) {
          await joinPipeline();
          return { code: 'export {};\n', map: null };
        }
        if (id === PROPS_VIRTUAL_ID) {
          await joinPipeline();
          return { code: state.systemPropsJs, map: null };
        }
        const filePath = moduleFilePath(id);
        if (state.redirectTargets.has(filePath)) {
          return { code: readFileSync(filePath, 'utf-8'), map: null };
        }
        return null;
      },
    },

    transformInclude(id) {
      const filePath = moduleFilePath(id);
      return (
        !id.startsWith('\0') &&
        !id.startsWith('animus:') &&
        TRANSFORM_FILTER.test(id) &&
        shouldClaimTransform(filePath, state)
      );
    },

    transform: {
      filter: { id: TRANSFORM_FILTER },
      async handler(code, id) {
        await joinPipeline();
        const filePath = moduleFilePath(id);
        const request: TransformMapRequest = sourcemap
          ? transformMapRequest(this, meta.framework, viteSourceMap)
          : { wanted: false };
        let output: MappedCode = { code, map: null };
        const key = state.key;
        if (key !== null && isEngineTransformExtension(filePath)) {
          const transformFile =
            state.transformFile ?? engineApi(key).transformFile;
          const transformed = transformWithEngine(code, filePath, {
            rootDir: root,
            manifestJson: getManifestJson(key) ?? '',
            transformFile,
            served: state.served,
            sourceMapSource: request.wanted ? filePath : undefined,
          });
          if (transformed !== null) output = transformed;
        }
        if (needsInlineDefine) {
          output = editCode(
            output.code,
            devDefineEdits(output.code, state.mode === 'development'),
            output.map,
            request.wanted && output.code === code ? filePath : undefined
          );
        }
        if (output.code === code) return null;
        return {
          code: output.code,
          map: output.map && chainSourceMap(output.map, request.input),
        };
      },
    },

    buildEnd() {
      try {
        emitCssAsset(this);
      } finally {
        if (closeEnvironmentBuild(this)) {
          disposeSessionDir(state);
          releaseClaim();
        }
      }
    },

    vite: {
      configResolved(config: {
        root: string;
        command: string;
        build: Parameters<typeof viteOutputTargets>[0]['build'] & {
          watch?: unknown;
          sourcemap?: unknown;
        };
        resolve: {
          extensions: string[];
          alias?: ReadonlyArray<{ find: string | RegExp }>;
        };
        assetsInclude: (file: string) => boolean;
        environments?: Parameters<typeof viteHostExpander>[0]['environments'] &
          Parameters<typeof viteOutputTargets>[0]['environments'];
      }) {
        hostExtensions = viteExtensionPolicy(config.resolve.extensions);
        hostAssets = viteAssetClassification(config.assetsInclude);
        hostLoadExpander = viteHostExpander(config);
        hostOutputTargets = () => viteOutputTargets(config);
        const serving =
          config.command === 'serve' || Boolean(config.build.watch);
        watching = () => serving;
        viteSourceMap =
          config.command === 'serve' || Boolean(config.build.sourcemap);
      },
      writeBundle(outputOptions: { dir?: string; file?: string }) {
        pruneSlices(outputDirOf(outputOptions), publishedSlices);
      },
    },

    rollup: {
      async buildStart(inputOptions: { plugins?: Array<{ name?: string }> }) {
        hostExtensions = rollupExtensionPolicy(
          (inputOptions?.plugins ?? []).some(
            (plugin) => plugin?.name === 'node-resolve'
          )
        );
        hostAssets = builtInAssetClassification(
          'hostOptionUnreadable',
          'rollup'
        );
        modeOracle = this.meta?.watchMode ? 'development' : 'production';
        hostResolver = pluginResolver(this);
        try {
          if (await openEnvironmentBuild(this)) await joinPipeline();
          else await startPipeline();
        } finally {
          registerWatchTargets(this);
        }
      },
      renderStart(outputOptions) {
        checkOwnOutput(this, outputOptions);
      },
      writeBundle(outputOptions) {
        pruneSlices(outputDirOf(outputOptions), publishedSlices);
      },
    },

    rolldown: {
      renderStart(outputOptions) {
        checkOwnOutput(this, outputOptions);
      },
      writeBundle(outputOptions) {
        pruneSlices(outputDirOf(outputOptions), publishedSlices);
      },
    },

    webpack(compiler) {
      wireWebpackLike(compiler);
      classifyWebpackRedirects(compiler);
      compiler.hooks.normalModuleFactory.tap(PLUGIN_NAME, (nmf) => {
        nmf.hooks.beforeResolve.tap(PLUGIN_NAME, (resolveData) => {
          if (resolveData.request === TURBOPACK_SYSTEM_PROPS_ID) {
            resolveData.request = WEBPACK_PROPS_REQUEST;
          }
        });
      });
    },

    rspack(compiler) {
      wireWebpackLike(compiler);
      classifyRspackRedirects(compiler);
    },

    esbuild: {
      setup(build) {
        build.onResolve({ filter: /^\./ }, async (args) => {
          if (args.pluginData === KIT_SOURCE_RESOLVE) return undefined;
          await joinPipeline();
          if (
            !state.externalPackageDirs.some((dir) =>
              isPathWithinRoot(dir, args.importer)
            )
          ) {
            return undefined;
          }
          const resolved = await build.resolve(args.path, {
            importer: args.importer,
            resolveDir: args.resolveDir,
            kind: args.kind,
            pluginData: KIT_SOURCE_RESOLVE,
          });
          if (
            resolved.errors.length > 0 ||
            resolved.external ||
            !keepsKitSourceEffects(resolved.path, state.externalPackageDirs)
          ) {
            return undefined;
          }
          return {
            path: resolved.path,
            namespace: resolved.namespace,
            suffix: resolved.suffix,
            sideEffects: true,
          };
        });
        build.onResolve({ filter: /^[^./\0]/ }, async (args) => {
          if (args.path.startsWith('animus:')) return undefined;
          if (isEsbuildExternal(args.path, build.initialOptions.external)) {
            return undefined;
          }
          await joinPipeline();
          const target = state.kitRedirects.get(args.path);
          if (target === undefined) return undefined;
          const sideEffects = state.kitSideEffects.get(args.path);
          return sideEffects === undefined
            ? { path: target }
            : { path: target, sideEffects };
        });
      },
      config(buildOptions) {
        esbuildOptions = buildOptions;
        hostOutputTargets = () => esbuildOutputTargets(buildOptions);
        hostConditions = buildOptions.conditions ?? [];
        hostExtensions = esbuildExtensionPolicy(buildOptions.resolveExtensions);
        hostAssets = esbuildAssetClassification(buildOptions.loader);
        watching = () => watch;
        buildOptions.define = {
          ...buildOptions.define,
          __ANIMUS_DEV__: JSON.stringify(effectiveMode() === 'development'),
        };
      },
    },
  };

  function classifyRspackRedirects(compiler: RspackLikeCompiler): void {
    const classification = (resource: string): boolean | undefined => {
      let pure = false;
      for (const [specifier, target] of state.kitRedirects) {
        if (target !== resource) continue;
        const sideEffects = state.kitSideEffects.get(specifier);
        if (sideEffects === true) return true;
        if (sideEffects === false) pure = true;
      }
      return pure ? false : undefined;
    };
    compiler.options.module.rules.push(
      {
        test: (resource: string) => classification(resource) === true,
        sideEffects: true,
      },
      {
        test: (resource: string) => classification(resource) === false,
        sideEffects: false,
      },
      {
        test: (resource: string) =>
          keepsKitSourceEffects(resource, state.externalPackageDirs),
        issuer: (issuer: string) =>
          state.externalPackageDirs.some((dir) =>
            isPathWithinRoot(dir, issuer)
          ),
        sideEffects: true,
      }
    );
  }

  function classifyWebpackRedirects(compiler: WebpackLikeCompiler): void {
    compiler.hooks.normalModuleFactory.tap(PLUGIN_NAME, (nmf) => {
      nmf.hooks.afterResolve.tap(PLUGIN_NAME, (resolveData) => {
        const { createData } = resolveData;
        if (!createData?.settings || createData.resource === undefined) return;
        const sideEffects = state.kitSideEffects.get(resolveData.request);
        if (
          sideEffects !== undefined &&
          createData.resource === state.kitRedirects.get(resolveData.request)
        ) {
          createData.settings.sideEffects = sideEffects;
        } else if (
          keepsKitSourceEffects(
            moduleFilePath(createData.resource),
            state.externalPackageDirs
          )
        ) {
          createData.settings.sideEffects = true;
        }
      });
    });
  }

  function wireWebpackLike(compiler: WebpackLikeCompiler): void {
    modeOracle =
      compiler.options.mode === 'development' ? 'development' : 'production';
    hostConditions = (compiler.options.resolve?.conditionNames ?? []).filter(
      (name) => name !== '...'
    );
    hostExtensions = webpackExtensionPolicy(
      meta.framework,
      compiler.options.resolve ?? {},
      compiler.webpack?.version ?? compiler.rspack?.rspackVersion
    );
    hostAssets = builtInAssetClassification(
      'hostOptionUnreadable',
      `${meta.framework === 'rspack' ? 'rspack' : 'webpack'} rules not modelled`
    );
    watching = () => compiler.watchMode === true;
    hostOutputTargets = () =>
      webpackOutputTargets(compiler.options.output?.path);
    const resolverFactory = compiler.resolverFactory;
    hostLoadExpander =
      meta.framework === 'webpack' && resolverFactory !== undefined
        ? webpackHostExpander({
            resolveReading: (category) => {
              const read = resolverFactory.get('normal', {
                dependencyType: category,
              }).options;
              const context = resolverFactory.get('context', {
                dependencyType: category,
              }).options;
              return {
                extensions: [...read.extensions],
                mainFiles: [...read.mainFiles],
                modules: read.modules,
                fullySpecified: read.fullySpecified === true,
                enforceExtension: read.enforceExtension === true,
                aliasNames: [read, context].flatMap((resolver) =>
                  [...(resolver.alias ?? []), ...(resolver.fallback ?? [])].map(
                    (entry) => entry.name
                  )
                ),
                symlinks:
                  (read.symlinks !== false) === (context.symlinks !== false)
                    ? read.symlinks !== false
                    : undefined,
              };
            },
            options: () => ({
              rules: compiler.options.module?.rules ?? [],
              defaultRulesAreWebpacks: defaultRulesAreWebpacks(compiler),
              wrappedDefaults: wrappedContextDefaults(
                compiler.options.module?.parser
              ),
            }),
          })
        : undefined;
    const DefinePlugin =
      compiler.webpack?.DefinePlugin ?? compiler.rspack?.DefinePlugin;
    if (!DefinePlugin) {
      throw new Error(
        '[animus] compiler exposes no DefinePlugin — cannot supply the ' +
          '__ANIMUS_DEV__ dev-signal define'
      );
    }
    new DefinePlugin({
      __ANIMUS_DEV__: JSON.stringify(effectiveMode() === 'development'),
    }).apply(compiler);
    compiler.hooks.afterEmit?.tap(PLUGIN_NAME, () => {
      const outDir = compiler.options.output?.path;
      if (outDir !== undefined) pruneSlices(outDir, publishedSlices);
    });
    compiler.hooks.done.tap(PLUGIN_NAME, () => {
      disposeSessionDir(state);
      releaseClaim();
    });
    compiler.hooks.failed?.tap(PLUGIN_NAME, () => {
      disposeSessionDir(state);
      releaseClaim();
    });
    compiler.hooks.watchClose?.tap(PLUGIN_NAME, () => {
      disposeSessionDir(state);
      releaseClaim();
    });
  }
};
