import { join } from 'path';

import type { EngineApi } from '../pipeline/engine-adapter';

export const REPLACEMENT_EPOCH_ARTIFACT = 'replacements-epoch';

export const TURBOPACK_SYSTEM_PROPS_ID = 'virtual:animus/system-props';

export const ANALYSIS_COMMIT_ARTIFACT = 'analysis-commit';

export const ANALYSIS_STATUS_ARTIFACT = 'analysis-status.json';

export const MANIFEST_ARTIFACT = 'manifest.json';

export const ANALYSIS_INPUTS_ARTIFACT = 'analysis-inputs.json';

export const STYLES_ARTIFACT = 'styles.css';

export const SYSTEM_PROPS_ARTIFACT = 'system-props.js';

export const FONT_PRELOADS_ARTIFACT = 'font-preloads.js';

export const FONT_PRELOADS_MODULE_ID = 'virtual:animus/font-preloads';

export const SESSION_ASSETS_DIR = 'assets';

export const CLI_COMMIT_ARTIFACT = 'commit.json';

export const CLI_FONT_PRELOADS_ARTIFACT = 'font-preloads.json';
export const CLI_STYLESHEETS_ARTIFACT = 'stylesheets.json';

export const CLI_LOCK_ARTIFACT = 'lock.json';

export const ANIMUS_ARTIFACT_DIR = '.animus';

export const ANIMUS_CSS_MODULE_ID = '.animus/styles.css';

export const PROP_ORDER_ARTIFACT = 'prop-order.json';

export const DIAGNOSTICS_ARTIFACT = 'diagnostics.json';

export const TOKENS_ARTIFACT = 'tokens.json';

export const UNUSED_ARTIFACT = 'unused.json';

export function lintFilePath(rootDir: string, name: string): string {
  return join(rootDir, ANIMUS_ARTIFACT_DIR, name);
}

export function sessionsRootDir(rootDir: string): string {
  return join(rootDir, ANIMUS_ARTIFACT_DIR, 'sessions');
}

export function sessionArtifactDir(rootDir: string, sessionId: string): string {
  return join(sessionsRootDir(rootDir), sessionId);
}

export function replacementEpochPath(sessionDir: string): string {
  return join(sessionDir, REPLACEMENT_EPOCH_ARTIFACT);
}

export function analysisCommitPath(sessionDir: string): string {
  return join(sessionDir, ANALYSIS_COMMIT_ARTIFACT);
}

export function analysisStatusPath(sessionDir: string): string {
  return join(sessionDir, ANALYSIS_STATUS_ARTIFACT);
}

export function manifestPath(sessionDir: string): string {
  return join(sessionDir, MANIFEST_ARTIFACT);
}

export function analysisInputsPath(sessionDir: string): string {
  return join(sessionDir, ANALYSIS_INPUTS_ARTIFACT);
}

export function stylesPath(sessionDir: string): string {
  return join(sessionDir, STYLES_ARTIFACT);
}

export function systemPropsPath(sessionDir: string): string {
  return join(sessionDir, SYSTEM_PROPS_ARTIFACT);
}

export function fontPreloadsPath(sessionDir: string): string {
  return join(sessionDir, FONT_PRELOADS_ARTIFACT);
}

export interface AnalysisStatus {
  schema: 1 | 2;
  sessionId: string;
  attemptId: number;
  state:
    | 'starting'
    | 'debouncing'
    | 'analyzing'
    | 'committing'
    | 'idle'
    | 'failed';
  pending: Array<[string, string]>;
  deadlineAt: number;
  diagnostic?: string;
  ready?: boolean;
}

export interface AnalysisCommit {
  schema: 1;
  sessionId: string;
  generation: number;
  replacementEpoch: string;
  manifestHash: string;
  inputsHash?: string;
  stylesHash: string;
}

export interface SessionEnvelope {
  sessionId: string;
  generation: number;
  replacementEpoch: string;
}

export function artifactHash(
  engine: Pick<EngineApi, 'fingerprintBytes'>,
  bytes: string
): string {
  return engine.fingerprintBytes(Buffer.from(bytes));
}

export function envelopeJsonArtifact(
  payload: string,
  envelopeJson: string
): string {
  const trimmed = payload.trimStart();
  if (!trimmed.startsWith('{')) return payload;
  const rest = trimmed.slice(1).trimStart();
  if (rest.startsWith('}')) {
    return `{"__animusSession":${envelopeJson}}`;
  }
  return `{"__animusSession":${envelopeJson},${trimmed.slice(1)}`;
}

export function envelopeCssArtifact(
  payload: string,
  envelopeJson: string
): string {
  return `${payload}\n/* __animusSession ${envelopeJson} */\n`;
}

export const ENVELOPE_CSS_COMMENT_RE = /\/\* __animusSession (\{.*\}) \*\//;

export function readJsonEnvelope(bytes: string): SessionEnvelope | undefined {
  return (JSON.parse(bytes) as { __animusSession?: SessionEnvelope })
    .__animusSession;
}

export function readCssEnvelope(bytes: string): SessionEnvelope | undefined {
  const match = bytes.match(ENVELOPE_CSS_COMMENT_RE);
  return match ? (JSON.parse(match[1]) as SessionEnvelope) : undefined;
}
