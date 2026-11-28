import { readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, posix, relative, resolve, sep } from 'node:path';

import type {
  ExpandedPath,
  HostLoadExpander,
  ListedLoad,
  StaticValue,
} from './host-expansions';

type Segment = { kind: 'globstar' } | { kind: 'match'; test: RegExp };

interface ResolvedGlob {
  negated: boolean;
  base: string;
  segments: Segment[];
}

const UNREAD_SYNTAX = /[?[\]()!+@\\]/;

function segmentOf(text: string): Segment | undefined {
  if (text === '**') return { kind: 'globstar' };
  if (UNREAD_SYNTAX.test(text) || text.includes('**')) return undefined;
  let source = '';
  for (const part of text.split(/(\{[^{}]*\}|\*)/)) {
    if (part === '*') source += '[^/]*';
    else if (part.startsWith('{') && part.endsWith('}')) {
      const options = part.slice(1, -1).split(',');
      if (options.some((option) => /[{}*]/.test(option))) return undefined;
      source += `(?:${options.map(escape).join('|')})`;
    } else if (/[{}]/.test(part)) return undefined;
    else source += escape(part);
  }
  return { kind: 'match', test: new RegExp(`^${source}$`) };
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function resolveGlob(
  pattern: string,
  importerDir: string,
  viteRoot: string | undefined
): ResolvedGlob | undefined {
  const negated = pattern.startsWith('!');
  const body = negated ? pattern.slice(1) : pattern;
  const start = body.startsWith('/')
    ? viteRoot
    : body.startsWith('./') || body.startsWith('../')
      ? importerDir
      : undefined;
  if (start === undefined) return undefined;
  const parts = body.split('/').filter((part) => part !== '' && part !== '.');
  let base = start;
  let index = 0;
  if (parts.some((part) => part !== '..' && UNREAD_SYNTAX.test(part))) {
    return undefined;
  }
  while (index < parts.length - 1 && !/[*{}]/.test(parts[index]!)) {
    base = parts[index] === '..' ? dirname(base) : resolve(base, parts[index]!);
    index += 1;
  }
  const segments: Segment[] = [];
  for (const part of parts.slice(index)) {
    if (part === '..') return undefined;
    const segment = segmentOf(part);
    if (segment === undefined) return undefined;
    segments.push(segment);
  }
  return { negated, base, segments };
}

function matches(
  segments: readonly Segment[],
  names: readonly string[]
): boolean {
  const [segment, ...rest] = segments;
  if (segment === undefined) return names.length === 0;
  if (segment.kind === 'globstar') {
    if (matches(rest, names)) return true;
    const [, ...more] = names;
    return names.length > 0 && matches(segments, more);
  }
  const [name, ...more] = names;
  if (name === undefined) return false;
  return segment.test.test(name) && matches(rest, more);
}

function walk(
  dir: string,
  pruned: (name: string) => boolean,
  visited: ReadonlySet<string> = new Set()
): string[] {
  const real = realpathSync(dir);
  if (visited.has(real)) return [];
  const inside = new Set(visited).add(real);
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    if (pruned(name)) continue;
    const path = `${dir}${sep}${name}`;
    const stat = statSync(path);
    if (stat.isDirectory()) files.push(...walk(path, pruned, inside));
    else if (stat.isFile()) files.push(path);
  }
  return files;
}

function commonDirectory(dirs: readonly string[]): string {
  const [first, ...rest] = dirs.map((dir) => dir.split(sep));
  let length = first!.length;
  for (const parts of rest) {
    let shared = 0;
    while (
      shared < Math.min(length, parts.length) &&
      parts[shared] === first![shared]
    ) {
      shared += 1;
    }
    length = shared;
  }
  return first!.slice(0, length).join(sep) || sep;
}

function expandGlobs(
  globs: readonly ResolvedGlob[],
  importer: string,
  exhaustive: boolean
): string[] | undefined {
  const affirmed = globs.filter((glob) => !glob.negated);
  const negated = globs.filter((glob) => glob.negated);
  const start = commonDirectory(affirmed.map((glob) => glob.base));
  if (dirname(start) === start) return undefined;
  const inside = (glob: ResolvedGlob, file: string) => {
    const rel = relative(glob.base, file);
    if (isAbsolute(rel) || rel.split(sep)[0] === '..') return false;
    return matches(glob.segments, rel.split(sep));
  };
  const pruned = (name: string) =>
    !exhaustive && (name.startsWith('.') || name === 'node_modules');
  return walk(start, pruned).filter(
    (path) =>
      path !== importer &&
      affirmed.some((glob) => inside(glob, path)) &&
      !negated.some((glob) => inside(glob, path))
  );
}

function globQuery(query: StaticValue | undefined): string | undefined {
  if (query === undefined) return '';
  if (String(query) === query) {
    return query.startsWith('?') ? query : `?${query}`;
  }
  if (!(query instanceof Object) || Array.isArray(query)) return undefined;
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    const written =
      value === null ||
      value === true ||
      value === false ||
      String(value) === value;
    if (!written) return undefined;
    pairs.push(`${key}=${String(value)}`);
  }
  return pairs.length === 0 ? '' : `?${pairs.join('&')}`;
}

const GLOB_FLAGS = new Map<StaticValue | undefined, boolean>([
  [undefined, false],
  [true, true],
  [false, false],
]);

function globOptions(
  options: { [key: string]: StaticValue } | null
): { query: string; exhaustive: boolean } | undefined {
  if (options === null) return { query: '', exhaustive: false };
  for (const key of Object.keys(options)) {
    if (!['eager', 'import', 'exhaustive', 'query'].includes(key)) {
      return undefined;
    }
  }
  const query = globQuery(options.query);
  const exhaustive = GLOB_FLAGS.get(options.exhaustive);
  if (query === undefined || exhaustive === undefined) return undefined;
  return { query, exhaustive };
}

function importVarsGlob(quasis: readonly string[]): string | undefined {
  if (quasis.length < 2) return undefined;
  const head = quasis[0]!;
  if (!head.startsWith('./') && !head.startsWith('../')) return undefined;
  if (quasis.slice(1, -1).some((quasi) => quasi === '')) return undefined;
  if (quasis.some((quasi) => /[*?{}[\]]/.test(quasi))) return undefined;
  const last = quasis[quasis.length - 1]!;
  if (!/\.[a-z0-9]+$/i.test(last) || last.includes('?')) return undefined;
  return quasis.join('*');
}

function importQuery(specifier: string, query: string, restore: boolean) {
  if (!restore || query === '' || query === '?raw') return query;
  const name = specifier.slice(specifier.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return `${query}&lang.${dot > 0 ? name.slice(dot + 1) : ''}`;
}

interface ViteAlias {
  find: string | RegExp;
}

function aliasMatcher(
  aliases: readonly ViteAlias[]
): (specifier: string) => boolean {
  const finds = aliases.map(({ find }) =>
    find instanceof RegExp
      ? new RegExp(find.source, find.flags.replace(/[gy]/g, ''))
      : find
  );
  return (specifier) =>
    finds.some((find) =>
      find instanceof RegExp
        ? find.test(specifier)
        : specifier === find || specifier.startsWith(`${find}/`)
    );
}

export function viteLoadExpander(
  viteRoot: string | undefined,
  importVars: boolean,
  preserveSymlinks = false,
  aliases: readonly ViteAlias[] = [],
  restoreQueryExtension = false
): HostLoadExpander {
  const rewrites = aliasMatcher(aliases);
  return {
    expand(
      load: ListedLoad,
      rootDir: string,
      realpaths = new Map<string, string>()
    ): ExpandedPath[] | undefined {
      const real = (path: string): string => {
        let found = realpaths.get(path);
        if (found === undefined) {
          found = realpathSync(path);
          realpaths.set(path, found);
        }
        return found;
      };
      const importer = resolve(rootDir, load.importer);
      const importerDir = dirname(importer);
      let patterns: string[];
      let query = '';
      let exhaustive = false;
      if (load.kind === 'glob' && load.args && 'patterns' in load.args) {
        const read = globOptions(load.args.options);
        if (read === undefined) return undefined;
        ({ query, exhaustive } = read);
        patterns = load.args.patterns;
      } else if (load.kind === 'import' && load.args && 'quasis' in load.args) {
        if (
          !importVars ||
          importer.split(sep).includes('node_modules') ||
          !load.args.template ||
          load.args.options !== null ||
          load.args.comments.some((comment) => comment.includes('@vite-ignore'))
        ) {
          return undefined;
        }
        const glob = importVarsGlob(load.args.quasis);
        if (glob === undefined) return undefined;
        patterns = [glob];
      } else {
        return undefined;
      }
      const globs: ResolvedGlob[] = [];
      for (const pattern of patterns) {
        const glob = resolveGlob(pattern, importerDir, viteRoot);
        if (glob === undefined) return undefined;
        globs.push(glob);
      }
      if (!globs.some((glob) => !glob.negated)) return undefined;
      const specifierOf = (path: string) => {
        const specifier = relative(importerDir, path)
          .split(sep)
          .join(posix.sep);
        return `${specifier.startsWith('../') ? '' : './'}${specifier}`;
      };
      const queryOf = (path: string) =>
        importQuery(specifierOf(path), query, restoreQueryExtension);
      const aliased = (path: string) =>
        rewrites(`${specifierOf(path)}${queryOf(path)}`);
      const listed = new Map<string, ExpandedPath>();
      try {
        const walked = expandGlobs(globs, importer, exhaustive);
        if (walked === undefined || walked.some(aliased)) return undefined;
        const base = preserveSymlinks ? rootDir : real(rootDir);
        for (const path of walked) {
          const file = preserveSymlinks ? path : real(path);
          const expanded = {
            path: relative(base, file).split(sep).join(posix.sep),
            query: queryOf(path),
          };
          listed.set(`${expanded.path}${expanded.query}`, expanded);
        }
      } catch {
        return undefined;
      }
      return [...listed.keys()].sort().map((id) => listed.get(id)!);
    },
  };
}

interface ViteEnvironmentReading {
  isBundled?: boolean;
  resolve?: { preserveSymlinks?: boolean };
  build?: {
    dynamicImportVarsOptions?: { include?: unknown; exclude?: unknown };
  };
}

function defaultImportVars(
  options: { include?: unknown; exclude?: unknown } | undefined
): boolean {
  const exclude = options?.exclude;
  return (
    options?.include === undefined &&
    Array.isArray(exclude) &&
    exclude.length === 1 &&
    exclude[0] instanceof RegExp &&
    exclude[0].source === 'node_modules' &&
    exclude[0].flags === ''
  );
}

export function viteHostExpander(config: {
  root: string;
  resolve?: { alias?: readonly ViteAlias[]; preserveSymlinks?: boolean };
  experimental?: { importGlobRestoreExtension?: boolean };
  environments?: Record<string, ViteEnvironmentReading>;
}): HostLoadExpander | undefined {
  const environments = Object.values(config.environments ?? {});
  const preserved = new Set(
    environments.map(
      (environment) =>
        environment.resolve?.preserveSymlinks ??
        config.resolve?.preserveSymlinks ??
        false
    )
  );
  if (
    environments.length === 0 ||
    !environments.every((environment) => environment.isBundled === true) ||
    preserved.size !== 1
  ) {
    return undefined;
  }
  return viteLoadExpander(
    config.root,
    environments.every((environment) =>
      defaultImportVars(environment.build?.dynamicImportVarsOptions)
    ),
    preserved.has(true),
    config.resolve?.alias,
    config.experimental?.importGlobRestoreExtension === true
  );
}
