import { randomUUID } from 'crypto';
import { realpathSync } from 'fs';
import { resolve } from 'path';

import { createEngineApi, stableStringify } from '../pipeline/index';
import { requireNativeEngine } from '../pipeline/native-resolution';

import type { PackageReadRecord } from '../pipeline/alias-agreement';
import type { AnimusCoreOptions } from '../pipeline/core-options';
import type { NativeEngineModule } from '../pipeline/engine-adapter';
import type {
  EngineApi,
  FontPreload,
  ExtractorEngine,
} from '../pipeline/index';
import type { NativeModule } from '@animus-ui/extract';

function joined(key: SessionKey): SessionState {
  const state = findSession(key);
  if (state === undefined) {
    throw new Error(
      `[animus] no participant has joined build ${key.build} of ${key.root}`
    );
  }
  return state;
}

export interface RegistryPublication {
  manifestJson: string;
  styles: string;
  fontPreloads: FontPreload[];
  systemPropsModule: string;
  analyzedHashes: ReadonlyMap<string, string>;
  packageReadRecord: PackageReadRecord | null;
  replacementEpoch: string;
  externalPackageDirs: string[];
  externalSourceEntries: Map<string, string>;
  externalSourceSideEffects: Map<string, boolean>;
}

export function setPublication(
  key: SessionKey,
  publication: RegistryPublication
): void {
  joined(key).publication = publication;
}

function publicationOf(key: SessionKey): RegistryPublication | null {
  return findSession(key)?.publication ?? null;
}

export function getManifestJson(key: SessionKey): string | null {
  return publicationOf(key)?.manifestJson ?? null;
}

export function getAnalysisStartedPromise(
  key: SessionKey
): Promise<void> | null {
  return findSession(key)?.analysisStarted ?? null;
}

export function setAnalysisStartedPromise(
  key: SessionKey,
  promise: Promise<void>
): void {
  joined(key).analysisStarted = promise;
}

export function resetAnalysisStartedPromise(key: SessionKey): void {
  const state = findSession(key);
  if (state !== undefined) state.analysisStarted = null;
}

export type BuildReport =
  | 'unmatched-excludes'
  | 'extraction'
  | 'lowered-dir'
  | 'output-trees';

export function claimReport(key: SessionKey, report: BuildReport): boolean {
  const { reported } = joined(key);
  if (reported.has(report)) return false;
  reported.add(report);
  return true;
}

export function getSharedCss(key: SessionKey): string {
  return publicationOf(key)?.styles ?? '';
}

export function getSharedFontPreloads(key: SessionKey): FontPreload[] {
  return publicationOf(key)?.fontPreloads ?? [];
}

export function getSharedSystemProps(key: SessionKey): string {
  return publicationOf(key)?.systemPropsModule ?? '';
}

export function getSharedExternalDirs(key: SessionKey): string[] {
  return publicationOf(key)?.externalPackageDirs ?? [];
}

export function getSharedExternalEntries(key: SessionKey): Map<string, string> {
  return publicationOf(key)?.externalSourceEntries ?? new Map();
}

export function getSharedExternalSideEffects(
  key: SessionKey
): Map<string, boolean> {
  return publicationOf(key)?.externalSourceSideEffects ?? new Map();
}

export interface WatchBatchTarget {
  startObservedAttempt(): boolean;
}

export function getOwningWatchSession(
  key: SessionKey
): WatchBatchTarget | null {
  return findSession(key)?.authority ?? null;
}

export function setOwningWatchSession(
  key: SessionKey,
  session: WatchBatchTarget | null
): void {
  joined(key).authority = session;
}

export function getAnalyzedHashes(
  key: SessionKey
): ReadonlyMap<string, string> | null {
  return publicationOf(key)?.analyzedHashes ?? null;
}

export function getSharedPackageReadRecord(
  key: SessionKey
): PackageReadRecord | null {
  return publicationOf(key)?.packageReadRecord ?? null;
}

export function claimExclusiveSessionOwner(
  key: SessionKey,
  label: string
): () => void {
  const state = joined(key);
  const active = state.activeAttempt;
  if (active !== null) {
    throw new Error(
      `[animus] "${label}" started an analysis of build ${key.build} of ${key.root}, ` +
        `which "${active}" publishes. A build's participants share one analysis; run it ` +
        `once and let the others read its results.`
    );
  }
  state.activeAttempt = label;
  return () => {
    if (state.activeAttempt === label) state.activeAttempt = null;
  };
}

export function getSessionArtifactDir(key: SessionKey): string | null {
  return findSession(key)?.artifactDir ?? null;
}

export function setSessionArtifactDir(key: SessionKey, dir: string): void {
  joined(key).artifactDir = dir;
}

export function getReplacementEpoch(key: SessionKey): string | null {
  return publicationOf(key)?.replacementEpoch ?? null;
}

export function getWatchTransaction(key: SessionKey): Promise<void> | null {
  return findSession(key)?.watchTransaction ?? null;
}

export interface ObservationQueue {
  revision: number;
  rescan: boolean;
  readonly untaken: Map<string, string>;
  readonly suppliedSources: Map<string, string>;
  readonly revisions: Map<number, Promise<void> | null>;
  active: {
    readonly taken: ReadonlyMap<string, string>;
    readonly transaction: Promise<void>;
  } | null;
}

export function observationQueue(key: SessionKey): ObservationQueue {
  return joined(key).observations;
}

export interface SystemLoad {
  readonly identity: string;
  readonly dependencies: readonly string[];
}

export interface SystemAuthority extends SystemLoad {
  readonly context: string;
  readonly label: string;
  readonly others: Map<string, SystemLoad>;
}

export function getSystemAuthority(key: SessionKey): SystemAuthority | null {
  return findSession(key)?.systemAuthority ?? null;
}

export function setSystemAuthority(
  key: SessionKey,
  authority: SystemAuthority
): void {
  joined(key).systemAuthority = authority;
}

export function setWatchTransaction(
  key: SessionKey,
  transaction: Promise<void> | null
): void {
  joined(key).watchTransaction = transaction;
}

export function requireEngine(): NativeModule {
  return requireNativeEngine();
}

export class EnvironmentFailure extends Error {
  readonly code = 'EnvironmentFailure';

  constructor(cause: Error | string) {
    super(
      `[animus] EnvironmentFailure: the native extraction engine could not be loaded: ${String(cause)}`,
      { cause }
    );
    this.name = 'EnvironmentFailure';
  }
}

export function engineFactory(): NativeEngineModule {
  const registry = sessionRegistry();
  if (registry.factory === null) {
    try {
      registry.factory = requireEngine();
    } catch (error) {
      throw new EnvironmentFailure(
        error instanceof Error ? error : String(error)
      );
    }
  }
  return registry.factory;
}

export interface EngineHandleOptions {
  label: string;
  passThroughUnknownPaths?: boolean;
  rehydrateFilesJson?(filesJsonRaw: string): string;
}

export function engineHandle(
  key: SessionKey,
  options: EngineHandleOptions
): () => EngineApi {
  const engines = sessionRegistry().engines;
  const id = sessionKeyId(key);
  let api = engines.get(id);
  if (api === undefined) {
    let engine: ExtractorEngine | null = null;
    let sentSources: Map<string, string> | null = null;
    let driftWarned = false;
    api = createEngineApi({
      ...options,
      loadNativeEngine: engineFactory,
      store: {
        getEngine: () => engine,
        setEngine: (next) => {
          engine = next;
        },
        getSentSources: () => sentSources,
        setSentSources: (sources) => {
          sentSources = sources;
        },
        getDriftWarned: () => driftWarned,
        setDriftWarned: (value) => {
          driftWarned = value;
        },
      },
    });
    engines.set(id, api);
  }
  return api;
}

export function releaseEngineHandle(key: SessionKey): void {
  sessionRegistry().engines.delete(sessionKeyId(key));
}

export function engineApi(key: SessionKey): EngineApi {
  joined(key);
  return engineHandle(key, {
    label: 'animus',
    passThroughUnknownPaths: true,
  })();
}

export const SESSION_PROTOCOL = 1;

export interface SessionKey {
  readonly build: string;
  readonly root: string;
  readonly protocol: number;
}

export function createBuildId(): string {
  return randomUUID();
}

export function sessionKey(build: string, root: string): SessionKey {
  const absolute = resolve(root);
  let canonical = absolute;
  try {
    canonical = realpathSync(absolute);
  } catch {}
  return { build, root: canonical, protocol: SESSION_PROTOCOL };
}

function sessionKeyId(key: SessionKey): string {
  return JSON.stringify([key.protocol, key.build, key.root]);
}

export class SessionConfigurationConflict extends Error {
  readonly code = 'SessionConfigurationConflict';

  constructor(
    readonly key: SessionKey,
    readonly established: string,
    readonly joining: string,
    readonly differing: readonly string[],
    requirement = 'Every participant of one build must use the same Animus options.'
  ) {
    super(
      `[animus] SessionConfigurationConflict: "${joining}" joined build ` +
        `${key.build} of ${key.root} with ${differing.join(', ')} differing ` +
        `from "${established}". ${requirement}`
    );
    this.name = 'SessionConfigurationConflict';
  }
}

interface OptionDigest<Key extends keyof AnimusCoreOptions> {
  readonly field: Key;
  text(options: AnimusCoreOptions): string | undefined;
}

function digestOf<Key extends keyof AnimusCoreOptions>(
  field: Key
): OptionDigest<Key> {
  return {
    field,
    text: (options) => {
      const value = options[field];
      return value === undefined ? undefined : stableStringify(value);
    },
  };
}

const OPTION_CLASSES = {
  system: digestOf('system'),
  systemExport: digestOf('systemExport'),
  exclude: digestOf('exclude'),
  analyzeIgnored: digestOf('analyzeIgnored'),
  extensions: digestOf('extensions'),
  strict: digestOf('strict'),
  diagnostics: digestOf('diagnostics'),
  verbose: 'excluded',
  prefix: digestOf('prefix'),
  prefixContextualVars: digestOf('prefixContextualVars'),
  targets: digestOf('targets'),
  keepDirSelector: digestOf('keepDirSelector'),
  shortClassNames: digestOf('shortClassNames'),
  propOrderFile: digestOf('propOrderFile'),
  minify: digestOf('minify'),
  staticCss: digestOf('staticCss'),
  layers: digestOf('layers'),
  mode: digestOf('mode'),
  runtimeImport: digestOf('runtimeImport'),
  closedDynamicImports: digestOf('closedDynamicImports'),
  fontPreloads: digestOf('fontPreloads'),
  stylesheets: 'excluded',
  root: 'excluded',
} as const satisfies {
  [Key in keyof AnimusCoreOptions]-?: OptionDigest<Key> | 'excluded';
};

function semanticOptions(options: AnimusCoreOptions): Map<string, string> {
  const present: Array<[string, string]> = [];
  for (const [name, digest] of Object.entries(OPTION_CLASSES)) {
    if (digest === 'excluded') continue;
    const text = digest.text(options);
    if (text !== undefined) present.push([name, text]);
  }
  return new Map(present);
}

export interface SessionState {
  readonly key: SessionKey;
  readonly established: string;
  readonly options: ReadonlyMap<string, string>;
  readonly participants: Set<string>;
  activeAttempt: string | null;
  authority: WatchBatchTarget | null;
  analysisStarted: Promise<void> | null;
  watchTransaction: Promise<void> | null;
  observations: ObservationQueue;
  systemAuthority: SystemAuthority | null;
  claimRecord: (() => void) | null;
  publication: RegistryPublication | null;
  artifactDir: string | null;
  reported: Set<BuildReport>;
}

const SESSION_REGISTRY = Symbol.for('animus.session-registry.v1');

interface SessionRegistry {
  readonly sessions: Map<string, SessionState>;
  readonly engines: Map<string, () => EngineApi>;
  factory: NativeEngineModule | null;
}

const registryGlobal = globalThis as typeof globalThis & {
  [SESSION_REGISTRY]?: SessionRegistry;
};

function sessionRegistry(): SessionRegistry {
  return (registryGlobal[SESSION_REGISTRY] ??= {
    sessions: new Map(),
    engines: new Map(),
    factory: null,
  });
}

export function joinSession(
  key: SessionKey,
  participant: string,
  options: AnimusCoreOptions
): SessionState {
  const sessions = sessionRegistry().sessions;
  const id = sessionKeyId(key);
  const joining = semanticOptions(options);
  const existing = sessions.get(id);
  if (existing === undefined) {
    const state: SessionState = {
      key,
      established: participant,
      options: joining,
      participants: new Set([participant]),
      activeAttempt: null,
      authority: null,
      analysisStarted: null,
      watchTransaction: null,
      observations: {
        revision: 0,
        rescan: false,
        untaken: new Map(),
        suppliedSources: new Map(),
        revisions: new Map(),
        active: null,
      },
      systemAuthority: null,
      claimRecord: null,
      publication: null,
      artifactDir: null,
      reported: new Set(),
    };
    sessions.set(id, state);
    return state;
  }
  const names = new Set([...existing.options.keys(), ...joining.keys()]);
  const differing = [...names].filter(
    (name) => existing.options.get(name) !== joining.get(name)
  );
  if (differing.length > 0) {
    throw new SessionConfigurationConflict(
      key,
      existing.established,
      participant,
      differing.sort()
    );
  }
  existing.participants.add(participant);
  return existing;
}

export function findSession(key: SessionKey): SessionState | undefined {
  return sessionRegistry().sessions.get(sessionKeyId(key));
}

export function holdBuildClaimRecord(
  key: SessionKey,
  hold: () => () => void
): void {
  const state = joined(key);
  state.claimRecord ??= hold();
}

export function leaveSession(key: SessionKey, participant: string): void {
  const state = findSession(key);
  if (state === undefined) return;
  state.participants.delete(participant);
  retireIfUnused(sessionKeyId(key), state);
}

function retireIfUnused(id: string, state: SessionState): void {
  if (state.participants.size > 0) return;
  const inflight = state.watchTransaction;
  if (inflight !== null) {
    const retry = () => retireIfUnused(id, state);
    inflight.then(retry, retry);
    return;
  }
  const sessions = sessionRegistry().sessions;
  if (sessions.get(id) !== state) return;
  sessions.delete(id);
  sessionRegistry().engines.delete(id);
  state.claimRecord?.();
  state.claimRecord = null;
}

export const SESSION_REGISTRY_KEY = SESSION_REGISTRY;
