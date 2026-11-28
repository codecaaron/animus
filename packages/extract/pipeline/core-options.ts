import { realpathSync } from 'fs';
import { relative, resolve, sep } from 'path';

import {
  DIAGNOSTIC_LEVELS,
  hostFinding,
  OUTPUT_SOURCE,
} from './manifest-diagnostics';
import { isPathWithinRoot } from './source-identity';

import type { FetchPriority } from './font-preloads';
import type {
  DiagnosticLevels,
  ManifestDiagnostic,
} from './manifest-diagnostics';
import type { StylesheetDelivery } from './split-stylesheet';
import type { StaticCssConfig } from './static-css';

export const DRIVER_NAMESPACES = ['vite', 'next', 'cli'] as const;
export type DriverNamespace = (typeof DRIVER_NAMESPACES)[number];

const DRIVER_NAMESPACE_KEYS: ReadonlySet<string> = new Set(DRIVER_NAMESPACES);

export const STRUCTURAL_EXCLUDE = ['node_modules', '.next', '.animus'];

export const REPLACEABLE_DEFAULT_EXCLUDE = ['dist', '.test.', '.spec.'];

export const DEFAULT_EXCLUDE = [
  ...STRUCTURAL_EXCLUDE,
  ...REPLACEABLE_DEFAULT_EXCLUDE,
];

export type AnimusMode = 'development' | 'production';

export type Verbosity = 'quiet' | 'verbose' | 'trace';

export function resolveVerbosity(
  option: boolean | 'trace' | undefined,
  debugEnv: string | undefined
): Verbosity {
  if (option === 'trace' || debugEnv === 'trace') return 'trace';
  if (option === true || debugEnv === '1' || debugEnv === 'true') {
    return 'verbose';
  }
  return 'quiet';
}

export interface AnimusCoreOptions {
  system: string;
  systemExport?: string;
  exclude?: string[];
  analyzeIgnored?: string[];
  extensions?: string[];
  strict?: boolean;
  diagnostics?: DiagnosticLevels;
  verbose?: boolean | 'trace';
  prefix?: string;
  prefixContextualVars?: boolean;
  targets?: string | string[];
  keepDirSelector?: boolean;
  shortClassNames?: { prefix: string };
  lintFiles?: boolean;
  minify?: boolean;
  staticCss?: StaticCssConfig;
  layers?: string[];
  runtimeImport?: string;
  closedDynamicImports?: ClosedDynamicImport[];
  mode?: AnimusMode;
  fontPreloads?: FontPreloadEntry[];
  stylesheets?: StylesheetDelivery;
  root?: string;
}

export type FontPreloadEntry =
  | string
  | {
      family: string;
      weight?: number | string;
      style?: string;
      unicodeRange?: string;
      fetchpriority?: FetchPriority;
    };

export const CORE_OPTION_KEYS: ReadonlySet<string> = new Set([
  'system',
  'systemExport',
  'exclude',
  'analyzeIgnored',
  'extensions',
  'strict',
  'diagnostics',
  'verbose',
  'prefix',
  'prefixContextualVars',
  'targets',
  'keepDirSelector',
  'shortClassNames',
  'lintFiles',
  'minify',
  'staticCss',
  'layers',
  'mode',
  'root',
  'runtimeImport',
  'closedDynamicImports',
  'fontPreloads',
  'stylesheets',
]);

export interface ClosedDynamicImport {
  importer: string;
  enclosingFunction: string;
  targets: 'build-chunks';
}

const CLOSED_SITE_KEYS = 'enclosingFunction,importer,targets';

const isClosedSite = (site: unknown): site is ClosedDynamicImport => {
  if (Object.prototype.toString.call(site) !== '[object Object]') return false;
  const fields = new Map(Object.entries(Object(site)));
  const named = (key: string) => {
    const value = fields.get(key);
    return isString(value) && value !== '';
  };
  return (
    [...fields.keys()].sort().join(',') === CLOSED_SITE_KEYS &&
    named('importer') &&
    named('enclosingFunction') &&
    fields.get('targets') === 'build-chunks'
  );
};

const isClosedDynamicImports = (
  value: unknown
): value is ClosedDynamicImport[] =>
  Array.isArray(value) && value.every(isClosedSite);

export class AnimusConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AnimusConfigError';
  }
}

export type AssertKnownOptionKeysOpts =
  | { onUnknownKey?: 'throw' }
  | { onUnknownKey: 'warn'; warn: (message: string) => void };

export function assertKnownOptionKeys<Value>(
  raw: Readonly<Record<string, Value>>,
  ownKeys: readonly string[] = [],
  rejectKeys: ReadonlyArray<{ key: string; reason: string }> = [],
  opts: AssertKnownOptionKeysOpts = {}
): void {
  const surface = (message: string): void => {
    if (opts.onUnknownKey === 'warn') {
      opts.warn(message);
      return;
    }
    throw new AnimusConfigError(message);
  };
  const own = new Set(ownKeys);
  for (const key of Object.keys(raw)) {
    if (raw[key] === undefined) continue;
    const rejected = rejectKeys.find((entry) => entry.key === key);
    if (rejected) {
      surface(
        `Option "${key}" is not supported by this driver: ${rejected.reason}`
      );
      continue;
    }
    if (
      CORE_OPTION_KEYS.has(key) ||
      DRIVER_NAMESPACE_KEYS.has(key) ||
      own.has(key)
    ) {
      continue;
    }
    const nearest = suggestNearest(key);
    surface(
      `Unknown option "${key}".${nearest ? ` Did you mean "${nearest}"?` : ''} ` +
        `Core keys: ${[...CORE_OPTION_KEYS].join(', ')}. ` +
        `Driver namespaces: ${DRIVER_NAMESPACES.join(', ')}.`
    );
  }
  const mode = raw['mode'];
  if (mode !== undefined && mode !== 'development' && mode !== 'production') {
    throw new AnimusConfigError(
      `Invalid mode "${String(mode)}" — expected "development" or "production".`
    );
  }
  for (const { key, ok, expected } of CORE_VALUE_GATES) {
    const value = raw[key];
    if (value === undefined || ok(value)) continue;
    throw new AnimusConfigError(
      `Invalid value for "${key}" — expected ${expected}, got ` +
        `${JSON.stringify(value)}.`
    );
  }
}

type CoreOptionValue =
  | string
  | boolean
  | readonly string[]
  | DiagnosticLevels
  | readonly ClosedDynamicImport[]
  | { prefix: string };

const isString = (value: unknown): value is string => typeof value === 'string';

const isNonEmptyString = (value: unknown): value is string =>
  isString(value) && value !== '';

const isBoolean = (value: unknown): value is boolean =>
  typeof value === 'boolean';

const isVerbose = (value: unknown): value is boolean | 'trace' =>
  isBoolean(value) || value === 'trace';

const isStringArray = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every(isString);

const isDiagnosticLevels = (value: unknown): value is DiagnosticLevels =>
  Object.prototype.toString.call(value) === '[object Object]' &&
  Object.values(Object(value)).every(
    (level) => isString(level) && DIAGNOSTIC_LEVELS.has(level)
  );

const isShortClassNames = (value: unknown): value is { prefix: string } => {
  if (Object.prototype.toString.call(value) !== '[object Object]') return false;
  const fields = new Map(Object.entries(Object(value)));
  const prefix = fields.get('prefix');
  return (
    fields.size === 1 &&
    isString(prefix) &&
    /^[A-Za-z][A-Za-z0-9]*$/.test(prefix)
  );
};

const isStringOrStringArray = (
  value: unknown
): value is string | readonly string[] =>
  isString(value) || isStringArray(value);

const CORE_VALUE_GATES: ReadonlyArray<{
  key: string;
  ok: (value: unknown) => value is CoreOptionValue;
  expected: string;
}> = [
  {
    key: 'system',
    ok: isString,
    expected: 'a string path',
  },
  {
    key: 'systemExport',
    ok: isNonEmptyString,
    expected: "a string naming one of the system file's exports",
  },
  { key: 'root', ok: isString, expected: 'a string path' },
  {
    key: 'exclude',
    ok: isStringArray,
    expected: 'an array of string patterns',
  },
  {
    key: 'analyzeIgnored',
    ok: isStringArray,
    expected: 'an array of string patterns',
  },
  {
    key: 'extensions',
    ok: isStringArray,
    expected: 'an array of string extensions',
  },
  { key: 'strict', ok: isBoolean, expected: 'a boolean' },
  {
    key: 'diagnostics',
    ok: isDiagnosticLevels,
    expected: "an object mapping codes to 'off', 'info', 'warn' or 'error'",
  },
  { key: 'verbose', ok: isVerbose, expected: "a boolean or 'trace'" },
  { key: 'minify', ok: isBoolean, expected: 'a boolean' },
  { key: 'keepDirSelector', ok: isBoolean, expected: 'a boolean' },
  {
    key: 'shortClassNames',
    ok: isShortClassNames,
    expected: '{ prefix } with a letter, then letters and digits',
  },
  { key: 'lintFiles', ok: isBoolean, expected: 'a boolean' },
  { key: 'prefix', ok: isString, expected: 'a string' },
  {
    key: 'closedDynamicImports',
    ok: isClosedDynamicImports,
    expected:
      "an array of { importer, enclosingFunction, targets: 'build-chunks' }",
  },
  {
    key: 'runtimeImport',
    ok: (value): value is string => isString(value) && value !== '',
    expected: 'a module specifier',
  },
  { key: 'prefixContextualVars', ok: isBoolean, expected: 'a boolean' },
  {
    key: 'stylesheets',
    ok: (value): value is string => value === 'single' || value === 'split',
    expected: "'single' or 'split'",
  },
  {
    key: 'targets',
    ok: isStringOrStringArray,
    expected: 'a string or an array of strings',
  },
  {
    key: 'layers',
    ok: isStringArray,
    expected: 'an array of layer names',
  },
];

function suggestNearest(key: string): string | null {
  const lower = key.toLowerCase();
  let best: string | null = null;
  let bestScore = 3;
  for (const candidate of CORE_OPTION_KEYS) {
    const score = editDistance(lower, candidate.toLowerCase());
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

export interface ExcludeMatcher {
  readonly patterns: readonly string[];
  stats(): ReadonlyMap<string, number>;
  unmatched(): string[];
  matches(fullPath: string, relativePath: string): boolean;
  explain(fullPath: string, relativePath: string): string | null;
  skipsDirectory?(fullPath: string, relativePath: string): boolean;
}

const GLOB_META = /[*?]/;

const WORD = /[A-Za-z0-9]/;

function compilePattern(raw: string): (full: string, rel: string) => boolean {
  let pattern = raw.split('\\').join('/');
  while (pattern.startsWith('./')) pattern = pattern.slice(2);
  if (pattern === '') return () => false;
  if (!GLOB_META.test(pattern)) {
    const open = WORD.test(pattern[0]!);
    const close = WORD.test(pattern[pattern.length - 1]!);
    const absolute = /^(?:[A-Za-z]:)?\//.test(pattern);
    return (full, rel) => {
      const path = (absolute ? full : rel).split('\\').join('/');
      for (
        let at = path.indexOf(pattern);
        at !== -1;
        at = path.indexOf(pattern, at + 1)
      ) {
        const before = path[at - 1];
        const after = path[at + pattern.length];
        if (
          (!open || before === undefined || !WORD.test(before)) &&
          (!close || after === undefined || !WORD.test(after))
        ) {
          return true;
        }
      }
      return false;
    };
  }
  const regex = globToRegExp(pattern);
  return (_full, rel) => {
    const normalized = rel.split('\\').join('/');
    if (regex.test(normalized)) return true;
    for (
      let slash = normalized.indexOf('/');
      slash !== -1;
      slash = normalized.indexOf('/', slash + 1)
    ) {
      if (regex.test(normalized.slice(0, slash))) return true;
    }
    return false;
  };
}

function compileStructural(
  pattern: string
): (full: string, rel: string) => boolean {
  return (full, rel) => full.includes(pattern) || rel.includes(pattern);
}

export function matchesAnyPattern(
  patterns: readonly string[]
): (fullPath: string, relativePath: string) => boolean {
  const tests = patterns.map(compilePattern);
  return (full, rel) => tests.some((test) => test(full, rel));
}

export function globToRegExp(glob: string): RegExp {
  let out = '';
  let i = 0;
  const normalized = glob.split('\\').join('/');
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          out += '(?:[^/]+/)*';
          i += 3;
        } else {
          out += '.*';
          i += 2;
        }
      } else {
        out += '[^/]*';
        i += 1;
      }
    } else if (ch === '?') {
      out += '[^/]';
      i += 1;
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${out}$`);
}

function compileOutputDir(dir: string): (full: string, rel: string) => boolean {
  return (_full, rel) => {
    const normalized = rel.split('\\').join('/');
    return normalized === dir || normalized.startsWith(`${dir}/`);
  };
}

export function createExcludeMatcher(
  userPatterns?: readonly string[],
  outputDirs: readonly string[] = []
): ExcludeMatcher {
  const userList = userPatterns ?? REPLACEABLE_DEFAULT_EXCLUDE;
  const compiled: Array<{
    pattern: string;
    test: (full: string, rel: string) => boolean;
    isUser: boolean;
  }> = [];
  for (const pattern of STRUCTURAL_EXCLUDE) {
    compiled.push({
      pattern,
      test: compileStructural(pattern),
      isUser: userList.includes(pattern),
    });
  }
  for (const dir of outputDirs) {
    compiled.push({ pattern: dir, test: compileOutputDir(dir), isUser: false });
  }
  for (const pattern of userList) {
    if (STRUCTURAL_EXCLUDE.includes(pattern)) continue;
    compiled.push({ pattern, test: compilePattern(pattern), isUser: true });
  }
  const hits = new Map<string, number>(compiled.map((c) => [c.pattern, 0]));
  const explain = (full: string, rel: string): string | null => {
    let excludedBy: string | null = null;
    for (const { pattern, test, isUser } of compiled) {
      if (excludedBy !== null && !isUser) continue;
      if (!test(full, rel)) continue;
      hits.set(pattern, (hits.get(pattern) ?? 0) + 1);
      excludedBy ??= pattern;
    }
    return excludedBy;
  };
  return {
    patterns: compiled.map((c) => c.pattern),
    matches: (full, rel) => explain(full, rel) !== null,
    explain,
    stats: () => hits,
    unmatched: () =>
      (userPatterns ?? []).filter(
        (pattern) =>
          hits.get(pattern) === 0 && !DEFAULT_EXCLUDE.includes(pattern)
      ),
  };
}

export function outputExclusion(root: string, outDir: string): string | null {
  if (!isPathWithinRoot(root, outDir)) return null;
  const rel = relative(root, outDir);
  return rel === '' ? null : rel.split(sep).join('/');
}

export function outputSourceGuard(
  root: string,
  outputDirs: readonly string[]
): (absPath: string) => string | null {
  if (outputDirs.length === 0) return () => null;
  const realDirs = outputDirs.map((dir) => ({
    dir,
    real: realPathOf(resolve(root, dir)),
  }));
  return (absPath) => {
    const real = realPathOf(absPath);
    return realDirs.find((o) => isPathWithinRoot(o.real, real))?.dir ?? null;
  };
}

export function outputSourceDiagnostic(
  relPath: string,
  outputDir: string
): ManifestDiagnostic {
  return hostFinding(
    OUTPUT_SOURCE,
    relPath,
    'discovery',
    `resolves into the output directory '${outputDir}', which is never source; it is not analysed`
  );
}

function realPathOf(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

export type OptionProvenance = 'explicit' | 'driver-default' | 'default';

export interface ResolvedMode {
  mode: AnimusMode;
  provenance: OptionProvenance;
}

export function resolveMode(
  explicit: AnimusMode | undefined,
  driverDefault: () => AnimusMode
): ResolvedMode {
  if (explicit === 'development' || explicit === 'production') {
    return { mode: explicit, provenance: 'explicit' };
  }
  return { mode: driverDefault(), provenance: 'driver-default' };
}
