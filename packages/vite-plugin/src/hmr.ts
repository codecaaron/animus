import {
  contentHash,
  isPathWithinRoot,
  outputSourceDiagnostic,
  outputSourceGuard,
} from '@animus-ui/extract/pipeline';
import { CoalescingWindow } from '@animus-ui/extract/session';
import { extname, relative, resolve } from 'path';

import { RESOLVED_COMPONENTS_ID, RESOLVED_SYSTEM_PROPS_ID } from './constants';
import { invalidateFileModules } from './module-invalidation';
import { reconcileSourceCorpus } from './rediscovery';
import { applyPublished, changesOf, mergePublished } from './session-outcomes';
import { applyDevBridgeImport, extendingFiles } from './transform';

import type { ObservedOutcome, PluginContext } from './context';
import type { HotUpdateResult } from './hot-update-events';
import type {
  DevEnvironment,
  EnvironmentModuleNode,
  HotUpdateOptions,
} from 'vite';

export async function handleHotUpdate(
  ctx: PluginContext,
  environment: DevEnvironment,
  { type, file, timestamp, modules, read }: HotUpdateOptions
): Promise<EnvironmentModuleNode[] | void> {
  if (ctx.isProd) return;
  const ownsEvent = ctx.hotUpdateEvents.claim(
    environment.name,
    file,
    timestamp
  );
  const absFile = resolve(file);
  ctx.trace(
    `hotUpdate ${type} ${relative(ctx.rootDir, absFile)} env=${environment.name} owns=${ownsEvent}`
  );

  if (ctx.isSystemDependency(absFile) || ctx.isConfigInput(absFile)) {
    if (ownsEvent) requestSystemReload(ctx, absFile, type);
    return [];
  }

  if (ctx.assetCopyDir !== null && ctx.isAssetSource(absFile)) {
    if (ownsEvent && type !== 'delete') ctx.refreshAssetCopies(absFile);
    return [];
  }

  if (type === 'delete') {
    if (ownsEvent) await pruneDeletedFile(ctx, absFile);
    return;
  }

  if (ownsEvent) {
    ctx.hotUpdateEvents.record(
      file,
      timestamp,
      await analyzeChangedFile(ctx, file, absFile, read)
    );
  }

  const result = ctx.hotUpdateEvents.resultOf(file, timestamp);
  if (result.kind === 'ignored') return;
  if (result.kind === 'evicted') {
    ctx.log(
      `HMR (${environment.name}): decision for ${relative(ctx.rootDir, absFile)} evicted — invalidating conservatively`
    );
    return invalidateStaleModules(ctx, environment, modules, {
      staleDefinitionFiles: [],
      systemPropsChanged: true,
      presentationOnly: false,
    });
  }
  if (result.kind === 'unchanged') {
    if (type === 'create') return;
    return [];
  }

  return invalidateStaleModules(ctx, environment, modules, result);
}

const systemReloads = new WeakMap<
  PluginContext,
  {
    window: CoalescingWindow;
    pending: Map<string, HotUpdateOptions['type']>;
  }
>();

function requestSystemReload(
  ctx: PluginContext,
  absFile: string,
  type: HotUpdateOptions['type']
): void {
  let state = systemReloads.get(ctx);
  if (state === undefined) {
    const pending = new Map<string, HotUpdateOptions['type']>();
    state = {
      pending,
      window: new CoalescingWindow(() => {
        if (pending.size === 0) return;
        const taken = [...pending];
        pending.clear();
        return reloadSystem(ctx, taken);
      }),
    };
    systemReloads.set(ctx, state);
  }
  ctx.log(`HMR system reload scheduled: ${relative(ctx.rootDir, absFile)}`);
  state.pending.set(absFile, type);
  state.window.note();
}

export async function flushSystemReload(ctx: PluginContext): Promise<void> {
  await systemReloads.get(ctx)?.window.flush();
}

export function cancelSystemReload(ctx: PluginContext): void {
  const state = systemReloads.get(ctx);
  state?.window.cancel();
  state?.pending.clear();
}

async function reloadSystem(
  ctx: PluginContext,
  events: ReadonlyArray<[string, HotUpdateOptions['type']]>
): Promise<void> {
  const reloadStart = performance.now();
  const modifiedFiles = new Set<string>();
  const removedFiles = new Set<string>();
  for (const [path, type] of events) {
    (type === 'delete' ? removedFiles : modifiedFiles).add(path);
  }
  let outcomes: ObservedOutcome[];
  try {
    outcomes = await ctx.submitChanges({ modifiedFiles, removedFiles });
  } catch (err) {
    ctx.warn(`[animus-extract] system reload failed: ${String(err)}`);
    if (ctx.options.strict) {
      const message = err instanceof Error ? err.message : String(err);
      const stack = err instanceof Error ? (err.stack ?? '') : '';
      ctx.devServer?.hot?.send({
        type: 'error',
        err: { message, stack, plugin: 'animus-extract' },
      });
    }
    ctx.invalidateSystemReloadModules(true);
    return;
  }
  const merged = mergePublished(outcomes);
  applyPublished(ctx, merged);
  if (merged.full && ctx.devServer) {
    const changed = events.map(([path]) => relative(ctx.rootDir, path));
    ctx.info(`page reload ${changed.join(', ')} (system reload)`);
  }
  if (!merged.published) ctx.invalidateSystemReloadModules(false);
  else {
    ctx.log(
      `HMR system reload complete: ${Math.round(performance.now() - reloadStart)}ms`
    );
  }
}

async function analyzeChangedFile(
  ctx: PluginContext,
  file: string,
  absFile: string,
  read: HotUpdateOptions['read'] | undefined
): Promise<HotUpdateResult> {
  const ext = extname(file);
  if (!ctx.extensionsSet.has(ext)) return { kind: 'ignored' };

  const excludeMatcher = ctx.excludeMatcher;
  const isExternalPkg = ctx.externalPackageDirs.some((dir) =>
    isPathWithinRoot(dir, file)
  );
  if (
    !isExternalPkg &&
    excludeMatcher.matches(file, relative(ctx.rootDir, file))
  ) {
    return { kind: 'ignored' };
  }

  const relPath = relative(ctx.rootDir, absFile);
  const outputDir = outputSourceGuard(ctx.rootDir, ctx.outputExcludes)(absFile);
  if (outputDir !== null) {
    ctx.surfaceDiagnostics([outputSourceDiagnostic(relPath, outputDir)]);
    return { kind: 'ignored' };
  }

  let settled: string | undefined;
  try {
    settled = read ? await read() : undefined;
  } catch {
    return { kind: 'ignored' };
  }

  const hmrStart = performance.now();
  const changes = changesOf('update', absFile);
  const outcomes = await ctx.submitChanges(
    settled === undefined
      ? changes
      : { ...changes, sources: new Map([[absFile, settled]]) }
  );
  const last = outcomes.at(-1)?.outcome;
  if (last === undefined) {
    ctx.trace(`HMR skip: ${relPath} (unchanged)`);
    return { kind: 'unchanged' };
  }
  if (last.kind === 'held') {
    return last.abortedOriginals.has(relPath)
      ? { kind: 'ignored' }
      : { kind: 'unchanged' };
  }
  const merged = mergePublished([
    ...outcomes,
    ...(await reconcileSourceCorpus(ctx)),
  ]);
  applyPublished(ctx, merged);

  const published = ctx.session!.corpus.published;
  const nativeEntry = published.analysisEntries.get(relPath);
  const presentationOnly =
    nativeEntry && !merged.endedHold
      ? isPresentationOnlyEdit(ctx, relPath, nativeEntry.source)
      : false;

  const redelivered = presentationOnly ? [] : [relPath, ...merged.redeliver];
  const staleDefinitionFiles = [
    ...new Set([
      ...merged.planChanged,
      ...merged.redeliver,
      ...extendingFiles(
        ctx,
        redelivered.flatMap(
          (path) => published.ownership[path]?.analysisPaths ?? [path]
        )
      ),
    ]),
  ].filter((defFile) => resolve(ctx.rootDir, defFile) !== absFile);

  ctx.log(
    `HMR update: ${relPath} — total ${Math.round(performance.now() - hmrStart)}ms${presentationOnly ? ' (presentation-only)' : ''}`
  );

  return {
    kind: 'analyzed',
    staleDefinitionFiles,
    systemPropsChanged: merged.systemPropsChanged,
    presentationOnly,
  };
}

function isPresentationOnlyEdit(
  ctx: PluginContext,
  scannerRelPath: string,
  source: string
): boolean {
  const servedHash = ctx.transformOutputHashes.get(scannerRelPath);
  if (!servedHash || !ctx.storedManifestJson) return false;
  if (!ctx.storedManifest?.files[scannerRelPath]?.length) return false;
  try {
    const { transformFile } = ctx.engineApi();
    const fresh = transformFile(source, scannerRelPath, ctx.storedManifestJson);
    if (!fresh.hasComponents) return false;
    return contentHash(applyDevBridgeImport(fresh.code)) === servedHash;
  } catch {
    return false;
  }
}

async function pruneDeletedFile(
  ctx: PluginContext,
  absFile: string
): Promise<void> {
  const merged = mergePublished(
    await ctx.submitChanges(changesOf('delete', absFile))
  );
  if (!merged.published) return;
  applyPublished(ctx, merged);
  ctx.trace(`Deleted file pruned: ${relative(ctx.rootDir, absFile)}`);

  if (!merged.full) invalidateFileModules(ctx, [...merged.planChanged]);

  ctx.invalidateExtractedModules();
}

type InvalidationPlan = Omit<
  Extract<HotUpdateResult, { kind: 'analyzed' }>,
  'kind'
>;

function invalidateStaleModules(
  ctx: PluginContext,
  environment: DevEnvironment,
  modules: EnvironmentModuleNode[],
  analyzed: InvalidationPlan
): EnvironmentModuleNode[] | void {
  const graph = environment.moduleGraph;
  const modulesToUpdate = analyzed.presentationOnly ? [] : [...modules];

  const moduleIds: string[] = [];
  const served = ctx.servedComponentCss.get(environment.name);
  if (served === undefined || served !== ctx.resolvedComponentCss) {
    moduleIds.push(RESOLVED_COMPONENTS_ID);
  }
  if (analyzed.systemPropsChanged) moduleIds.push(RESOLVED_SYSTEM_PROPS_ID);
  for (const moduleId of moduleIds) {
    const mod = graph.getModuleById(moduleId);
    if (mod) {
      graph.invalidateModule(mod);
      modulesToUpdate.push(mod);
    }
  }

  for (const defFile of analyzed.staleDefinitionFiles) {
    const absDefPath = resolve(ctx.rootDir, defFile);
    const defModule =
      graph.getModuleById(absDefPath) ??
      graph.getModulesByFile(absDefPath)?.values().next().value;
    if (defModule) {
      ctx.trace(`HMR invalidate: ${defFile} (re-delivered)`);
      graph.invalidateModule(defModule);
      modulesToUpdate.push(defModule);
    }
  }

  if (analyzed.presentationOnly) {
    const delivered = modulesToUpdate.some(
      (mod) => mod.id === RESOLVED_COMPONENTS_ID
    )
      ? 'CSS delivered'
      : 'CSS unchanged';
    ctx.log(
      `HMR (${environment.name}): presentation-only — ${modules.length} module update(s) suppressed, ${delivered}`
    );
    for (const mod of modules) {
      if (mod.url)
        void environment.transformRequest?.(mod.url)?.catch(() => {});
    }
    return modulesToUpdate;
  }

  const added = modulesToUpdate.slice(modules.length);
  if (added.length > 0) {
    const named = added.map((mod) => {
      if (mod.id === RESOLVED_COMPONENTS_ID) return 'components.js';
      if (mod.id === RESOLVED_SYSTEM_PROPS_ID) {
        return 'system-props to its importers';
      }
      return `${relative(ctx.rootDir, mod.file ?? mod.id ?? '')} (re-delivered)`;
    });
    ctx.log(
      `HMR (${environment.name}): ${added.length} module${added.length === 1 ? '' : 's'} updated — ${named.join(', ')}`
    );
    return modulesToUpdate;
  }
}
