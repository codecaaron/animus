import { relative, resolve } from 'path';

import { fileHashOrEmpty } from '../pipeline/content-hash';
import {
  diagnosticText,
  effectiveLevel,
} from '../pipeline/manifest-diagnostics';
import { systemThemeValues } from '../pipeline/system-config';
import {
  DIAGNOSTICS_SCHEMA_VERSION,
  STYLE_METHODS,
  TOKENS_SCHEMA_VERSION,
  UNUSED_KINDS,
  UNUSED_SCHEMA_VERSION,
} from './lint-files';
import { posixPath } from './prop-order';

import type {
  DiagnosticPolicy,
  ManifestDiagnostic,
} from '../pipeline/manifest-diagnostics';
import type {
  ManifestEliminatedDetail,
  ProjectManifest,
} from '../pipeline/manifest-schema';
import type { ExtractFileFacts } from '../pipeline/source-ingestion';
import type { SystemConfig } from '../pipeline/system-config';
import type {
  DiagnosticsFile,
  StyleMethod,
  StyleSite,
  TokensFile,
  UnusedDefinition,
  UnusedFile,
  UnusedKind,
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

function unusedMessage(
  kind: UnusedKind,
  detail: ManifestEliminatedDetail,
  components: readonly string[]
): string {
  const owners = components
    .map((id) => id.slice(id.lastIndexOf('::') + 2))
    .join(', ');
  const dropped = `so the production build drops its CSS (${owners})`;
  if (kind === 'variant') {
    return `Variant option '${detail.name}' of '${detail.prop}' is never rendered, ${dropped}.`;
  }
  if (kind === 'state') {
    return `State '${detail.name}' is never set, ${dropped}.`;
  }
  const needs = /needs (.*), which no render carries$/.exec(detail.reason)?.[1];
  return `This compound needs ${needs ?? 'a variant option'}, which no render passes, ${dropped}.`;
}

export function buildUnusedFile(
  inputs: LintInputs,
  manifest: ProjectManifest
): UnusedFile {
  const sources = ownSources(inputs);
  const found = new Map<string, [string, string, UnusedDefinition]>();
  for (const detail of manifest.report.eliminated_details) {
    const kind = UNUSED_KINDS.find((known) => known === detail.kind);
    const { at, name, file } = detail;
    if (kind === undefined || detail.kept_elsewhere || name === null) continue;
    if (at?.line === undefined || at.column === undefined || file === null) {
      continue;
    }
    const path = posixPath(at.file);
    const source = sources.get(path);
    if (source === undefined) continue;
    const { line, column } = at;
    const key = [
      path,
      line,
      column,
      kind,
      detail.prop,
      kind === 'compound' ? '' : name,
    ].join('\0');
    const component = `${posixPath(file)}::${detail.component}`;
    const known = found.get(key)?.[2];
    if (known !== undefined) {
      if (!known.components.includes(component)) {
        known.components.push(component);
      }
      known.message = unusedMessage(kind, detail, known.components);
      continue;
    }
    found.set(key, [
      path,
      source.hash,
      {
        line,
        column,
        kind,
        prop: detail.prop,
        name,
        components: [component],
        message: unusedMessage(kind, detail, [component]),
      },
    ]);
  }
  const files: UnusedFile['files'] = {};
  for (const [path, hash, definition] of found.values()) {
    files[path] ??= { hash, unused: [] };
    files[path].unused.push(definition);
  }
  const analysed = Object.fromEntries(
    [...sources].map(([path, { hash }]) => [path, hash])
  );
  const originals = Object.fromEntries(
    [...inputs.adapted.keys()].map((original) => {
      const path = resolve(inputs.rootDir, original);
      return [posixPath(relative(inputs.rootDir, path)), fileHashOrEmpty(path)];
    })
  );
  return {
    schemaVersion: UNUSED_SCHEMA_VERSION,
    witnesses: { ...witnessHashes(inputs), ...analysed, ...originals },
    files,
  };
}
