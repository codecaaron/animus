import { contentHash } from './content-hash';

import type { ProjectManifest } from './manifest-schema';

export type FilePlanSnapshot = Map<string, string>;

const snapshotByManifest = new WeakMap<object, FilePlanSnapshot>();

export function snapshotFilePlans(
  manifest: Pick<ProjectManifest, 'components'> | null
): FilePlanSnapshot {
  if (manifest === null) return new Map();
  const cached = snapshotByManifest.get(manifest);
  if (cached) return cached;
  const entriesByFile = new Map<string, Array<[string, string]>>();
  for (const [id, desc] of Object.entries(manifest.components)) {
    const list = entriesByFile.get(desc.file) ?? [];
    list.push([id, desc.replacement]);
    entriesByFile.set(desc.file, list);
  }
  const snapshot: FilePlanSnapshot = new Map();
  for (const [file, entries] of entriesByFile) {
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    snapshot.set(file, JSON.stringify(entries));
  }
  snapshotByManifest.set(manifest, snapshot);
  return snapshot;
}

export function diffFilePlans(
  prev: FilePlanSnapshot,
  next: FilePlanSnapshot,
  opts?: { exclude?: string }
): string[] {
  const changed = new Set<string>();
  for (const [file, plan] of next) {
    if (prev.get(file) !== plan) changed.add(file);
  }
  for (const file of prev.keys()) {
    if (!next.has(file)) changed.add(file);
  }
  if (opts?.exclude) changed.delete(opts.exclude);
  return [...changed].sort();
}

const REPLACEMENT_PLANS_DOMAIN = 'animus-replacement-plans-v1\0';

const SERVED_DEPENDENCY_DOMAIN = '\0animus-served-dependency-v1\0';

export function hashReplacementPlans(
  snapshot: FilePlanSnapshot,
  servedDependencyWitness?: string
): string {
  const entries = [...snapshot.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  let serialized = REPLACEMENT_PLANS_DOMAIN;
  for (const [file, plan] of entries) {
    serialized += file + '\0' + plan + '\0';
  }
  if (servedDependencyWitness !== undefined) {
    serialized += SERVED_DEPENDENCY_DOMAIN + servedDependencyWitness;
  }
  return contentHash(serialized);
}
