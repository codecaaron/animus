import { invalidateFileModules } from './module-invalidation';

import type { ObservedOutcome, PluginContext } from './context';
import type { WatchChanges } from '@animus-ui/extract/session';
import type { HotUpdateOptions } from 'vite';

export interface MergedPublications {
  published: boolean;
  full: boolean;
  endedHold: boolean;
  systemPropsChanged: boolean;
  planChanged: Set<string>;
  redeliver: Set<string>;
}

export function changesOf(
  type: HotUpdateOptions['type'],
  absFile: string
): WatchChanges {
  const files = new Set([absFile]);
  return type === 'delete' ? { removedFiles: files } : { modifiedFiles: files };
}

export function mergePublished(
  outcomes: readonly ObservedOutcome[]
): MergedPublications {
  const merged = {
    published: false,
    full: false,
    endedHold: false,
    systemPropsChanged: false,
    planChanged: new Set<string>(),
    redeliver: new Set<string>(),
  };
  for (const { outcome, systemPropsChanged } of outcomes) {
    if (outcome.kind !== 'published') continue;
    merged.published = true;
    merged.full ||= outcome.pass === 'full';
    merged.endedHold ||= outcome.endedHold;
    merged.systemPropsChanged ||= systemPropsChanged;
    for (const path of outcome.planChanged) merged.planChanged.add(path);
    for (const path of outcome.redeliver) merged.redeliver.add(path);
  }
  return merged;
}

export function applyPublished(
  ctx: PluginContext,
  merged: MergedPublications
): void {
  if (merged.redeliver.size > 0) {
    invalidateFileModules(ctx, [...merged.redeliver]);
  }
  if (merged.full) {
    invalidateFileModules(ctx, [...merged.planChanged]);
    ctx.invalidateSystemReloadModules(true);
  }
}
