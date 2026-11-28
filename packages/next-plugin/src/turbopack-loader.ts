import {
  AnimusConfigError,
  contentHash,
  parseFilesJson,
} from '@animus-ui/extract/pipeline';
import {
  analysisCommitPath,
  analysisInputsPath,
  artifactHash,
  analysisStatusPath,
  engineHandle,
  manifestPath,
  readJsonEnvelope,
  replacementEpochPath,
  sessionArtifactDir,
  sessionKey,
} from '@animus-ui/extract/session';
import { existsSync, readFileSync } from 'fs';
import { join, relative } from 'path';

import {
  extendedFiles,
  extensionLineage,
  transformWithManifest,
} from './loader-core';
import { isTurbopackDevelopment } from './turbopack-config';

import type { LoaderContextBase, LoaderPolicyOptions } from './loader-core';
import type {
  AnalyzeProjectInputs,
  EngineApi,
  MappedCode,
  SourceMap,
} from '@animus-ui/extract/pipeline';
import type {
  AnalysisCommit,
  AnalysisStatus,
  SessionKey,
} from '@animus-ui/extract/session';

interface AnalysisInputsArtifact extends AnalyzeProjectInputs {
  analyzedHashes?: Record<string, string>;
}

export interface TurbopackLoaderOptions extends LoaderPolicyOptions {
  rootDir?: string;
  sessionId?: string;
  sessionDir?: string;
  development?: boolean;
}

type LoaderCallback = (
  err: Error | null,
  content?: string,
  map?: SourceMap
) => void;

type LoaderContext = LoaderContextBase<TurbopackLoaderOptions> & {
  async?: () => LoaderCallback;
};

const hydrations = new Map<
  string,
  { commitKey: string; manifestJson: string; fileHashes: Map<string, string> }
>();

type LoaderEngineApi = () => Pick<
  EngineApi,
  'analyzeProject' | 'transformFile' | 'fingerprintBytes'
>;

function engineApiFor(key: SessionKey): LoaderEngineApi {
  return engineHandle(key, {
    label: 'animus-next-turbopack',
    passThroughUnknownPaths: true,
  });
}

const epochSeenPaths = new Set<string>();

const startedInDevelopment = isTurbopackDevelopment();

function readFileOrNull(path: string): string | null {
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
}

interface Hydration {
  manifestJson: string;
  fileHashes: Map<string, string>;
  commitRaw: string;
}

type HydrateOutcome =
  | { kind: 'ok'; hydration: Hydration }
  | { kind: 'absent' }
  | { kind: 'foreign'; artifactSessionId: string }
  | { kind: 'torn' };

const ARTIFACT_READ_RETRIES = 5;

function hydrateSession(
  key: SessionKey,
  sessionDir: string,
  sessionId: string
): HydrateOutcome {
  const buildId = JSON.stringify([key.build, key.root]);
  const commitPath = analysisCommitPath(sessionDir);
  for (let attempt = 0; attempt < ARTIFACT_READ_RETRIES; attempt++) {
    const c0raw = readFileOrNull(commitPath);
    if (c0raw === null) return { kind: 'absent' };
    let c0: AnalysisCommit;
    try {
      c0 = JSON.parse(c0raw) as AnalysisCommit;
    } catch {
      continue;
    }
    if (c0.sessionId !== sessionId) {
      return { kind: 'foreign', artifactSessionId: String(c0.sessionId) };
    }

    const commitKey = `${commitPath}:${contentHash(c0raw)}`;
    const hydrated = hydrations.get(buildId);
    if (hydrated?.commitKey === commitKey) {
      return {
        kind: 'ok',
        hydration: {
          manifestJson: hydrated.manifestJson,
          fileHashes: hydrated.fileHashes,
          commitRaw: c0raw,
        },
      };
    }

    const manifestRaw = readFileOrNull(manifestPath(sessionDir));
    const inputsRaw = readFileOrNull(analysisInputsPath(sessionDir));
    if (manifestRaw === null || inputsRaw === null) continue;
    const engine = engineApiFor(key)();
    if (
      artifactHash(engine, manifestRaw) !== c0.manifestHash ||
      artifactHash(engine, inputsRaw) !== c0.inputsHash
    ) {
      continue;
    }
    const c1raw = readFileOrNull(commitPath);
    if (c1raw !== c0raw) continue;

    let inputs: AnalyzeProjectInputs;
    let fileHashes: Map<string, string>;
    try {
      const envelopeSession = readJsonEnvelope(manifestRaw)?.sessionId;
      if (envelopeSession !== undefined && envelopeSession !== sessionId) {
        return { kind: 'foreign', artifactSessionId: String(envelopeSession) };
      }
      const inputsParsed = JSON.parse(inputsRaw) as AnalysisInputsArtifact;
      inputs = inputsParsed;
      fileHashes = inputsParsed.analyzedHashes
        ? new Map(Object.entries(inputsParsed.analyzedHashes))
        : new Map(
            parseFilesJson(inputs.filesJson, 'animus-next-turbopack').map(
              (entry) => [entry.path, entry.hash ?? contentHash(entry.source)]
            )
          );
    } catch {
      return { kind: 'torn' };
    }
    const manifestJson = engine.analyzeProject(inputs);
    hydrations.set(buildId, { commitKey, manifestJson, fileHashes });
    return {
      kind: 'ok',
      hydration: {
        manifestJson,
        fileHashes,
        commitRaw: c0raw,
      },
    };
  }
  return { kind: 'torn' };
}

function readStatus(sessionDir: string): AnalysisStatus | null {
  const raw = readFileOrNull(analysisStatusPath(sessionDir));
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as AnalysisStatus;
  } catch {
    return null;
  }
}

const hasReadableDeadline = (status: AnalysisStatus): boolean =>
  typeof status.deadlineAt === 'number';

const CATCHUP_POLL_INITIAL_MS = 10;
const CATCHUP_POLL_MAX_MS = 25;
const CATCHUP_WAIT_MARGIN_MS = 50;
const CATCHUP_NO_DEADLINE_CAP_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const observedPending = (
  status: AnalysisStatus,
  file: string,
  hash: string
): boolean =>
  (status.pending ?? []).some(([key, seen]) => key === file && seen === hash);

const ACTIVE_STATES: ReadonlySet<AnalysisStatus['state']> = new Set([
  'starting',
  'debouncing',
  'analyzing',
  'committing',
]);

export default function animusTurbopackLoader(
  this: LoaderContext,
  source: string,
  inputSourceMap?: SourceMap | string | null
): void {
  if (this.async === undefined) {
    throw new Error(
      '[animus-extract] the Animus Turbopack loader requires an async-capable loader runner (this.async is unavailable)'
    );
  }
  const callback = this.async();
  runLoader(this, source, inputSourceMap).then(
    ({ code, map }) => callback(null, code, map ?? undefined),
    <Thrown>(thrown: Thrown) =>
      callback(thrown instanceof Error ? thrown : new Error(String(thrown)))
  );
}

async function runLoader(
  ctx: LoaderContext,
  source: string,
  inputSourceMap: SourceMap | string | null | undefined
): Promise<MappedCode> {
  const opts = ctx.getOptions?.() ?? {};
  const rootDir = opts.rootDir ?? ctx.rootContext;
  const sessionId = opts.sessionId;
  const sessionDir =
    opts.sessionDir ??
    (sessionId !== undefined
      ? sessionArtifactDir(rootDir, sessionId)
      : undefined);
  if (sessionId === undefined || sessionDir === undefined) {
    throw new AnimusConfigError(
      `[animus-extract] the Turbopack loader for ` +
        `${relative(rootDir, ctx.resourcePath)} names no Animus session; it ` +
        `runs only as withAnimus() configures it.`
    );
  }
  const key = sessionKey(sessionId, rootDir);

  const commitPath = analysisCommitPath(sessionDir);
  const statusPath = analysisStatusPath(sessionDir);
  const epochPath = replacementEpochPath(sessionDir);

  if (
    ctx.addDependency !== undefined &&
    (epochSeenPaths.has(epochPath) || existsSync(epochPath))
  ) {
    epochSeenPaths.add(epochPath);
    ctx.addDependency(epochPath);
  }

  const filename = relative(rootDir, ctx.resourcePath);
  const awaitNextCommit = (): void => {
    ctx.addDependency?.(commitPath);
    ctx.addDependency?.(statusPath);
  };
  const coverageFailure = (message: string): Error => {
    awaitNextCommit();
    return new Error(message);
  };

  const transform = (manifestJson: string): MappedCode =>
    transformWithManifest({
      source,
      filename,
      manifestJson,
      engineApi: engineApiFor(key),
      opts,
      sourceMap: ctx.sourceMap
        ? { source: ctx.resourcePath, input: inputSourceMap }
        : undefined,
    });

  const development = opts.development ?? startedInDevelopment;
  const deliver = async (covering: Hydration): Promise<MappedCode> => {
    if (!development) {
      return transform(covering.manifestJson);
    }
    const extended = extendedFiles(covering.manifestJson, filename);
    const generation = await coverExtendedFiles({
      covering,
      extended,
      filename,
      rootDir,
      key,
      sessionDir,
      sessionId,
      awaitNextCommit,
    });
    const lineage =
      generation === covering
        ? extended
        : extendedFiles(generation.manifestJson, filename);
    for (const file of lineage) ctx.addDependency?.(join(rootDir, file));
    const { code, map } = transform(generation.manifestJson);
    return {
      code: code + extensionLineage(lineage, generation.fileHashes),
      map,
    };
  };

  const outcome = hydrateSession(key, sessionDir, sessionId);
  if (outcome.kind === 'foreign') {
    throw coverageFailure(
      `ANIMUS_FOREIGN_SESSION: artifacts under ${sessionDir} belong to session ${outcome.artifactSessionId}, not ${sessionId} — refusing to transform from a foreign generation`
    );
  }
  if (outcome.kind === 'torn') {
    throw coverageFailure(
      `ANIMUS_ARTIFACT_READ_TORN: could not obtain a consistent committed artifact set for ${filename} after ${ARTIFACT_READ_RETRIES} attempts`
    );
  }
  let sourceHash: string | null = null;
  if (outcome.kind === 'ok') {
    const analyzedHash = outcome.hydration.fileHashes.get(filename);
    if (analyzedHash === undefined) {
      return deliver(outcome.hydration);
    }
    sourceHash = contentHash(source);
    if (analyzedHash === sourceHash) {
      return deliver(outcome.hydration);
    }
  }

  return awaitCoverage({
    sourceHash: sourceHash ?? contentHash(source),
    filename,
    key,
    sessionId,
    sessionDir,
    coverageFailure,
    deliver,
  });
}

async function awaitCoverage(args: {
  sourceHash: string;
  filename: string;
  key: SessionKey;
  sessionId: string;
  sessionDir: string;
  coverageFailure: (message: string) => Error;
  deliver: (covering: Hydration) => Promise<MappedCode>;
}): Promise<MappedCode> {
  const {
    sourceHash,
    filename,
    key,
    sessionId,
    sessionDir,
    coverageFailure,
    deliver,
  } = args;
  const noDeadlineCap =
    Date.now() + CATCHUP_NO_DEADLINE_CAP_MS + CATCHUP_WAIT_MARGIN_MS;
  let poll = CATCHUP_POLL_INITIAL_MS;

  for (;;) {
    const outcome = hydrateSession(key, sessionDir, sessionId);
    if (outcome.kind === 'foreign') {
      throw coverageFailure(
        `ANIMUS_FOREIGN_SESSION: artifacts under ${sessionDir} belong to session ${outcome.artifactSessionId}, not ${sessionId}`
      );
    }
    if (outcome.kind === 'ok') {
      const analyzedHash = outcome.hydration.fileHashes.get(filename);
      if (analyzedHash !== undefined && analyzedHash === sourceHash) {
        return deliver(outcome.hydration);
      }
    }
    const commitPresent = outcome.kind === 'ok';

    const status = readStatus(sessionDir);
    if (status === null) {
      if (!commitPresent) {
        throw coverageFailure(
          `ANIMUS_ANALYSIS_MISSING: no analysis exists for ${filename} in ` +
            `session ${sessionId}: neither a committed analysis nor an ` +
            `analysis status is present. Is the animus orchestrator running?`
        );
      }
      throw coverageFailure(
        `ANIMUS_ANALYSIS_CATCHING_UP: ${filename} is not covered by the committed analysis and no analysis-status exists for session ${sessionId} — is the animus orchestrator running?`
      );
    }
    if (status.sessionId !== sessionId) {
      throw coverageFailure(
        `ANIMUS_FOREIGN_SESSION: analysis-status belongs to session ${status.sessionId}, not ${sessionId}`
      );
    }
    if (status.state === 'failed') {
      throw coverageFailure(
        `ANIMUS_ANALYSIS_FAILED: the analysis covering ${filename} failed: ${status.diagnostic ?? 'unknown analysis error'}`
      );
    }
    if (status.state === 'idle' || !ACTIVE_STATES.has(status.state)) {
      throw coverageFailure(
        `ANIMUS_ANALYSIS_NOT_SCHEDULED: ${filename} changed but no analysis attempt is scheduled for it (watcher miss?)`
      );
    }
    if (commitPresent) {
      if (!observedPending(status, filename, sourceHash)) {
        throw coverageFailure(
          `ANIMUS_ANALYSIS_NOT_SCHEDULED: the active analysis attempt (${status.attemptId}) has not observed ${filename} at its current content`
        );
      }
    }
    const now = Date.now();
    if (hasReadableDeadline(status)) {
      if (now > status.deadlineAt) {
        throw coverageFailure(
          `ANIMUS_ANALYSIS_STALLED: analysis attempt ${status.attemptId} exceeded its deadline while ${filename} waited for coverage`
        );
      }
    } else if (now > noDeadlineCap) {
      throw coverageFailure(
        `ANIMUS_ANALYSIS_CATCHING_UP: ${filename} changed after the committed analysis; timed out waiting for the commit to advance — retrying on the next invalidation`
      );
    }
    await sleep(poll);
    poll = CATCHUP_POLL_MAX_MS;
  }
}

async function coverExtendedFiles(args: {
  covering: Hydration;
  extended: readonly string[];
  filename: string;
  rootDir: string;
  key: SessionKey;
  sessionDir: string;
  sessionId: string;
  awaitNextCommit: () => void;
}): Promise<Hydration> {
  const { covering, extended, filename, rootDir, key, sessionDir, sessionId } =
    args;
  const current: Array<[string, string]> = [];
  for (const file of extended) {
    const text = readFileOrNull(join(rootDir, file));
    if (text !== null) current.push([file, contentHash(text)]);
  }
  const ownHash = covering.fileHashes.get(filename);
  const covers = (hydration: Hydration): boolean =>
    hydration.fileHashes.get(filename) === ownHash &&
    current.every(([file, hash]) => hydration.fileHashes.get(file) === hash);
  if (covers(covering)) return covering;

  const noDeadlineCap =
    Date.now() + CATCHUP_NO_DEADLINE_CAP_MS + CATCHUP_WAIT_MARGIN_MS;
  let poll = CATCHUP_POLL_INITIAL_MS;
  for (;;) {
    const outcome = hydrateSession(key, sessionDir, sessionId);
    const latest = outcome.kind === 'ok' ? outcome.hydration : covering;
    if (covers(latest)) return latest;
    const status = readStatus(sessionDir);
    const now = Date.now();
    const waiting =
      status !== null &&
      status.sessionId === sessionId &&
      ACTIVE_STATES.has(status.state) &&
      current.every(
        ([file, hash]) =>
          latest.fileHashes.get(file) === hash ||
          observedPending(status, file, hash)
      ) &&
      (hasReadableDeadline(status)
        ? now <= status.deadlineAt
        : now <= noDeadlineCap);
    if (!waiting) {
      args.awaitNextCommit();
      return covering;
    }
    await sleep(poll);
    poll = CATCHUP_POLL_MAX_MS;
  }
}
