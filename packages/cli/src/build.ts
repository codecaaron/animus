import {
  buildKitDescriptor,
  KIT_DESCRIPTOR_FILE,
  kitPublicationFailures,
  outputExclusion,
  runStructuralSelfCheck,
  stylesheetSliceFiles,
} from '@animus-ui/extract/pipeline';
import {
  ANIMUS_ARTIFACT_DIR,
  collectSessionAssets,
  engineApi,
  ExtractionSession,
  getAnalyzedHashes,
  getManifestJson,
  getSharedCss,
  getSharedFontPreloads,
  getSharedSystemProps,
  propOrderPath,
  sessionsRootDir,
} from '@animus-ui/extract/session';
import { existsSync, rmdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

import { installShutdownSignals } from './signals';
import {
  acquireLock,
  MANIFEST_FILE,
  publishArtifacts,
  PublishInconsistencyError,
  STYLES_FILE,
  SYSTEM_PROPS_FILE,
} from './writer';

import type { ResolvedCliConfig } from './config';
import type { ArtifactPayloads } from './writer';
import type { PublishedManifest } from '@animus-ui/extract/pipeline';
import type { SessionHost, SessionKey } from '@animus-ui/extract/session';

export class ExtractionFailure extends Error {}
export class UsageFailure extends Error {}
export class EnvironmentFailure extends Error {}

export const err = (...parts: unknown[]): void =>
  console.error('[animus]', ...parts);

export interface BuildResult {
  outDir: string;
  componentCount: number;
  fileCount: number;
}

export async function runPreflight(config: ResolvedCliConfig): Promise<void> {
  const { root, options } = config;

  if (!existsSync(root)) {
    throw new UsageFailure(`Root directory not found: ${root}`);
  }

  const systemPath = resolve(root, options.system);
  if (!existsSync(systemPath)) {
    throw new UsageFailure(
      `System module not found: ${systemPath} (from \`system: ${options.system}\` against root ${root})`
    );
  }

  try {
    await import('@animus-ui/extract');
  } catch (error) {
    throw new EnvironmentFailure(
      `Extraction engine failed to load: ${String(error)}`
    );
  }
}

export function createCliSession(
  config: ResolvedCliConfig,
  host: SessionHost = {},
  notice: (line: string) => void = err
): ExtractionSession {
  const { root, outDir, options } = config;

  const session = new ExtractionSession(options, { ...host, noBundler: true });
  if (config.configFile !== null)
    session.buildConfigFiles = [config.configFile];
  const relOut = relative(root, outDir);
  if (relOut === '') {
    throw new UsageFailure(
      `The artifact directory is the root itself (${outDir}) — the published ` +
        `${STYLES_FILE}/${SYSTEM_PROPS_FILE}/${MANIFEST_FILE} would be ` +
        `re-ingested as source on the next run. Pass --out-dir with a ` +
        `subdirectory (the default is ${ANIMUS_ARTIFACT_DIR}) or point ` +
        `--root at the source tree.`
    );
  }
  const outputDir = outputExclusion(root, outDir);
  if (outputDir !== null) {
    session.structuralExclude = [outputDir];
    notice(
      `outDir ${relOut} is inside the root — auto-excluded from discovery (directory '${outputDir}')`
    );
  }

  session.driverLabel = 'animus';
  session.rootDir = root;
  session.conditions = config.conditions;

  session.staleAssetPruning = 'every-cycle';
  session.aliasesFromTsconfig = true;
  return session;
}

export interface PublishOutcome {
  componentCount: number;
  fileCount: number;
}

export function publishSharedPayloads(
  config: ResolvedCliConfig,
  session: ExtractionSession
): PublishOutcome {
  const { root, outDir, options } = config;

  const analyzed = getAnalyzedHashes(session.key);
  const fileCount = analyzed?.size ?? 0;
  if (fileCount === 0) {
    throw new ExtractionFailure(
      `Discovery found zero source files under ${root} ` +
        `(exclusions: ${config.excludePatterns.join(', ')})`
    );
  }

  const manifestJson = getManifestJson(session.key) ?? '';
  const stylesCss = getSharedCss(session.key);
  const systemPropsJs = getSharedSystemProps(session.key);
  const fontPreloads = getSharedFontPreloads(session.key);
  let componentCount = session.lastComponentCount ?? -1;
  if (componentCount < 0) {
    try {
      const manifest = JSON.parse(manifestJson) as PublishedManifest;
      componentCount = Object.keys(manifest.components).length;
    } catch {
      throw new ExtractionFailure('Analysis published no readable manifest');
    }
  }

  const failures = runStructuralSelfCheck({
    componentCount,
    variableCss: stylesCss,
    globalCss: '',
    componentCss: '',
    assembledCss: stylesCss,
    layers: options.layers,
    externalOutcomes: session.lastExternalOutcomes,
    variableMapJson: session.variableMapJson,
  });
  if (failures.length > 0) {
    throw new ExtractionFailure(
      `Structural self-check failed:\n  - ${failures.join('\n  - ')}`
    );
  }

  const payloads: ArtifactPayloads = {
    stylesCss,
    systemPropsJs,
    manifestJson,
    assets: collectSessionAssets(session.sessionDir),
  };
  if (fontPreloads.length > 0) {
    payloads.fontPreloadsJson = JSON.stringify(fontPreloads);
  }
  if (options.stylesheets === 'split') {
    payloads.stylesheets = stylesheetSliceFiles(stylesCss, 'styles');
  }
  try {
    publishArtifacts(outDir, payloads);
  } catch (error) {
    if (error instanceof PublishInconsistencyError) {
      throw new EnvironmentFailure(error.message);
    }
    throw error;
  }

  return { componentCount, fileCount };
}

function releaseRunClaims(
  session: ExtractionSession | null,
  releaseLock: () => void
): void {
  if (session) {
    try {
      rmSync(session.sessionDir, { recursive: true, force: true });
    } catch {}
    session.close();
  }
  releaseLock();
}

export function createRunClaimRelease(
  getSession: () => ExtractionSession | null,
  releaseLock: () => void
): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    releaseRunClaims(getSession(), releaseLock);
  };
}

export function reportDiscoveryOutcomes(
  config: ResolvedCliConfig,
  session: ExtractionSession
): void {
  for (const {
    specifier,
    outcome,
    fileCount: files,
  } of session.lastExternalOutcomes) {
    err(
      `include '${specifier}': ${outcome}${outcome === 'resolved' ? ` (${files} files)` : ''}`
    );
  }
}

export interface BuildFlags {
  kit?: boolean;
  propOrderOnly?: boolean;
}

function writeKitDescriptor(root: string, key: SessionKey): string {
  const manifest = JSON.parse(getManifestJson(key) ?? '') as PublishedManifest;
  const path = join(root, KIT_DESCRIPTOR_FILE);
  writeFileSync(
    path,
    `${JSON.stringify(buildKitDescriptor(manifest), null, 2)}\n`
  );
  return path;
}

export async function runBuild(
  config: ResolvedCliConfig,
  flags: BuildFlags = {}
): Promise<BuildResult> {
  const { outDir } = config;

  await runPreflight(config);

  const tree = join(config.root, ANIMUS_ARTIFACT_DIR);
  const created = [tree, sessionsRootDir(config.root)].filter(
    (dir) => !existsSync(dir)
  );

  const release = flags.propOrderOnly ? () => {} : acquireLock(outDir);
  const run: ResolvedCliConfig = flags.propOrderOnly
    ? { ...config, options: { ...config.options, propOrderFile: true } }
    : config;
  let session: ExtractionSession | null = null;
  const releaseClaims = createRunClaimRelease(() => session, release);
  const removeShutdownSignals = installShutdownSignals({
    release: ({ exitCode, signal }) => {
      err(`build interrupted by ${signal} — releasing ${outDir}`);
      releaseClaims();
      process.exit(exitCode);
    },
  });
  try {
    session = createCliSession(run);

    try {
      await session.runFullPipeline();
    } catch (error) {
      throw new ExtractionFailure(String(error));
    }

    if (flags.propOrderOnly) {
      const path = propOrderPath(config.root);
      if (session.propOrderWrittenTo !== path) {
        throw new ExtractionFailure(
          `Analysis wrote no prop-order file at ${path}`
        );
      }
      reportDiscoveryOutcomes(config, session);
      err(`prop order → ${path}`);
      return {
        outDir: dirname(path),
        componentCount: session.lastComponentCount ?? 0,
        fileCount: getAnalyzedHashes(session.key)?.size ?? 0,
      };
    }

    const { componentCount, fileCount } = publishSharedPayloads(
      config,
      session
    );
    if (flags.kit) {
      const failures = kitPublicationFailures(
        config.root,
        engineApi(session.key),
        config.outDir
      );
      if (failures.length > 0) {
        throw new ExtractionFailure(
          `the kit is not ready to publish: an installed consumer would fail on missing source, or receive this build's artifacts:\n${failures.map((line) => `  - ${line}`).join('\n')}`
        );
      }
      err(`kit descriptor → ${writeKitDescriptor(config.root, session.key)}`);
    }

    reportDiscoveryOutcomes(config, session);

    err(
      `build complete: ${componentCount} components from ${fileCount} files → ${outDir}`
    );
    return { outDir, componentCount, fileCount };
  } finally {
    removeShutdownSignals();
    releaseClaims();
    for (const dir of created.reverse()) {
      try {
        rmdirSync(dir);
      } catch {}
    }
  }
}
