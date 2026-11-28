import {
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
} from 'fs';
import { dirname, join } from 'path';

import { contentHash } from './content-hash';
import { declareToolCache } from './task-runner';
import { writeAtomically } from './write-atomically';

export const SYSTEM_LOAD_CACHE_ENTRIES_PER_KEY = 4;

const SYSTEM_LOAD_CACHE_ENTRIES = 32;

const ENTRY_FORMAT = 3;

export const SYSTEM_LOAD_SETTLE_MS = 2000;

interface LoaderResult {
  dependencies?: string[];
  missing?: string[];
  links?: Record<string, string>;
  volatile?: string[];
}

interface Entry {
  paths: Record<string, string>;
  result: LoaderResult;
}

function observe(path: string): string {
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats) return 'none';
  if (stats.isDirectory()) return 'directory';
  try {
    return `file:${contentHash(readFileSync(path))}`;
  } catch {
    return 'none';
  }
}

function observeLink(path: string): string {
  try {
    return `link:${realpathSync.native(path)}`;
  } catch {
    return 'none';
  }
}

type KeyPart =
  | string
  | number
  | undefined
  | readonly string[]
  | Readonly<Record<string, string>>;

function canonicalJson(parts: readonly KeyPart[]): string {
  return JSON.stringify(
    parts.map((part) =>
      part instanceof Object && !Array.isArray(part)
        ? Object.entries(part).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        : part
    )
  );
}

function cacheDirectory(rootDir: string): string | null {
  for (let dir = rootDir; ; dir = dirname(dir)) {
    const modules = join(dir, 'node_modules');
    if (statSync(modules, { throwIfNoEntry: false })) {
      return join(
        modules,
        '.cache',
        'animus',
        'system-load',
        contentHash(rootDir).slice(0, 16)
      );
    }
    if (dirname(dir) === dir) return null;
  }
}

function entriesOf(
  directory: string,
  names: readonly string[],
  key?: string
): { path: string; key: string; used: number }[] {
  const entries: { path: string; key: string; used: number }[] = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    if (key !== undefined && !name.startsWith(`${key}.`)) continue;
    const path = join(directory, name);
    const stats = statSync(path, { throwIfNoEntry: false });
    if (stats)
      entries.push({ path, key: name.split('.')[0], used: stats.mtimeMs });
  }
  return entries.sort((a, b) => b.used - a.used);
}

function lookup(directory: string, key: string): LoaderResult | null {
  const observed = new Map<string, string>();
  const holds = ([path, recorded]: [string, string]) => {
    const link = recorded.startsWith('link:');
    const id = `${link ? 'link' : 'path'}:${path}`;
    let now = observed.get(id);
    if (now === undefined) {
      now = link ? observeLink(path) : observe(path);
      observed.set(id, now);
    }
    return now === recorded;
  };
  for (const { path } of entriesOf(directory, readdirSync(directory), key)) {
    let entry: Entry;
    try {
      entry = JSON.parse(readFileSync(path, 'utf8')) as Entry;
    } catch {
      continue;
    }
    if (!Object.entries(entry.paths).every(holds)) continue;
    try {
      const now = new Date();
      utimesSync(path, now, now);
    } catch {}
    return entry.result;
  }
  return null;
}

function store(
  directory: string,
  key: string,
  result: LoaderResult,
  startedMs: number
): string | null {
  if (result.volatile && result.volatile.length > 0) {
    return `it read ${result.volatile.join(', ')}`;
  }
  const paths: Record<string, string> = {};
  for (const path of result.dependencies ?? []) {
    const stats = statSync(path, { throwIfNoEntry: false });
    if (stats?.isFile() && stats.mtimeMs > startedMs - SYSTEM_LOAD_SETTLE_MS) {
      return `${path} is settling (changed in the last ${SYSTEM_LOAD_SETTLE_MS / 1000} s)`;
    }
    paths[path] = observe(path);
  }
  for (const path of result.missing ?? []) {
    paths[path] = observe(path);
    if (paths[path].startsWith('file:')) {
      return `${path} appeared while it loaded`;
    }
  }
  for (const [path, real] of Object.entries(result.links ?? {})) {
    paths[path] = observeLink(path);
    if (paths[path] !== `link:${real}`) {
      return `the link ${path} moved while it loaded`;
    }
  }
  const entry: Entry = { paths, result };
  const name = `${key}.${contentHash(JSON.stringify(paths))}.json`;
  try {
    writeAtomically(join(directory, name), JSON.stringify(entry));
  } catch (error) {
    return `the write failed (${String(error)})`;
  }
  return null;
}

function evict(directory: string): void {
  const remove = (path: string) => rmSync(path, { force: true });
  const names = readdirSync(directory);
  const hourAgo = Date.now() - 60 * 60 * 1000;
  for (const name of names) {
    if (!name.endsWith('.tmp')) continue;
    const path = join(directory, name);
    const stats = statSync(path, { throwIfNoEntry: false });
    if (stats && stats.mtimeMs < hourAgo) remove(path);
  }
  const perKey = new Map<string, number>();
  let kept = 0;
  for (const { path, key } of entriesOf(directory, names)) {
    const states = (perKey.get(key) ?? 0) + 1;
    perKey.set(key, states);
    if (
      states > SYSTEM_LOAD_CACHE_ENTRIES_PER_KEY ||
      kept >= SYSTEM_LOAD_CACHE_ENTRIES
    ) {
      remove(path);
    } else {
      kept++;
    }
  }
}

export interface SystemLoadCacheOptions {
  directory?: string;
  report?: (outcome: string) => void;
}

export function cachedSystemLoad<Result extends LoaderResult>(
  buildId: string | undefined,
  rootDir: string,
  args: readonly KeyPart[],
  load: () => Result,
  options: SystemLoadCacheOptions = {}
): Result {
  const report = options.report ?? (() => {});
  if (!buildId) {
    report('off: the engine names no build');
    return load();
  }
  const zone = `${new Date(0)}|${new Date(15552000000)}`;
  const key = contentHash(
    canonicalJson([ENTRY_FORMAT, buildId, zone, ...args])
  );
  let directory: string | null = null;
  try {
    directory = options.directory
      ? join(options.directory, 'system-load')
      : cacheDirectory(rootDir);
    if (directory) declareToolCache(directory);
    const kept = directory && lookup(directory, key);
    if (kept) {
      report(`hit in ${directory}`);
      return kept as Result;
    }
  } catch {}
  const startedMs = Date.now();
  const result = load();
  if (!directory) {
    report('off: no cache folder');
    return result;
  }
  let notKept: string | null;
  try {
    notKept = store(directory, key, result, startedMs);
  } catch (error) {
    notKept = `the store failed (${String(error)})`;
  }
  if (notKept !== null) {
    report(`miss, not kept: ${notKept}`);
    return result;
  }
  let evicted = '';
  try {
    evict(directory);
  } catch (error) {
    evicted = `; the eviction failed (${String(error)})`;
  }
  report(`miss, kept in ${directory}${evicted}`);
  return result;
}
