import { realpathSync } from 'node:fs';
import { basename, dirname, join, normalize } from 'node:path';

export function toWatchKeys(input: string): string[] {
  return watchKeysThrough(input, new Map());
}

export class LazyWatchKeys {
  private keys: Set<string> | undefined;

  constructor(private readonly paths: readonly string[]) {}

  has(key: string): boolean {
    this.keys ??= watchKeySet(this.paths);
    return this.keys.has(key);
  }

  union(other: LazyWatchKeys): LazyWatchKeys {
    return new LazyWatchKeys([...this.paths, ...other.paths]);
  }
}

function watchKeySet(paths: readonly string[]): Set<string> {
  const resolved = new Map<string, string | null>();
  const keys = new Set<string>();
  for (const path of paths) {
    for (const key of watchKeysThrough(path, resolved)) keys.add(key);
  }
  return keys;
}

function watchKeysThrough(
  input: string,
  resolved: Map<string, string | null>
): string[] {
  const lexical = normalize(input);
  const canonical = realpathThroughNearestExistingAncestor(lexical, resolved);
  return canonical === lexical ? [lexical] : [lexical, canonical];
}

function realpathOnce(
  path: string,
  resolved: Map<string, string | null>
): string | null {
  let real = resolved.get(path);
  if (real === undefined) {
    try {
      real = realpathSync(path);
    } catch {
      real = null;
    }
    resolved.set(path, real);
  }
  return real;
}

function realpathThroughNearestExistingAncestor(
  path: string,
  resolved: Map<string, string | null>
): string {
  const own = realpathOnce(path, resolved);
  if (own !== null) return own;
  const suffix: string[] = [];
  let current = path;
  for (;;) {
    const parent = dirname(current);
    if (parent === current) return path;
    suffix.unshift(basename(current));
    current = parent;
    const real = realpathOnce(current, resolved);
    if (real !== null) return join(real, ...suffix);
  }
}
