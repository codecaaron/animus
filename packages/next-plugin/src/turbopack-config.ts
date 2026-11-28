import {
  ENGINE_TRANSFORM_EXTENSIONS,
  fileSideEffects,
  findPackageRoot,
  hostFinding,
  isDeclarationFile,
  kitSourceModuleSideEffects,
  TURBOPACK_SIDE_EFFECTS,
} from '@animus-ui/extract/pipeline';
import {
  ANIMUS_CSS_MODULE_ID,
  FONT_PRELOADS_ARTIFACT,
  FONT_PRELOADS_MODULE_ID,
  STYLES_ARTIFACT,
  SYSTEM_PROPS_ARTIFACT,
  TURBOPACK_SYSTEM_PROPS_ID,
} from '@animus-ui/extract/session';
import { createHash } from 'crypto';
import { readdirSync, readFileSync, realpathSync, statSync } from 'fs';
import { createRequire } from 'module';
import { dirname, join, relative, resolve, sep } from 'path';

import { resolveLoaderPath } from './loader-path';

import type { TurbopackLoaderOptions } from './turbopack-loader';
import type { AnimusNextOptions } from './types';
import type { ManifestDiagnostic } from '@animus-ui/extract/pipeline';

export type TurbopackMode = 'off' | 'auto' | 'on';

type TurbopackLoaderMatch =
  | { path: RegExp }
  | { not: { path: RegExp } }
  | { content: RegExp };

interface TurbopackRuleCondition {
  any: TurbopackLoaderMatch[];
}

export interface TurbopackRule {
  loaders: Array<{ loader: string; options: TurbopackLoaderOptions }>;
  condition?: TurbopackRuleCondition;
}

export interface TurbopackConfigFragment {
  rules: Record<string, TurbopackRule>;
  resolveAlias: Record<string, string>;
}

export const ANIMUS_TURBOPACK_RULE_GLOB = `*.{${ENGINE_TRANSFORM_EXTENSIONS.join(',')}}`;

export { TURBOPACK_SYSTEM_PROPS_ID };

export function resolveTurbopackMode(options: AnimusNextOptions): boolean {
  const mode: TurbopackMode =
    options.turbopack?.mode ?? options.unstable_turbopack?.mode ?? 'auto';
  if (mode === 'on') return true;
  if (mode === 'auto') return process.env.TURBOPACK !== undefined;
  return false;
}

export function isTurbopackDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

export function turbopackSessionId(args: {
  rootDir: string;
  distDir: string;
  phase: string;
  code: string;
  configuration: string;
}): string {
  const root = realPath(args.rootDir);
  const digest = createHash('sha256')
    .update(
      JSON.stringify([
        root,
        resolve(root, args.distDir),
        args.phase,
        args.code,
        args.configuration,
      ])
    )
    .digest('hex')
    .slice(0, 16);
  return `${digest}-${args.phase}`;
}

const CODE_FILE = /\.[cm]?[jt]s$/;

export function turbopackCodeDirs(pluginDir: string): string[] {
  const extractSession = createRequire(join(pluginDir, 'index.js')).resolve(
    '@animus-ui/extract/session'
  );
  return [
    dirname(resolveTurbopackLoaderPath(pluginDir)),
    dirname(extractSession),
  ];
}

export function codeIdentity(dirs: readonly string[]): string {
  const hash = createHash('sha256');
  for (const dir of dirs) {
    const files = readdirSync(dir)
      .filter(
        (name) =>
          CODE_FILE.test(name) &&
          !isDeclarationFile(name) &&
          statSync(join(dir, name)).isFile()
      )
      .sort();
    for (const name of files) {
      hash.update(`${name}\0`);
      hash.update(readFileSync(join(dir, name)));
    }
  }
  return hash.digest('hex');
}

const NODE_MODULES_SEGMENT = '/node_modules/';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function installedKitPath(dir: string): RegExp | null {
  const real = realPath(dir).split(sep).join('/');
  const at = real.lastIndexOf(NODE_MODULES_SEGMENT);
  if (at === -1) return null;
  const tail = real.slice(at + NODE_MODULES_SEGMENT.length);
  return new RegExp(`(?:^|/)node_modules/${escapeRegExp(tail)}/`);
}

const BUILDER_TERMINAL = /\.as(?:Element|Part|Component|Class)\b/;

function loaderCondition(kitDirs: readonly string[]): TurbopackRuleCondition {
  const kits = new Map<string, RegExp>();
  for (const dir of kitDirs) {
    const path = installedKitPath(dir);
    if (path !== null) kits.set(path.source, path);
  }
  return {
    any: [
      { not: { path: /(?:^|\/)node_modules\// } },
      ...[...kits.values()].map((path) => ({ path })),
      { content: BUILDER_TERMINAL },
    ],
  };
}

function rootRelativeRequest(rootDir: string, absPath: string): string {
  return `./${relative(rootDir, absPath).replace(/\\/g, '/')}`;
}

export function buildTurbopackConfig(args: {
  rootDir: string;
  loaderPath: string;
  options: AnimusNextOptions;
  externalSourceEntries: ReadonlyMap<string, string>;
  sessionId: string;
  sessionDir: string;
  development: boolean;
  kitDirs: readonly string[] | null;
}): TurbopackConfigFragment {
  const {
    rootDir,
    loaderPath,
    options,
    externalSourceEntries,
    sessionId,
    sessionDir,
    development,
    kitDirs,
  } = args;

  const loaderOptions: TurbopackLoaderOptions = {
    rootDir,
    sessionId,
    sessionDir,
    development,
  };
  if (options.cssImportTarget !== undefined) {
    loaderOptions.cssImportTarget = options.cssImportTarget;
  }

  const resolveAlias: TurbopackConfigFragment['resolveAlias'] = {
    [TURBOPACK_SYSTEM_PROPS_ID]: rootRelativeRequest(
      rootDir,
      join(sessionDir, SYSTEM_PROPS_ARTIFACT)
    ),
    [ANIMUS_CSS_MODULE_ID]: rootRelativeRequest(
      rootDir,
      join(sessionDir, STYLES_ARTIFACT)
    ),
    [FONT_PRELOADS_MODULE_ID]: rootRelativeRequest(
      rootDir,
      join(sessionDir, FONT_PRELOADS_ARTIFACT)
    ),
  };
  for (const [specifier, srcEntry] of externalSourceEntries) {
    resolveAlias[specifier] = rootRelativeRequest(rootDir, srcEntry);
  }

  const rule: TurbopackRule = {
    loaders: [{ loader: loaderPath, options: loaderOptions }],
  };
  if (kitDirs !== null) rule.condition = loaderCondition(kitDirs);

  return {
    rules: { [ANIMUS_TURBOPACK_RULE_GLOB]: rule },
    resolveAlias,
  };
}

export function turbopackSideEffectsLimits(
  rootDir: string,
  externalSourceEntries: ReadonlyMap<string, string>,
  externalSourceSideEffects: ReadonlyMap<string, boolean>
): ManifestDiagnostic[] {
  const kits = new Set(
    [...externalSourceEntries.values()]
      .filter((srcEntry) => kitSourceModuleSideEffects(srcEntry) === true)
      .map(findPackageRoot)
  );
  const modules = [...kits].map((pkgRoot) =>
    hostFinding(
      TURBOPACK_SIDE_EFFECTS,
      relative(rootDir, pkgRoot).replace(/\\/g, '/'),
      'sideEffects',
      `Turbopack cannot keep its source modules side-effectful: the package's "sideEffects" list names shipped code, and Turbopack reads that list against each source module, so it can drop a listed effect of a module the source imports. List the source modules in "sideEffects" too, or build with webpack.`
    )
  );
  const entries = [...externalSourceEntries].flatMap(
    ([specifier, srcEntry]) => {
      const declared = externalSourceSideEffects.get(specifier);
      if (declared === undefined) return [];
      const read = fileSideEffects(srcEntry) ?? true;
      if (read === declared) return [];
      const source = relative(rootDir, srcEntry).replace(/\\/g, '/');
      const consequence = declared
        ? 'Turbopack can drop its side effects'
        : 'Turbopack keeps it when it is unused';
      return [
        hostFinding(
          TURBOPACK_SIDE_EFFECTS,
          source,
          specifier,
          `Turbopack cannot carry the package's "sideEffects" to this source: they classify the shipped entry as ${declared ? 'side-effectful' : 'free of side effects'} but the source as ${read ? 'side-effectful' : 'free of side effects'}, so ${consequence}. Make the package's "sideEffects" classify the source as it classifies the shipped entry, or build with webpack.`
        ),
      ];
    }
  );
  return [...entries, ...modules];
}

export function resolveTurbopackLoaderPath(pluginDir: string): string {
  return resolveLoaderPath(
    pluginDir,
    ['turbopack-loader.cjs', 'turbopack-loader.mjs'],
    'turbopack-loader.ts'
  );
}
