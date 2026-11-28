import { relative } from 'path';

import {
  diagnosticText,
  effectiveLevel,
} from '../pipeline/manifest-diagnostics';
import { systemThemeValues } from '../pipeline/system-config';
import {
  DIAGNOSTICS_SCHEMA_VERSION,
  STYLE_METHODS,
  TOKENS_SCHEMA_VERSION,
} from './lint-files';
import { posixPath } from './prop-order';

import type {
  DiagnosticPolicy,
  ManifestDiagnostic,
} from '../pipeline/manifest-diagnostics';
import type { ProjectManifest } from '../pipeline/manifest-schema';
import type { ExtractFileFacts } from '../pipeline/source-ingestion';
import type { SystemConfig } from '../pipeline/system-config';
import type {
  DiagnosticsFile,
  StyleMethod,
  StyleSite,
  TokensFile,
} from './lint-files';

interface AnalysedFile {
  path: string;
  source: string;
  hash: string;
}

export interface LintInputs {
  rootDir: string;
  analysed: readonly AnalysedFile[];
  witnesses: ReadonlyMap<string, string>;
  adapted: ReadonlyMap<string, readonly string[]>;
}

function ownSources({
  analysed,
  adapted,
}: LintInputs): Map<string, AnalysedFile> {
  const adaptedPaths = new Set([...adapted.values()].flat());
  return new Map(
    analysed
      .filter(({ path }) => !adaptedPaths.has(path))
      .map((file) => [posixPath(file.path), file])
  );
}

function witnessHashes({
  rootDir,
  witnesses,
}: LintInputs): Record<string, string> {
  return Object.fromEntries(
    [...witnesses].map(([path, hash]) => [
      posixPath(relative(rootDir, path)),
      hash,
    ])
  );
}

export function buildDiagnosticsFile(
  inputs: LintInputs,
  diagnostics: readonly ManifestDiagnostic[],
  policy: Pick<DiagnosticPolicy, 'levels' | 'strict'>
): DiagnosticsFile {
  const sources = ownSources(inputs);
  const files: DiagnosticsFile['files'] = {};
  for (const diagnostic of diagnostics) {
    const { line, column } = diagnostic;
    if (line === undefined || column === undefined) continue;
    const file = posixPath(diagnostic.file);
    const source = sources.get(file);
    const level = effectiveLevel(diagnostic, policy);
    const message = diagnosticText(diagnostic);
    if (source === undefined || level === 'off' || message === null) continue;
    files[file] ??= { hash: source.hash, diagnostics: [] };
    files[file].diagnostics.push({
      line,
      column,
      level,
      code: diagnostic.code ?? null,
      message,
      value: diagnostic.value ?? null,
    });
  }
  return {
    schemaVersion: DIAGNOSTICS_SCHEMA_VERSION,
    witnesses: witnessHashes(inputs),
    files,
  };
}

function utf16Offsets(source: string): (byte: number) => number {
  if (Buffer.byteLength(source) === source.length) return (byte) => byte;
  const bytes = Buffer.from(source);
  return (byte) => bytes.subarray(0, byte).toString().length;
}

function invariantTokens(system: SystemConfig): TokensFile['scales'] {
  const raw = JSON.parse(system.scalesJson || '{}') as Record<
    string,
    string | number
  >;
  const { values, colorModes } = systemThemeValues(system);
  const scales: TokensFile['scales'] = {};
  for (const [path, css] of Object.entries(raw)) {
    const dot = path.indexOf('.');
    const scale = path.slice(0, dot);
    if (dot === -1 || scale === 'breakpoints') continue;
    const value = values[path] ?? String(css);
    const varies = (colorModes?.modes ?? []).some((mode) => {
      const moded = colorModes?.values[mode]?.[path];
      return moded !== undefined && moded !== value;
    });
    if (varies) continue;
    scales[scale] ??= {};
    scales[scale][path.slice(dot + 1)] = value;
  }
  return scales;
}

function scaledProps(
  system: SystemConfig,
  scales: TokensFile['scales']
): TokensFile['props'] {
  const config = JSON.parse(system.propConfigJson || '{}') as Record<
    string,
    { scale?: unknown }
  >;
  const props: TokensFile['props'] = {};
  for (const [name, { scale }] of Object.entries(config)) {
    if (typeof scale === 'string' && Object.hasOwn(scales, scale)) {
      props[name] = scale;
    }
  }
  return props;
}

export function buildTokensFile(
  inputs: LintInputs,
  manifest: ProjectManifest,
  fileFacts: Readonly<Record<string, ExtractFileFacts>>,
  system: SystemConfig
): TokensFile {
  const scales = invariantTokens(system);
  const files: TokensFile['files'] = {};
  for (const [file, { source, hash, path }] of ownSources(inputs)) {
    const at = utf16Offsets(source);
    const styles: StyleSite[] = [];
    for (const { descriptor } of fileFacts[path]?.chains ?? []) {
      for (const { method, argSpan, secondArgSpan } of descriptor.stages) {
        const span = method === 'compound' ? secondArgSpan : argSpan;
        if (!STYLE_METHODS.has(method) || span === null) continue;
        styles.push({ method: method as StyleMethod, start: at(span[0]) });
      }
    }
    const tags: Record<string, string[]> = {};
    for (const [tag, id] of Object.entries(
      manifest.tag_components?.[path] ?? {}
    )) {
      const names = (manifest.components[id]?.authoring_order ?? [])
        .filter((prop) => prop.stage === 'system')
        .map((prop) => prop.name);
      if (names.length > 0) tags[tag] = names;
    }
    if (styles.length > 0 || Object.keys(tags).length > 0) {
      files[file] = { hash, styles, tags };
    }
  }
  return {
    schemaVersion: TOKENS_SCHEMA_VERSION,
    witnesses: witnessHashes(inputs),
    scales,
    props: scaledProps(system, scales),
    files,
  };
}
