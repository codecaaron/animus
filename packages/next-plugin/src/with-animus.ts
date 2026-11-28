import {
  AnimusConfigError,
  ARTIFACTS_NOT_IGNORED,
  assembleStylesheet,
  assertKnownOptionKeys,
  fontPreloadsModule,
  hostFinding,
  isEngineTransformExtension,
  isPathWithinRoot,
  keepsKitSourceEffects,
  LOWERED_DIR_SELECTOR,
  nextImageAssetClassification,
  OPTION_DEPRECATED,
  OPTION_UNSUPPORTED,
  outputExclusion,
  resolveMode,
  resolveVerbosity,
  sourceKitDependencies,
  stableStringify,
  surfaceManifestDiagnostics,
  TURBOPACK_CWD_ROOT,
  turbopackExtensionPolicy,
  withVendorLayer,
} from '@animus-ui/extract/pipeline';
import {
  checkLockLiveness,
  createBuildId,
  ExtractionSession,
  FONT_PRELOADS_MODULE_ID,
  fontPreloadsPath,
  readCliLockRecord,
  requireEngine,
  runSessionPipeline,
  sessionArtifactDir,
  startTurbopackWatcher,
  stylesPath,
  systemPropsPath,
} from '@animus-ui/extract/session';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { createRequire } from 'module';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

import { resolveAnimusLoaderPath } from './loader-path';
import { ANIMUS_CSS_MODULE_ID, AnimusWebpackPlugin } from './plugin';
import { QUARANTINE_TURBOPACK_MESSAGE, quarantinePlugin } from './quarantine';
import { sameDirectory } from './same-directory';
import {
  ANIMUS_TURBOPACK_RULE_GLOB,
  buildTurbopackConfig,
  resolveTurbopackLoaderPath,
  isTurbopackDevelopment,
  resolveTurbopackMode,
  codeIdentity,
  turbopackCodeDirs,
  turbopackSessionId,
  turbopackSideEffectsLimits,
} from './turbopack-config';

import type { TurbopackConfigFragment } from './turbopack-config';
import type { AnimusNextOptions } from './types';
import type { WatchOptions } from './watch-ignored';
import type { ManifestDiagnostic } from '@animus-ui/extract/pipeline';
import type {
  TurbopackWatcherHandle,
  TurbopackWatchOutcome,
} from '@animus-ui/extract/session';
import type {
  NextConfig as NextOwnedConfig,
  TurbopackOptions,
} from 'next/dist/server/config-shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

type WebpackPluginEntry = object | false | null | undefined;

interface WebpackLoaderUse {
  loader: string;
  options?: object | string;
}

interface WebpackRule {
  test?: RegExp | ((path: string) => boolean);
  exclude?: RegExp | ((path: string) => boolean);
  enforce?: string;
  use?: WebpackLoaderUse[];
}

interface WebpackConfig {
  plugins?: WebpackPluginEntry[];
  watchOptions?: WatchOptions;
  resolve?: {
    alias?: Record<string, string>;
  };
  module?: {
    rules?: WebpackRule[];
  };
}

type DefinePluginConstructor = new (
  definitions: Record<string, string>
) => object;

interface NextWebpackContext {
  dir?: string;
  dev?: boolean;
  isServer?: boolean;
  nextRuntime?: 'nodejs' | 'edge';
  webpack?: {
    DefinePlugin?: DefinePluginConstructor;
  };
}

type NextWebpackHook = (
  config: WebpackConfig,
  context: NextWebpackContext
) => WebpackConfig;

interface NextConfigBoundary {
  webpack?: NextWebpackHook | null;
  turbopack?: TurbopackOptions;
  experimental?: {
    turbo?: { resolveExtensions?: string[] };
    useLightningcss?: boolean;
    lightningCssFeatures?: { include?: string[]; exclude?: string[] };
  };
}

type CallableNextConfig = (
  ...args: never[]
) => NextOwnedConfig | Promise<NextOwnedConfig>;

export type { NextConfigBoundary as AnimusNextConfigBoundary };

export type NextConfigInput<Config extends NextOwnedConfig> =
  Config extends CallableNextConfig ? never : Config & NextConfigBoundary;

export type WebpackNextConfig<Config extends NextOwnedConfig> = Omit<
  Config,
  'webpack'
> & {
  webpack: NextWebpackHook;
};

export type TurbopackNextConfigObject<Config extends NextOwnedConfig> = Omit<
  Config,
  'turbopack'
> & {
  turbopack: TurbopackOptions;
};

export type TurbopackNextConfig<Config extends NextOwnedConfig> = ((
  phase: string
) => Promise<TurbopackNextConfigObject<Config>>) &
  PromiseLike<TurbopackNextConfigObject<Config>>;

const PHASE_DEVELOPMENT_SERVER = 'phase-development-server';
const PHASE_PRODUCTION_BUILD = 'phase-production-build';
const PHASE_ANALYZE = 'phase-analyze';

let warnedGitignore = false;
let warnedUnstableTurbopack = false;
let warnedLoweredDir = false;

export function withAnimus(
  options: AnimusNextOptions
): <Config extends NextOwnedConfig>(
  nextConfig: NextConfigInput<Config>
) => WebpackNextConfig<Config> | TurbopackNextConfig<Config> {
  if (!options.system) {
    throw new Error(
      '[animus-extract] Missing required option `system`. ' +
        'Provide the path to your SystemInstance module: withAnimus({ system: "./src/ds.ts" })'
    );
  }

  assertKnownOptionKeys(
    { ...options },
    [
      'cssImportTarget',
      'turbopack',
      'unstable_turbopack',
      'phase',
      'quarantine',
    ],
    [],
    {
      onUnknownKey: 'warn',
      warn: (message) => console.warn(`[animus-extract] ${message}`),
    }
  );

  if ('stylesheets' in options && options.stylesheets === 'split') {
    reportFindings(options, [
      hostFinding(
        OPTION_UNSUPPORTED,
        'withAnimus',
        'stylesheets',
        "'split' is not supported by the Next plugin yet: Next decides how CSS chunks are merged and ordered, so it links one stylesheet"
      ),
    ]);
  }

  if (
    options.unstable_turbopack &&
    !options.turbopack &&
    !warnedUnstableTurbopack
  ) {
    warnedUnstableTurbopack = true;
    reportFindings(options, [
      hostFinding(
        OPTION_DEPRECATED,
        'withAnimus',
        'unstable_turbopack',
        'is deprecated — rename it to `turbopack` (same shape)'
      ),
    ]);
  }

  const build = createBuildId();
  let round = new Map<string, AnimusWebpackPlugin>();

  const appRoot =
    options.root === undefined ? process.cwd() : resolve(options.root);

  return <Config extends NextOwnedConfig>(
    authoredConfig: NextConfigInput<Config>
  ): WebpackNextConfig<Config> | TurbopackNextConfig<Config> => {
    const turbopack = resolveTurbopackMode(options);
    const nextConfig = withKeptDirSelector(
      withTranspiled(authoredConfig, transpiledPackages(appRoot)),
      options,
      turbopack || 'TURBOPACK' in process.env,
      appRoot
    );
    if (options.quarantine && (turbopack || 'TURBOPACK' in process.env)) {
      throw new AnimusConfigError(QUARANTINE_TURBOPACK_MESSAGE);
    }
    if (turbopack) {
      warnTurbopackCwdRoot(options, appRoot);
      return turbopackConfig(nextConfig, options, appRoot);
    }

    const existingWebpack = nextConfig.webpack;

    return {
      ...nextConfig,
      webpack(config: WebpackConfig, context: NextWebpackContext) {
        if (existingWebpack) {
          config = existingWebpack(config, context);
        }

        if (context.dir?.length && !sameDirectory(context.dir, appRoot)) {
          throw new AnimusConfigError(
            `[animus-extract] Next builds ${context.dir}, but Animus read the ` +
              `app's source kits from ${appRoot}. Run next from the app ` +
              `directory, or pass withAnimus({ root }) naming it.`
          );
        }
        const rootDir = appRoot;

        const { mode } = resolveMode(options.mode, () =>
          context.dev === true ? 'development' : 'production'
        );
        const vendorOrder = options.quarantine
          ? withVendorLayer(options.layers)
          : undefined;
        const layers = vendorOrder ?? options.layers;
        const plugin = new AnimusWebpackPlugin(
          { ...options, layers, mode },
          { development: context.dev === true, build }
        );
        plugin.setRootDir(rootDir);
        plugin.setCacheDir(nextCacheDir(rootDir, nextConfig));
        if (nextConfig.distDir) {
          plugin.excludeOutputDir(resolve(rootDir, nextConfig.distDir));
        }
        const compilerName =
          context.nextRuntime ?? (context.isServer ? 'server' : 'client');
        if (round.has(compilerName)) {
          for (const left of round.values()) left.retireUnapplied();
          round = new Map();
        }
        round.set(compilerName, plugin);
        plugin.joinBuild();
        const sessionDir = plugin.sessionDir;

        if (!existsSync(sessionDir)) {
          mkdirSync(sessionDir, { recursive: true });
        }
        const stubCssPath = stylesPath(sessionDir);
        if (!existsSync(stubCssPath)) {
          const { declaration } = assembleStylesheet({
            layers,
            variableCss: '',
            globalCss: '',
            split: true,
          });
          writeFileSync(stubCssPath, declaration);
        }
        const sessionFontPreloadsPath = fontPreloadsPath(sessionDir);
        if (!existsSync(sessionFontPreloadsPath)) {
          writeFileSync(sessionFontPreloadsPath, fontPreloadsModule([]));
        }

        if (!warnedGitignore) {
          warnedGitignore = true;
          try {
            const gitignorePath = join(rootDir, '.gitignore');
            if (existsSync(gitignorePath)) {
              const content = readFileSync(gitignorePath, 'utf-8');
              if (!content.includes('.animus')) {
                reportFindings(options, [
                  hostFinding(
                    ARTIFACTS_NOT_IGNORED,
                    '.gitignore',
                    '.animus/',
                    'is not ignored, and it holds generated build artifacts — add `.animus/` to .gitignore'
                  ),
                ]);
              }
            }
          } catch {}
        }

        const isExternalPackageFile = (filePath: string): boolean =>
          plugin
            .getExternalPackageDirs()
            .some((dir) => isPathWithinRoot(dir, filePath));

        config.plugins = config.plugins || [];
        config.plugins.push(plugin);
        plugin.watchConfig(config);

        if (options.quarantine && vendorOrder && context.isServer !== true) {
          const gate = quarantinePlugin(
            options.quarantine,
            vendorOrder,
            stubCssPath
          );
          config.plugins.push(gate);
          plugin.watchAlso((path) => gate.watches(path));
        }

        const DefinePlugin = context.webpack?.DefinePlugin;
        if (DefinePlugin) {
          config.plugins.push(
            new DefinePlugin({
              __ANIMUS_DEV__: JSON.stringify(mode === 'development'),
            })
          );
        }

        config.resolve = config.resolve || {};
        config.resolve.alias = config.resolve.alias || {};
        config.resolve.alias[ANIMUS_CSS_MODULE_ID] = stylesPath(sessionDir);
        const sessionSystemPropsPath = systemPropsPath(sessionDir);
        const redirectSideEffects = new WeakMap<KitResolveData, boolean>();
        config.plugins.push({
          apply(compiler: {
            hooks: {
              normalModuleFactory: {
                tap: (
                  name: string,
                  fn: (nmf: {
                    hooks: {
                      beforeResolve: {
                        tap: (
                          name: string,
                          fn: (resolveData: KitResolveData) => void
                        ) => void;
                      };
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
          }) {
            compiler.hooks.normalModuleFactory.tap(
              'AnimusVirtualResolve',
              (nmf) => {
                nmf.hooks.beforeResolve.tap(
                  'AnimusVirtualResolve',
                  (resolveData) => {
                    if (resolveData.request === 'virtual:animus/system-props') {
                      resolveData.request = sessionSystemPropsPath;
                    }
                    if (resolveData.request === FONT_PRELOADS_MODULE_ID) {
                      resolveData.request = sessionFontPreloadsPath;
                    }
                    if (
                      resolveData.request === 'virtual:animus/styles.css' ||
                      resolveData.request === ANIMUS_CSS_MODULE_ID
                    ) {
                      resolveData.request = stylesPath(sessionDir);
                    }
                    const entries = plugin.getExternalSourceEntries();
                    const srcEntry = entries.get(resolveData.request);
                    if (srcEntry) {
                      const sideEffects = plugin
                        .getExternalSourceSideEffects()
                        .get(resolveData.request);
                      if (sideEffects !== undefined) {
                        redirectSideEffects.set(resolveData, sideEffects);
                      }
                      resolveData.request = srcEntry;
                    }
                  }
                );
                nmf.hooks.afterResolve.tap(
                  'AnimusVirtualResolve',
                  (resolveData) => {
                    const issuer = resolveData.contextInfo?.issuer;
                    const resolved = resolveData.createData?.resource;
                    if (issuer && resolved !== undefined) {
                      plugin.reportHostResolution(
                        issuer,
                        resolveData.request,
                        resolved
                      );
                    }
                    const sideEffects = redirectSideEffects.get(resolveData);
                    const settings = resolveData.createData?.settings;
                    if (!settings) return;
                    if (sideEffects !== undefined) {
                      settings.sideEffects = sideEffects;
                      return;
                    }
                    const resource = resolveData.createData?.resource;
                    if (
                      resource !== undefined &&
                      keepsKitSourceEffects(
                        resource,
                        plugin.getExternalPackageDirs()
                      )
                    ) {
                      settings.sideEffects = true;
                    }
                  }
                );
              }
            );
          },
        });

        const actualLoaderPath = resolveAnimusLoaderPath();

        config.module = config.module || {};
        config.module.rules = config.module.rules || [];
        config.module.rules.push({
          test: (filePath: string) => isEngineTransformExtension(filePath),
          exclude: (filePath: string) => {
            if (!filePath.includes('node_modules')) return false;
            return !isExternalPackageFile(filePath);
          },
          enforce: 'pre',
          use: [
            {
              loader: actualLoaderPath,
              options: {
                development: context.dev === true,
                cssImportTarget: options.cssImportTarget,
                build,
                root: rootDir,
              },
            },
          ],
        });

        return config;
      },
    };
  };
}

interface KitResolveData {
  request: string;
  contextInfo?: { issuer?: string };
  createData?: { resource?: string; settings?: { sideEffects?: boolean } };
}

function bindTurbopackWatchDeathReport(
  outcome: TurbopackWatchOutcome,
  rootDir: string
): void {
  if (outcome.kind !== 'started') return;
  const handle = outcome.handle;
  handle.onDied = () => {
    console.error(
      `[animus-extract] dev watcher for ${rootDir} died — source edits are ` +
        'no longer extracted; restart the dev server'
    );
  };
}

const NEXT_PLUGIN_PACKAGE = '@animus-ui/next-plugin';

let warnedTurbopackCwd = false;

function reportFindings(
  options: AnimusNextOptions,
  diagnostics: ManifestDiagnostic[]
): void {
  surfaceManifestDiagnostics(
    { diagnostics },
    (line) => console.warn(`[animus-extract] ${line}`),
    {
      levels: options.diagnostics,
      strict: options.strict,
      info: (line) => {
        if (
          resolveVerbosity(options.verbose, process.env.ANIMUS_DEBUG) !==
          'quiet'
        ) {
          console.error(`[animus-extract] ${line}`);
        }
      },
    }
  );
}

function warnTurbopackCwdRoot(
  options: AnimusNextOptions,
  appRoot: string
): void {
  if (options.root !== undefined || warnedTurbopackCwd) return;
  const hasNextConfig = ['js', 'mjs', 'cjs', 'ts', 'mts'].some((ext) =>
    existsSync(join(appRoot, `next.config.${ext}`))
  );
  if (hasNextConfig) return;
  warnedTurbopackCwd = true;
  reportFindings(options, [
    hostFinding(
      TURBOPACK_CWD_ROOT,
      appRoot,
      'turbopack',
      'the current directory holds no next.config: under Turbopack, Animus ' +
        'reads the app from the current directory. Run next from the app ' +
        'directory, or pass withAnimus({ root }) naming it.'
    ),
  ]);
}

function withTranspiled<Config extends NextOwnedConfig>(
  nextConfig: NextConfigInput<Config>,
  packages: readonly string[]
): NextConfigInput<Config> {
  const declared = nextConfig.transpilePackages ?? [];
  const added = packages.filter((name) => !declared.includes(name));
  if (added.length === 0) return nextConfig;
  return { ...nextConfig, transpilePackages: [...declared, ...added] };
}

function withKeptDirSelector<Config extends NextOwnedConfig>(
  nextConfig: NextConfigInput<Config>,
  options: AnimusNextOptions,
  turbopack: boolean,
  appRoot: string
): NextConfigInput<Config> {
  if (options.keepDirSelector !== true) return nextConfig;
  const experimental = nextConfig.experimental ?? {};
  if (!nextNamesLightningCssFeature(appRoot, DIR_SELECTOR)) {
    if ((turbopack || experimental.useLightningcss) && !warnedLoweredDir) {
      warnedLoweredDir = true;
      reportFindings(options, [
        hostFinding(
          LOWERED_DIR_SELECTOR,
          'next.config',
          'keepDirSelector',
          "keeps :dir() in Animus's stylesheet, but this Next has no experimental.lightningCssFeatures to keep it in its own Lightning CSS pass, which lowers it to :lang() for the app's browserslist: an element that sets only dir does not match. Upgrade Next, or raise the browserslist to browsers that support :dir() (Chrome 120, Firefox 49, Safari 16.4)."
        ),
      ]);
    }
    return nextConfig;
  }
  const features = experimental.lightningCssFeatures ?? {};
  const exclude = features.exclude ?? [];
  if (exclude.includes(DIR_SELECTOR)) return nextConfig;
  return {
    ...nextConfig,
    experimental: {
      ...experimental,
      lightningCssFeatures: {
        ...features,
        exclude: [...exclude, DIR_SELECTOR],
      },
    },
  };
}

const DIR_SELECTOR = 'dir-selector';

function nextNamesLightningCssFeature(
  appRoot: string,
  feature: string
): boolean {
  try {
    const shared: { LIGHTNINGCSS_FEATURE_NAMES?: unknown } = createRequire(
      join(appRoot, 'package.json')
    )('next/dist/server/config-shared');
    const names = shared.LIGHTNINGCSS_FEATURE_NAMES;
    return Array.isArray(names) && names.includes(feature);
  } catch {
    return false;
  }
}

function transpiledPackages(rootDir: string): string[] {
  return [
    ...sourceKitDependencies(rootDir, requireEngine()).map((kit) => kit.name),
    NEXT_PLUGIN_PACKAGE,
  ];
}

function turbopackConfig<Config extends NextOwnedConfig>(
  nextConfig: NextConfigInput<Config>,
  options: AnimusNextOptions,
  appRoot: string
): TurbopackNextConfig<Config> {
  const resolveExtensions =
    nextConfig.turbopack?.resolveExtensions ??
    nextConfig.experimental?.turbo?.resolveExtensions;
  const outputExclude = nextConfig.distDir
    ? outputExclusion(appRoot, resolve(appRoot, nextConfig.distDir))
    : null;
  const load = (phase: string): Promise<TurbopackNextConfigObject<Config>> => {
    if (!analysesIn(phase)) {
      return Promise.resolve({
        ...nextConfig,
        turbopack: nextConfig.turbopack ?? {},
      });
    }
    return loadTurbopackFragment(
      options,
      phase,
      resolveExtensions,
      outputExclude,
      nextConfig.images?.disableStaticImages === true,
      appRoot,
      nextCacheDir(appRoot, nextConfig),
      nextConfig.distDir ?? '.next'
    ).then((fragment) => mergeTurbopackFragment(nextConfig, fragment));
  };
  function then<Resolved = TurbopackNextConfigObject<Config>, Rejected = never>(
    onResolved?:
      | ((
          config: TurbopackNextConfigObject<Config>
        ) => Resolved | PromiseLike<Resolved>)
      | null,
    onRejected?:
      | (<Thrown>(reason: Thrown) => Rejected | PromiseLike<Rejected>)
      | null
  ): Promise<Resolved | Rejected> {
    const phase =
      options.phase ??
      (isTurbopackDevelopment()
        ? PHASE_DEVELOPMENT_SERVER
        : PHASE_PRODUCTION_BUILD);
    return load(phase).then(onResolved, onRejected);
  }
  const config = Object.assign(load, { then });
  Object.defineProperty(config, 'then', { enumerable: false });
  return config;
}

const NEXT_TELEMETRY_FLUSH_SCRIPT = 'detached-flush.js';

const COMPILING_PHASES: ReadonlySet<string> = new Set([
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_ANALYZE,
]);

const COMMANDS_LOADING_BUILD_WITHOUT_COMPILING: ReadonlySet<string> = new Set([
  'analyze',
  'typegen',
]);

function nextCommand(argv: readonly string[]): string | undefined {
  if (basename(argv[1] ?? '') !== 'next') return undefined;
  return argv.slice(2).find((arg) => !arg.startsWith('-'));
}

export function analysesIn(
  phase: string,
  argv: readonly string[] = process.argv
): boolean {
  if (!COMPILING_PHASES.has(phase)) return false;
  if (basename(argv[1] ?? '') === NEXT_TELEMETRY_FLUSH_SCRIPT) return false;
  const command = nextCommand(argv);
  return !(
    phase === PHASE_PRODUCTION_BUILD &&
    command !== undefined &&
    COMMANDS_LOADING_BUILD_WITHOUT_COMPILING.has(command)
  );
}

function claimedByAnotherProcess(dir: string): boolean {
  try {
    const claim = readCliLockRecord(dir);
    return (
      claim.kind === 'held' &&
      claim.record.pid !== process.pid &&
      checkLockLiveness(claim.record).live
    );
  } catch {
    return false;
  }
}

let processCode: string | null = null;

function turbopackCode(): string {
  const engineBuild = requireEngine().engineBuildId();
  try {
    return `${engineBuild}:${codeIdentity(turbopackCodeDirs(__dirname))}`;
  } catch (error) {
    if (processCode === null) {
      processCode = `process:${randomUUID()}`;
      console.warn(
        `[animus-extract] could not fingerprint Animus's own code ` +
          `(${String(error)}); this process uses a session of its own, so ` +
          `Turbopack's cache of Animus transforms is not reused across runs`
      );
    }
    return `${engineBuild}:${processCode}`;
  }
}

function nextHasRuleConditions(appRoot: string): boolean {
  try {
    const manifest: { version?: unknown } = createRequire(
      join(appRoot, 'package.json')
    )('next/package.json');
    const major = Number.parseInt(String(manifest.version), 10);
    return major >= 16;
  } catch {
    return false;
  }
}

const turbopackLoads = new Map<string, Promise<TurbopackConfigFragment>>();

function nextCacheDir(
  rootDir: string,
  { distDir, output }: Pick<NextOwnedConfig, 'distDir' | 'output'>
): string {
  const buildDir = output === 'export' ? '.next' : (distDir ?? '.next');
  return resolve(rootDir, buildDir, 'cache', 'animus');
}

function loadTurbopackFragment(
  options: AnimusNextOptions,
  phase: string,
  resolveExtensions: readonly string[] | undefined,
  outputExclude: string | null,
  disableStaticImages: boolean,
  rootDir: string,
  cacheDir: string,
  distDir: string
): Promise<TurbopackConfigFragment> {
  const { verbose: _verbose, ...configured } = options;
  const id = turbopackSessionId({
    rootDir,
    distDir,
    phase,
    code: turbopackCode(),
    configuration: stableStringify([
      configured,
      resolveExtensions ?? null,
      disableStaticImages,
    ]),
  });
  const shared = turbopackLoads.get(id);
  if (shared !== undefined) return shared;
  const build = claimedByAnotherProcess(sessionArtifactDir(rootDir, id))
    ? `${id}-${process.pid}`
    : id;
  const fragment = analyzeForTurbopack(
    options,
    phase,
    rootDir,
    resolveExtensions,
    outputExclude,
    disableStaticImages,
    build,
    cacheDir
  );
  turbopackLoads.set(id, fragment);
  fragment.catch(() => {
    if (turbopackLoads.get(id) === fragment) turbopackLoads.delete(id);
  });
  return fragment;
}

async function analyzeForTurbopack(
  options: AnimusNextOptions,
  phase: string,
  rootDir: string,
  resolveExtensions: readonly string[] | undefined,
  outputExclude: string | null,
  disableStaticImages: boolean,
  build: string,
  cacheDir: string
): Promise<TurbopackConfigFragment> {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  const { mode } = resolveMode(options.mode, () =>
    development ? 'development' : 'production'
  );
  const session = new ExtractionSession(
    { ...options, mode },
    { unbundledComputedImports: true, build }
  );
  session.writesFontPreloadsModule = true;
  session.development = development;
  session.rootDir = rootDir;
  session.systemLoadCacheDir = cacheDir;
  if (outputExclude !== null) session.structuralExclude = [outputExclude];
  session.extensionPolicy = turbopackExtensionPolicy(resolveExtensions);
  session.assetClassification = nextImageAssetClassification(
    rootDir,
    disableStaticImages
  );
  session.aliasesFromTsconfig = true;
  let watcher: TurbopackWatcherHandle | null = null;
  if (development) {
    const outcome = startTurbopackWatcher(session, rootDir);
    bindTurbopackWatchDeathReport(outcome, rootDir);
    if (outcome.kind === 'started') watcher = outcome.handle;
  }
  try {
    await runSessionPipeline(session);
  } catch (err) {
    watcher?.close();
    session.close();
    throw err;
  }

  void watcher?.deliverHeldEvents();

  reportFindings(
    options,
    turbopackSideEffectsLimits(
      rootDir,
      session.externalSourceEntries,
      session.externalSourceSideEffects
    )
  );

  return buildTurbopackConfig({
    rootDir,
    loaderPath: resolveTurbopackLoaderPath(__dirname),
    options,
    externalSourceEntries: session.externalSourceEntries,
    sessionId: session.sessionId,
    sessionDir: session.sessionDir,
    development,
    kitDirs: nextHasRuleConditions(rootDir)
      ? session.externalPackageDirs
      : null,
  });
}

function mergeTurbopackFragment<Config extends NextOwnedConfig>(
  nextConfig: NextConfigInput<Config>,
  fragment: TurbopackConfigFragment
): TurbopackNextConfigObject<Config> {
  const existing: TurbopackOptions = nextConfig.turbopack ?? {};
  if (existing.rules && ANIMUS_TURBOPACK_RULE_GLOB in existing.rules) {
    throw new Error(
      `[animus-extract] turbopack.rules['${ANIMUS_TURBOPACK_RULE_GLOB}'] is already configured — remove the consumer rule or disable unstable_turbopack`
    );
  }

  return {
    ...nextConfig,
    turbopack: {
      ...existing,
      rules: { ...existing.rules, ...fragment.rules },
      resolveAlias: { ...existing.resolveAlias, ...fragment.resolveAlias },
    },
  };
}
