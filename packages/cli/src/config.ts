import {
  AnimusConfigError,
  assertKnownOptionKeys,
  createExcludeMatcher,
  DIAGNOSTIC_LEVELS,
  resolveMode,
  viteConditions,
} from '@animus-ui/extract/pipeline';
import { ANIMUS_ARTIFACT_DIR } from '@animus-ui/extract/session';
import { existsSync, readFileSync } from 'fs';
import { dirname, isAbsolute, resolve } from 'path';
import { pathToFileURL } from 'url';

import type {
  AnimusCoreOptions,
  AnimusMode,
  DiagnosticLevel,
  DiagnosticLevels,
  OptionProvenance,
  StaticCssComponentOverride,
  StaticCssConfig,
} from '@animus-ui/extract/pipeline';

export const CONFIG_FILENAMES = [
  'animus.config.json',
  'animus.config.mjs',
  'animus.config.js',
  'animus.config.ts',
] as const;

export interface CliNamespaceOptions {
  outDir?: string;
  conditions?: string[];
}

const CLI_NAMESPACE_KEYS = [
  'outDir',
  'conditions',
] as const satisfies readonly (keyof CliNamespaceOptions)[];

type ConfigInput<Value> = Value extends readonly (infer Item)[]
  ? readonly ConfigInput<Item>[]
  : Value extends object
    ? { readonly [Key in keyof Value]: ConfigInput<Value[Key]> }
    : Value;

export type AnimusCliConfig = {
  readonly [Key in keyof AnimusCoreOptions]?: ConfigInput<
    AnimusCoreOptions[Key]
  >;
} & {
  readonly cli?: ConfigInput<CliNamespaceOptions>;
  readonly vite?: object;
  readonly next?: object;
};

export const defineConfig = (config: AnimusCliConfig): AnimusCliConfig =>
  config;

export interface CliFlags {
  system?: string;
  root?: string;
  config?: string;
  outDir?: string;
  strict?: boolean;
  verbose?: boolean | 'trace';
  mode?: string;
  targets?: string;
  exclude?: string[];
  conditions?: string[];
}

export type CliRootSource = 'flag' | 'config-file' | 'config-dir' | 'cwd';

export interface ResolvedCliConfig {
  driver: 'cli';
  root: string;
  rootSource: CliRootSource;
  configFile: string | null;
  options: AnimusCoreOptions;
  outDir: string;
  conditions: readonly string[];
  excludePatterns: readonly string[];
  mode: AnimusMode;
  provenance: Record<string, OptionProvenance>;
}

interface ConfigRecord {
  [key: string]: ConfigValue;
}

type ConfigValue =
  | null
  | undefined
  | boolean
  | number
  | string
  | bigint
  | symbol
  | ConfigRecord
  | readonly ConfigValue[]
  | Function;

export interface LoadedCliConfig {
  core: Partial<AnimusCoreOptions>;
  cli: CliNamespaceOptions;
}

const isConfigRecord = <Value>(value: Value): value is Value & ConfigRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isConfigString = <Value>(value: Value): value is Value & string =>
  typeof value === 'string';

const isConfigBoolean = <Value>(value: Value): value is Value & boolean =>
  typeof value === 'boolean';

const isConfigNumber = <Value>(value: Value): value is Value & number =>
  typeof value === 'number';

const isConfigStringArray = <Value>(value: Value): value is Value & string[] =>
  Array.isArray(value) && value.every((entry) => isConfigString(entry));

function isStaticCssComponentOverride<Value>(
  value: Value
): value is Value & StaticCssComponentOverride {
  if (!isConfigRecord(value)) return false;
  const variants = value.variants;
  if (
    variants !== undefined &&
    variants !== '*' &&
    (!isConfigRecord(variants) ||
      Object.values(variants).some(
        (entry) => entry !== '*' && !isConfigStringArray(entry)
      ))
  ) {
    return false;
  }
  const states = value.states;
  if (states !== undefined && states !== '*' && !isConfigStringArray(states)) {
    return false;
  }
  return (
    value.dynamicProps === undefined || isConfigStringArray(value.dynamicProps)
  );
}

function isStaticCssConfig<Value>(
  value: Value
): value is Value & StaticCssConfig {
  if (!isConfigRecord(value)) return false;
  if (
    value.components !== undefined &&
    (!isConfigRecord(value.components) ||
      Object.values(value.components).some(
        (component) => !isStaticCssComponentOverride(component)
      ))
  ) {
    return false;
  }
  if (value.systemProps === undefined) return true;
  if (!isConfigRecord(value.systemProps)) return false;
  return Object.values(value.systemProps).every(
    (values) =>
      Array.isArray(values) &&
      values.every(
        (entry) =>
          isConfigString(entry) ||
          isConfigNumber(entry) ||
          (isConfigRecord(entry) &&
            Object.values(entry).every(
              (responsiveValue) =>
                isConfigString(responsiveValue) ||
                isConfigNumber(responsiveValue)
            ))
      )
  );
}

function configObject<Value>(value: Value, message: string): ConfigRecord {
  if (isConfigRecord(value)) return value;
  throw new AnimusConfigError(message);
}

function configStaticCss(value: ConfigValue): StaticCssConfig | undefined {
  if (value === undefined) return undefined;
  if (isStaticCssConfig(value)) return value;
  throw new AnimusConfigError(
    `Invalid value for "staticCss" — expected a static CSS declaration object, got ` +
      `${JSON.stringify(value)}.`
  );
}

function configDiagnostics(value: ConfigValue): DiagnosticLevels | undefined {
  if (!isConfigRecord(value)) return undefined;
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, DiagnosticLevel] =>
        isConfigString(entry[1]) && DIAGNOSTIC_LEVELS.has(entry[1])
    )
  );
}

function cliNamespace(value: ConfigValue): ConfigRecord {
  if (value === undefined) return {};
  if (!isConfigRecord(value)) {
    throw new AnimusConfigError(
      `Invalid value for "cli" — expected an object of CLI options, got ` +
        `${JSON.stringify(value)}.`
    );
  }
  for (const key of Object.keys(value)) {
    if (
      value[key] === undefined ||
      CLI_NAMESPACE_KEYS.some((known) => known === key)
    ) {
      continue;
    }
    const nearest = CLI_NAMESPACE_KEYS.find(
      (known) => known.toLowerCase() === key.toLowerCase()
    );
    throw new AnimusConfigError(
      `Unknown option "cli.${key}".${nearest ? ` Did you mean "cli.${nearest}"?` : ''} ` +
        `CLI keys: ${CLI_NAMESPACE_KEYS.join(', ')}.`
    );
  }
  return value;
}

function parseLoadedCliConfig(raw: ConfigRecord): LoadedCliConfig {
  assertKnownOptionKeys(raw);
  const cli = cliNamespace(raw.cli);
  if (cli.outDir !== undefined && !isConfigString(cli.outDir)) {
    throw new AnimusConfigError(
      `Invalid value for "cli.outDir" — expected a string path, got ` +
        `${JSON.stringify(cli.outDir)}.`
    );
  }
  if (cli.conditions !== undefined && !isConfigStringArray(cli.conditions)) {
    throw new AnimusConfigError(
      `Invalid value for "cli.conditions" — expected an array of condition names, got ` +
        `${JSON.stringify(cli.conditions)}.`
    );
  }
  return {
    core: {
      system: isConfigString(raw.system) ? raw.system : undefined,
      systemExport: isConfigString(raw.systemExport)
        ? raw.systemExport
        : undefined,
      root: isConfigString(raw.root) ? raw.root : undefined,
      exclude: isConfigStringArray(raw.exclude) ? raw.exclude : undefined,
      extensions: isConfigStringArray(raw.extensions)
        ? raw.extensions
        : undefined,
      strict: isConfigBoolean(raw.strict) ? raw.strict : undefined,
      diagnostics: configDiagnostics(raw.diagnostics),
      verbose:
        isConfigBoolean(raw.verbose) || raw.verbose === 'trace'
          ? raw.verbose
          : undefined,
      prefix: isConfigString(raw.prefix) ? raw.prefix : undefined,
      prefixContextualVars: isConfigBoolean(raw.prefixContextualVars)
        ? raw.prefixContextualVars
        : undefined,
      targets:
        isConfigString(raw.targets) || isConfigStringArray(raw.targets)
          ? raw.targets
          : undefined,
      keepDirSelector: isConfigBoolean(raw.keepDirSelector)
        ? raw.keepDirSelector
        : undefined,
      shortClassNames:
        isConfigRecord(raw.shortClassNames) &&
        isConfigString(raw.shortClassNames.prefix)
          ? { prefix: raw.shortClassNames.prefix }
          : undefined,
      lintFiles: isConfigBoolean(raw.lintFiles) ? raw.lintFiles : undefined,
      minify: isConfigBoolean(raw.minify) ? raw.minify : undefined,
      staticCss: configStaticCss(raw.staticCss),
      layers: isConfigStringArray(raw.layers) ? raw.layers : undefined,
      analyzeIgnored: isConfigStringArray(raw.analyzeIgnored)
        ? raw.analyzeIgnored
        : undefined,
      runtimeImport: isConfigString(raw.runtimeImport)
        ? raw.runtimeImport
        : undefined,
      closedDynamicImports: Array.isArray(raw.closedDynamicImports)
        ? raw.closedDynamicImports
        : undefined,
      fontPreloads: Array.isArray(raw.fontPreloads)
        ? raw.fontPreloads
        : undefined,
      stylesheets:
        raw.stylesheets === 'single' || raw.stylesheets === 'split'
          ? raw.stylesheets
          : undefined,
      mode:
        raw.mode === 'development' || raw.mode === 'production'
          ? raw.mode
          : undefined,
    },
    cli: {
      outDir: cli.outDir,
      conditions: cli.conditions,
    },
  };
}

async function loadConfigFile(path: string): Promise<ConfigRecord> {
  if (path.endsWith('.json')) {
    try {
      return configObject(
        JSON.parse(readFileSync(path, 'utf-8')),
        `${path} must contain a config object`
      );
    } catch (error) {
      throw new AnimusConfigError(`Failed to parse ${path}: ${String(error)}`);
    }
  }
  try {
    const mod = configObject(
      await import(pathToFileURL(path).href),
      `${path} must evaluate to a module object`
    );
    const value = mod.default ?? mod;
    return configObject(value, `${path} must default-export a config object`);
  } catch (error) {
    if (error instanceof AnimusConfigError) throw error;
    const code =
      isConfigRecord(error) && isConfigString(error.code)
        ? error.code
        : undefined;
    if (path.endsWith('.ts') && code === 'ERR_UNKNOWN_FILE_EXTENSION') {
      throw new AnimusConfigError(
        `${path}: this Node runtime cannot evaluate TypeScript config files ` +
          `(native type stripping requires Node >= 23.6 unflagged; the ` +
          `supported floor for .ts configs). Use animus.config.mjs or ` +
          `animus.config.json instead.`
      );
    }
    throw new AnimusConfigError(
      `Failed to load config ${path}: ${String(error)}`
    );
  }
}

export interface ProjectLocation {
  configFile: string | null;
  loaded: LoadedCliConfig;
  root: string;
  rootSource: CliRootSource;
  outDir: string;
  outDirExplicit: boolean;
}

export async function locateProject(
  flags: Pick<CliFlags, 'root' | 'config' | 'outDir'>,
  cwd: string
): Promise<ProjectLocation> {
  const flagRoot = flags.root ? resolve(cwd, flags.root) : null;

  let configFile: string | null = null;
  if (flags.config) {
    configFile = resolve(cwd, flags.config);
    if (!existsSync(configFile)) {
      throw new AnimusConfigError(`Config file not found: ${configFile}`);
    }
  } else {
    for (const name of CONFIG_FILENAMES) {
      const candidate = resolve(flagRoot ?? cwd, name);
      if (existsSync(candidate)) {
        configFile = candidate;
        break;
      }
    }
  }

  const loaded = parseLoadedCliConfig(
    configFile ? await loadConfigFile(configFile) : {}
  );
  const raw = loaded.core;
  const fileRoot = raw.root;
  const configDir = configFile ? dirname(configFile) : cwd;
  let rootSource: CliRootSource;
  let effectiveRoot: string;
  if (flagRoot !== null) {
    rootSource = 'flag';
    effectiveRoot = flagRoot;
  } else if (fileRoot !== undefined) {
    rootSource = 'config-file';
    effectiveRoot = resolve(configDir, fileRoot);
  } else if (configFile) {
    rootSource = 'config-dir';
    effectiveRoot = configDir;
  } else {
    rootSource = 'cwd';
    effectiveRoot = cwd;
  }
  const outDirSetting =
    flags.outDir ?? loaded.cli.outDir ?? ANIMUS_ARTIFACT_DIR;
  return {
    configFile,
    loaded,
    root: effectiveRoot,
    rootSource,
    outDir: isAbsolute(outDirSetting)
      ? outDirSetting
      : resolve(effectiveRoot, outDirSetting),
    outDirExplicit:
      flags.outDir !== undefined || loaded.cli.outDir !== undefined,
  };
}

export async function resolveCliConfig(
  flags: CliFlags,
  cwd: string
): Promise<ResolvedCliConfig> {
  const {
    configFile,
    loaded,
    root: effectiveRoot,
    rootSource,
    outDir,
    outDirExplicit,
  } = await locateProject(flags, cwd);
  const raw = loaded.core;

  const provenance: Record<string, OptionProvenance> = {};
  const pick = <K extends keyof AnimusCoreOptions>(
    key: K,
    flagValue: AnimusCoreOptions[K] | undefined
  ): AnimusCoreOptions[K] | undefined => {
    if (flagValue !== undefined) {
      provenance[key] = 'explicit';
      return flagValue;
    }
    const fileValue = raw[key];
    if (fileValue !== undefined) {
      provenance[key] = 'explicit';
      return fileValue;
    }
    provenance[key] = 'default';
    return undefined;
  };

  const system = pick('system', flags.system);
  if (system === undefined || system.length === 0) {
    throw new AnimusConfigError(
      'Missing required option `system` — pass --system ./src/ds.ts or set ' +
        '"system" in animus.config.'
    );
  }

  const fileExclude = raw.exclude;
  const flagExclude = flags.exclude;
  const excludeIsExplicit =
    fileExclude !== undefined ||
    (flagExclude !== undefined && flagExclude.length > 0);
  const exclude = [...(fileExclude ?? []), ...(flagExclude ?? [])];
  provenance['exclude'] = excludeIsExplicit ? 'explicit' : 'default';

  if (
    flags.mode !== undefined &&
    flags.mode !== 'development' &&
    flags.mode !== 'production'
  ) {
    throw new AnimusConfigError(
      `Invalid --mode "${flags.mode}" — expected "development" or "production".`
    );
  }
  const resolvedMode = resolveMode(flags.mode ?? raw.mode, () => 'production');
  provenance['mode'] = resolvedMode.provenance;

  provenance['outDir'] = outDirExplicit ? 'explicit' : 'driver-default';
  const conditions = viteConditions(
    flags.conditions !== undefined && flags.conditions.length > 0
      ? flags.conditions
      : (loaded.cli.conditions ?? []),
    resolvedMode.mode === 'production'
  );
  provenance['conditions'] =
    conditions.length > 0 ? 'explicit' : 'driver-default';

  const options: AnimusCoreOptions = {
    system,
    systemExport: pick('systemExport', undefined),
    exclude: excludeIsExplicit ? exclude : undefined,
    extensions: pick('extensions', undefined),
    strict: pick('strict', flags.strict),
    diagnostics: pick('diagnostics', undefined),
    verbose: pick('verbose', flags.verbose),
    prefix: pick('prefix', undefined),
    prefixContextualVars: pick('prefixContextualVars', undefined),
    targets: pick('targets', flags.targets),
    keepDirSelector: pick('keepDirSelector', undefined),
    shortClassNames: pick('shortClassNames', undefined),
    lintFiles: pick('lintFiles', undefined),
    minify: pick('minify', undefined),
    staticCss: pick('staticCss', undefined),
    layers: pick('layers', undefined),
    analyzeIgnored: pick('analyzeIgnored', undefined),
    runtimeImport: pick('runtimeImport', undefined),
    closedDynamicImports: pick('closedDynamicImports', undefined),
    fontPreloads: pick('fontPreloads', undefined),
    stylesheets: pick('stylesheets', undefined),
    mode: resolvedMode.mode,
  };

  const excludePatterns = createExcludeMatcher(options.exclude).patterns;

  return {
    driver: 'cli',
    root: effectiveRoot,
    rootSource,
    configFile,
    options,
    outDir,
    conditions,
    excludePatterns,
    mode: resolvedMode.mode,
    provenance,
  };
}

export function inferredRootNotice(
  config: ResolvedCliConfig,
  cwd: string
): string | null {
  if (config.rootSource !== 'config-dir' || config.root === cwd) return null;
  return (
    `root ${config.root} was inferred from the directory of ${config.configFile} ` +
    `— every relative path resolves against it, not against ${cwd}. ` +
    `Pass --root to choose the root yourself.`
  );
}

export function projectResolvedConfig(config: ResolvedCliConfig) {
  return {
    driver: config.driver,
    root: config.root,
    configFile: config.configFile,
    outDir: config.outDir,
    conditions: config.conditions,
    mode: config.mode,
    system: config.options.system,
    systemExport: config.options.systemExport ?? null,
    strict: config.options.strict ?? false,
    diagnostics: config.options.diagnostics ?? null,
    verbose: config.options.verbose ?? false,
    targets: config.options.targets ?? null,
    keepDirSelector: config.options.keepDirSelector ?? false,
    shortClassNames: config.options.shortClassNames ?? null,
    lintFiles: config.options.lintFiles ?? false,
    minify: config.options.minify ?? null,
    prefix: config.options.prefix ?? null,
    prefixContextualVars: config.options.prefixContextualVars ?? false,
    layers: config.options.layers ?? null,
    extensions: config.options.extensions ?? null,
    staticCss: config.options.staticCss ?? null,
    runtimeImport: config.options.runtimeImport ?? null,
    closedDynamicImports: config.options.closedDynamicImports ?? null,
    fontPreloads: config.options.fontPreloads ?? null,
    stylesheets: config.options.stylesheets ?? 'single',
    exclude: config.excludePatterns,
    analyzeIgnored: config.options.analyzeIgnored ?? null,
    provenance: config.provenance,
  };
}
