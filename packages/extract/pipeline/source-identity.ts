import { realpathSync } from 'node:fs';
import path from 'node:path';

type PlatformPath = typeof path.win32;

export function isPathWithinRoot(
  root: string,
  target: string,
  pathApi: PlatformPath = path
): boolean {
  const rel = pathApi.relative(root, target);
  return (
    rel === '' ||
    (!pathApi.isAbsolute(rel) &&
      rel !== '..' &&
      !rel.startsWith('..' + pathApi.sep))
  );
}

export function withinAnyRoot(
  roots: readonly string[],
  pathApi: PlatformPath = path
): (target: string) => boolean {
  const fold =
    pathApi.sep === '\\'
      ? (p: string): string => p.toLowerCase()
      : (p: string): string => p;
  const resolved = roots.map((root) => fold(pathApi.resolve(root)));
  const prefixes = resolved.map((root) =>
    root.endsWith(pathApi.sep) ? root : root + pathApi.sep
  );
  return (target) => {
    if (resolved.length === 0) return false;
    const at = fold(pathApi.resolve(target));
    return resolved.some(
      (root, index) => at === root || at.startsWith(prefixes[index])
    );
  };
}

export function sharesVolumeRoot(
  a: string,
  b: string,
  pathApi: PlatformPath = path
): boolean {
  const volumeOf = (p: string): string =>
    pathApi.parse(pathApi.resolve(p)).root.toLowerCase();
  return volumeOf(a) === volumeOf(b);
}

export interface ResolvedSourceId {
  sourceKey: string;
  owningRoot: string | null;
  pathInRoot: string;
}

export interface SourceIdentity {
  readonly rootDir: string;
  readonly canonicalRootDir: string;
  registerExternalRoot(root: string): string;
  externalRoots(): string[];
  resolveSourceId(inputPath: string): ResolvedSourceId | null;
  resolveDeletedSourceId(inputPath: string): ResolvedSourceId | null;
  containingExternalRoot(inputPath: string): string | null;
}

interface RootRecord {
  asRegistered: string;
  canonical: string;
}

function canonicalize(p: string): string | null {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
}

export function createSourceIdentity(rootDir: string): SourceIdentity {
  const normalizedRootDir = path.normalize(rootDir);
  const canonicalRootDir = canonicalize(normalizedRootDir) ?? normalizedRootDir;
  const roots: RootRecord[] = [];
  const aliases = new Map<string, ResolvedSourceId>();

  const owningRecord = (canonicalPath: string): RootRecord | null => {
    let owner: RootRecord | null = null;
    for (const record of roots) {
      if (!isPathWithinRoot(record.canonical, canonicalPath)) continue;
      if (!owner || record.canonical.length > owner.canonical.length) {
        owner = record;
      }
    }
    return owner;
  };

  return {
    rootDir: normalizedRootDir,
    canonicalRootDir,

    registerExternalRoot(root: string): string {
      const asRegistered = path.normalize(root);
      const canonical = canonicalize(asRegistered) ?? asRegistered;
      const existing = roots.find((record) => record.canonical === canonical);
      if (existing) return existing.canonical;
      roots.push({ asRegistered, canonical });
      return canonical;
    },

    externalRoots(): string[] {
      return roots.map((record) => record.canonical);
    },

    resolveSourceId(inputPath: string): ResolvedSourceId | null {
      const lexical = path.normalize(inputPath);
      const canonical = canonicalize(lexical);
      if (canonical === null) return null;

      const owner = owningRecord(canonical);
      const ownedBy = (record: RootRecord): ResolvedSourceId => {
        const pathInRoot = path.relative(record.canonical, canonical);
        return {
          sourceKey: path.relative(
            normalizedRootDir,
            path.join(record.asRegistered, pathInRoot)
          ),
          owningRoot: record.canonical,
          pathInRoot,
        };
      };
      const ownerIsMoreSpecific =
        owner !== null && owner.canonical.length > canonicalRootDir.length;
      let resolved: ResolvedSourceId;
      if (
        !ownerIsMoreSpecific &&
        isPathWithinRoot(canonicalRootDir, canonical)
      ) {
        const key = path.relative(canonicalRootDir, canonical);
        resolved = { sourceKey: key, owningRoot: null, pathInRoot: key };
      } else if (owner) {
        resolved = ownedBy(owner);
      } else {
        return null;
      }
      aliases.set(lexical, resolved);
      aliases.set(canonical, resolved);
      return resolved;
    },

    resolveDeletedSourceId(inputPath: string): ResolvedSourceId | null {
      return aliases.get(path.normalize(inputPath)) ?? null;
    },

    containingExternalRoot(inputPath: string): string | null {
      if (roots.length === 0) return null;
      const lexical = path.normalize(inputPath);
      let owner: RootRecord | null = null;
      for (const record of roots) {
        const contained =
          isPathWithinRoot(record.canonical, lexical) ||
          isPathWithinRoot(record.asRegistered, lexical);
        if (!contained) continue;
        if (!owner || record.canonical.length > owner.canonical.length) {
          owner = record;
        }
      }
      if (owner) return owner.canonical;
      const canonical = canonicalize(lexical);
      if (canonical === null) return null;
      for (const record of roots) {
        if (!isPathWithinRoot(record.canonical, canonical)) continue;
        if (!owner || record.canonical.length > owner.canonical.length) {
          owner = record;
        }
      }
      return owner?.canonical ?? null;
    },
  };
}
