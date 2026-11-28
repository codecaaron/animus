import { realpathSync } from 'node:fs';
import { join, relative } from 'node:path';

import { isDeclarationFile } from './discover-files';
import { hostExpansions } from './host-expansions';
import { seeFile, specifierCandidates } from './native-resolution';
import { packageReaches } from './registry-packages';

import type { HostLoadExpander, ListedLoad } from './host-expansions';
import type { ExtensionOrder } from './native-resolution';
import type { PreparedPackage } from './registry-packages';

export interface HostCandidate {
  candidate: string;
  actual: string | null;
  analysedAs: string | null;
  reading?: 'asset' | 'adapted' | 'unanalysed';
}

export interface HostReadings {
  isAsset?(file: string, query: string): boolean;
  adapted?: ReadonlyMap<string, readonly string[]>;
  expander?: HostLoadExpander;
  packageLoads?: (filesJson: string) => string;
  skipped?(relativePath: string): boolean;
  missing?(base: string): void;
}

export class SkippedSourcesWanted extends Error {
  constructor(
    readonly paths: readonly string[],
    readonly unlisted: readonly ListedLoad[] = [],
    readonly hostLists = true
  ) {
    super(
      unlisted.length > 0
        ? 'a computed load the host cannot list may load files git keeps out'
        : `imported files git keeps out of the analysis: ${paths.join(', ')}`
    );
  }
}

export type ProbeEvidenceGatherer = (
  bases: readonly string[],
  identity: string,
  loads?: readonly ListedLoad[],
  packages?: readonly PreparedPackage[]
) => string;

let generations = 0;

function readsAsAsset(
  readings: HostReadings
): (file: string, query: string) => boolean {
  return (file, query) =>
    isDeclarationFile(file) || (readings.isAsset?.(file, query) ?? false);
}

function realRoot(rootDir: string): string {
  try {
    return realpathSync.native(rootDir);
  } catch {
    return rootDir;
  }
}

export function hostCandidate(
  rootDir: string,
  base: string,
  analysed: ReadonlySet<string>,
  order: ExtensionOrder | undefined,
  readings: HostReadings = {},
  root: string = realRoot(rootDir)
): HostCandidate | null {
  const at = base.indexOf('?');
  const query = at === -1 ? '' : base.slice(at);
  const candidates = specifierCandidates(at === -1 ? base : base.slice(0, at), {
    policy: order,
  });
  for (const [index, file] of candidates.entries()) {
    const candidate = `${file}${query}`;
    const opaque = () => readsAsAsset(readings)(join(rootDir, file), query);
    if (analysed.has(file)) {
      return query !== '' && opaque()
        ? { candidate, actual: null, analysedAs: null, reading: 'asset' }
        : { candidate, actual: null, analysedAs: file };
    }
    const seen = seeFile(join(rootDir, file), rootDir);
    if (seen.kind === 'missing') continue;
    if (seen.kind === 'case-only') {
      return {
        candidate,
        actual: relative(root, seen.actual),
        analysedAs: null,
      };
    }
    const children = readings.adapted?.get(file);
    if (children !== undefined) {
      return {
        candidate,
        actual: null,
        analysedAs:
          candidates
            .slice(index + 1)
            .find((later) => children.includes(later)) ?? null,
        reading: 'adapted',
      };
    }
    return {
      candidate,
      actual: null,
      analysedAs: null,
      reading: opaque() ? 'asset' : 'unanalysed',
    };
  }
  return null;
}

export function gatherProbeEvidence(
  rootDir: string,
  analysed: ReadonlySet<string>,
  order: ExtensionOrder | undefined,
  readings: HostReadings = {}
): ProbeEvidenceGatherer {
  const root = realRoot(rootDir);
  return (bases, identity, loads = [], packages = []) => {
    const byBase: Record<string, HostCandidate> = {};
    for (const base of bases) {
      const host = hostCandidate(
        rootDir,
        base,
        analysed,
        order,
        readings,
        root
      );
      if (host !== null) byBase[base] = host;
      else readings.missing?.(base);
    }
    const expansions =
      readings.expander === undefined
        ? []
        : hostExpansions(
            loads,
            rootDir,
            analysed,
            readings.expander,
            readsAsAsset(readings),
            readings.adapted
          );
    if (readings.skipped !== undefined) {
      const listed = new Set(
        expansions.map(
          (expansion) => `${expansion.importer}:${expansion.start}`
        )
      );
      const unlisted = loads.filter(
        (load) => !listed.has(`${load.importer}:${load.start}`)
      );
      if (unlisted.length > 0) {
        throw new SkippedSourcesWanted(
          [],
          unlisted,
          readings.expander !== undefined
        );
      }
      const wanted = new Set<string>();
      for (const host of Object.values(byBase)) {
        if (host.reading !== 'unanalysed') continue;
        const at = host.candidate.indexOf('?');
        const file = at === -1 ? host.candidate : host.candidate.slice(0, at);
        if (readings.skipped(file)) wanted.add(file);
      }
      for (const expansion of expansions) {
        for (const file of expansion.files) {
          const path = file.path.split('?')[0];
          if (file.status === 'unanalysed' && readings.skipped(path)) {
            wanted.add(path);
          }
        }
      }
      if (wanted.size > 0) throw new SkippedSourcesWanted([...wanted].sort());
    }
    const reaches = packageReaches(
      root,
      packages,
      analysed,
      readings.packageLoads
    );
    generations += 1;
    return JSON.stringify({
      generation: generations,
      identity,
      bases: byBase,
      ...(expansions.length > 0 && { expansions }),
      ...(reaches.length > 0 && { packages: reaches }),
    });
  };
}

export function adaptedOriginals(
  ownership: Readonly<
    Record<string, { readonly analysisPaths: readonly string[] }>
  >
): ReadonlyMap<string, readonly string[]> {
  return new Map(
    Object.entries(ownership)
      .filter(
        ([original, { analysisPaths }]) =>
          !(analysisPaths.length === 1 && analysisPaths[0] === original)
      )
      .map(([original, { analysisPaths }]) => [original, analysisPaths])
  );
}
