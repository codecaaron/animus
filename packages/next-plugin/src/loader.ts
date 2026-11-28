import { AnimusConfigError, contentHash } from '@animus-ui/extract/pipeline';
import {
  engineApi,
  getAnalyzedHashes,
  getManifestJson,
  getSessionArtifactDir,
  replacementEpochPath,
  sessionKey,
} from '@animus-ui/extract/session';
import { existsSync } from 'fs';
import { join, relative } from 'path';

import {
  extendedFiles,
  extensionLineage,
  transformWithManifest,
} from './loader-core';

import type { LoaderContextBase } from './loader-core';
import type { SourceMap } from '@animus-ui/extract/pipeline';

const epochSeenForSessionDir = new Set<string>();

type LoaderContext = LoaderContextBase & {
  mode?: 'development' | 'production' | 'none';
  callback?: (error: Error | null, content: string, map: SourceMap) => void;
};

export default function animusLoader(
  this: LoaderContext,
  source: string,
  inputSourceMap?: SourceMap | string | null
): string | undefined {
  const opts = this.getOptions?.() ?? {};
  if (opts.build === undefined) {
    throw new AnimusConfigError(
      `[animus-extract] the Animus loader for ` +
        `${relative(this.rootContext, this.resourcePath)} names no Animus ` +
        `build; it runs only as withAnimus() configures it.`
    );
  }
  const key = sessionKey(opts.build, opts.root ?? this.rootContext);

  if (this.addDependency !== undefined) {
    const sessionDir = getSessionArtifactDir(key);
    if (sessionDir) {
      const epochPath = replacementEpochPath(sessionDir);
      if (epochSeenForSessionDir.has(sessionDir) || existsSync(epochPath)) {
        epochSeenForSessionDir.add(sessionDir);
        this.addDependency(epochPath);
      }
    }
  }

  let manifestJson = getManifestJson(key);
  if (!manifestJson) {
    throw new Error(
      `[animus-extract] no analysis is available to transform ` +
        `${relative(this.rootContext, this.resourcePath)}: the build's ` +
        `analysis failed, or did not run for this compiler.`
    );
  }

  const filename = relative(this.rootContext, this.resourcePath);

  const analyzedHash = getAnalyzedHashes(key)?.get(filename);
  if (analyzedHash !== undefined) {
    const sourceHash = contentHash(source);
    if (sourceHash !== analyzedHash) {
      const refreshedHash = getAnalyzedHashes(key)?.get(filename);
      if (refreshedHash === undefined || sourceHash !== refreshedHash) {
        throw new Error(
          `ANIMUS_ANALYSIS_CATCHING_UP: ${filename} changed after the current analysis; retrying on the next watch turn`
        );
      }
      manifestJson = getManifestJson(key) ?? manifestJson;
    }
  }

  const { code, map } = transformWithManifest({
    source,
    filename,
    manifestJson,
    engineApi: () => engineApi(key),
    opts,
    sourceMap:
      this.sourceMap && this.callback !== undefined
        ? { source: this.resourcePath, input: inputSourceMap }
        : undefined,
  });
  const watching = this.mode !== 'production';
  let delivered = code;
  if (watching && this.addDependency !== undefined) {
    const extended = extendedFiles(manifestJson, filename);
    for (const file of extended) {
      this.addDependency(join(this.rootContext, file));
    }
    delivered += extensionLineage(extended, getAnalyzedHashes(key));
  }
  if (map === null || this.callback === undefined) return delivered;
  this.callback(null, delivered, map);
  return undefined;
}
