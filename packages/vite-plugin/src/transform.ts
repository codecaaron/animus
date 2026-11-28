import {
  contentHash,
  droppedExtensionMessage,
  editCode,
  isEngineTransformExtension,
  isPathWithinRoot,
} from '@animus-ui/extract/pipeline';
import { extname, relative } from 'path';

import { VIRTUAL_BRIDGE_ID, VIRTUAL_PREFIX } from './constants';
import { invalidateFileModules } from './module-invalidation';
import { manifestServedFiles, reconcileSourceCorpus } from './rediscovery';
import { applyPublished, changesOf, mergePublished } from './session-outcomes';

import type { ObservedOutcome, PluginContext } from './context';
import type { CodeEdit, MappedCode } from '@animus-ui/extract/pipeline';

function devBridgeImport(code: string): CodeEdit {
  const prologue = /^(?:(['"])use [a-z -]+\1;?\r?\n)*/.exec(code)?.[0] ?? '';
  return [prologue.length, prologue.length, `import '${VIRTUAL_BRIDGE_ID}';\n`];
}

export function applyDevBridgeImport(code: string): string {
  return editCode(code, [devBridgeImport(code)], null).code;
}

export function extendingFiles(
  ctx: PluginContext,
  analysisPaths: readonly string[]
): Set<string> {
  const manifest = ctx.storedManifest;
  const files = new Set<string>();
  const queue = analysisPaths.flatMap((path) => manifest?.files[path] ?? []);
  const seen = new Set(queue);
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const childId of ctx.reverseProvenance[id] ?? []) {
      if (seen.has(childId)) continue;
      seen.add(childId);
      queue.push(childId);
      const childFile = manifest?.components[childId]?.file;
      if (childFile) files.add(childFile);
    }
  }
  return files;
}

export async function transformSource(
  ctx: PluginContext,
  code: string,
  requestId: string,
  sourceMap = false
): Promise<MappedCode | null> {
  if (requestId.startsWith('\0') || requestId.startsWith(VIRTUAL_PREFIX)) {
    return null;
  }
  const query = requestId.indexOf('?');
  if (query !== -1 && !/^v=[\w-]+$/.test(requestId.slice(query + 1))) {
    return null;
  }
  const id = query === -1 ? requestId : requestId.slice(0, query);

  const isExternalPkg = ctx.inKitSource(id);

  if (!isExternalPkg) {
    if (!isEngineTransformExtension(id)) return null;
    if (id.includes('node_modules')) return null;
    if (!isPathWithinRoot(ctx.rootDir, id)) return null;
  }

  const relativePath = relative(ctx.rootDir, id);

  const abortedHash = ctx.abortedParseHashes.get(relativePath);
  if (abortedHash !== undefined && abortedHash === contentHash(code)) {
    return null;
  }

  if (!ctx.storedManifest) {
    throw new Error(
      `[animus-extract] no analysis is available to transform ` +
        `${relativePath}: the project analysis failed; see the error above.`
    );
  }

  let detectionFailed = false;

  if (!ctx.storedManifest.files[relativePath]?.length) {
    const session = ctx.session;
    if (
      !ctx.isProd &&
      session !== null &&
      !session.heldSources.has(relativePath) &&
      (isExternalPkg ||
        (ctx.extensionsSet.has(extname(id)) &&
          !ctx.excludeMatcher.matches(id, relativePath)))
    ) {
      let outcomes: ObservedOutcome[] = [];
      try {
        outcomes = await ctx.submitChanges(changesOf('create', id));
      } catch (error) {
        ctx.warn(error instanceof Error ? error.message : String(error));
        detectionFailed = true;
      }
      if (mergePublished(outcomes).published) {
        const merged = mergePublished([
          ...outcomes,
          ...(await reconcileSourceCorpus(ctx)),
        ]);
        applyPublished(ctx, merged);

        if (!merged.full) {
          invalidateFileModules(
            ctx,
            [...merged.planChanged].filter((path) => path !== relativePath)
          );
        }

        const compCount = ctx.storedManifest?.files[relativePath]?.length ?? 0;
        ctx.info(
          `New file detected: ${relativePath} — ${compCount ? `${compCount} components extracted` : 'no components'}`
        );

        ctx.invalidateExtractedModules();
      }
    }
    if (detectionFailed) {
      throw new Error(
        `[animus-extract] the analysis of the new file ${relativePath} ` +
          `failed; see the error above.`
      );
    }
  }

  const served = manifestServedFiles(ctx);
  const drop = served.dropped.get(relativePath);
  if (drop !== undefined) throw new Error(droppedExtensionMessage(drop));
  const listed = served.listed.has(relativePath);
  if (!listed && !served.builders?.has(relativePath)) return null;

  try {
    const { transformFile } = ctx.engineApi();
    const result = transformFile(
      code,
      relativePath,
      ctx.storedManifestJson,
      sourceMap ? id : undefined
    );
    const map = result.map ?? null;

    if (!listed) {
      return result.annotated ? { code: result.code, map } : null;
    }
    if (!result.hasComponents) {
      throw new Error(
        `the analysis extracted components from ${relativePath}, but its ` +
          `transform found none`
      );
    }

    if (ctx.tracing) {
      const compCount = ctx.storedManifest.files[relativePath]?.length ?? 0;
      ctx.trace(`transform ${relativePath}: ${compCount} components`);
    }

    if (ctx.isProd) return { code: result.code, map };
    const bridged = editCode(result.code, [devBridgeImport(result.code)], map);
    ctx.recordTransformOutput(relativePath, bridged.code);
    return bridged;
  } catch (e) {
    throw new Error(`[animus-extract] Failed to transform ${id}: ${e}`, {
      cause: e,
    });
  }
}
