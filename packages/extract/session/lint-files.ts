import { decodeTextRecord, isCount, isObject, isText } from './prop-order';

import type { JsonValue } from './prop-order';

export const DIAGNOSTICS_SCHEMA_VERSION = 1;

export const TOKENS_SCHEMA_VERSION = 1;

export const UNUSED_SCHEMA_VERSION = 1;

export type LintLevel = 'error' | 'warn' | 'info';

export interface LintDiagnostic {
  line: number;
  column: number;
  level: LintLevel;
  code: string | null;
  message: string;
  value: string | null;
}

export interface DiagnosticsFile {
  schemaVersion: number;
  witnesses: Record<string, string>;
  files: Record<string, { hash: string; diagnostics: LintDiagnostic[] }>;
}

export type StyleMethod = 'styles' | 'variant' | 'states' | 'compound';

export interface StyleSite {
  method: StyleMethod;
  start: number;
}

export const STYLE_METHODS: ReadonlySet<string> = new Set<StyleMethod>([
  'styles',
  'variant',
  'states',
  'compound',
]);

export interface TokensFile {
  schemaVersion: number;
  witnesses: Record<string, string>;
  scales: Record<string, Record<string, string>>;
  props: Record<string, string>;
  files: Record<
    string,
    { hash: string; styles: StyleSite[]; tags: Record<string, string[]> }
  >;
}

export type UnusedKind = 'variant' | 'state' | 'compound';

export const UNUSED_KINDS: readonly UnusedKind[] = [
  'variant',
  'state',
  'compound',
];

export interface UnusedDefinition {
  line: number;
  column: number;
  kind: UnusedKind;
  prop: string | null;
  name: string;
  components: string[];
  message: string;
}

export interface UnusedFile {
  schemaVersion: number;
  witnesses: Record<string, string>;
  files: Record<string, { hash: string; unused: UnusedDefinition[] }>;
}

function parseObject(text: string): { [key: string]: JsonValue } | null {
  try {
    const value = JSON.parse(text) as JsonValue;
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function decodeRecords<Entry>(
  value: JsonValue | undefined,
  decode: (entry: JsonValue) => Entry | null
): Record<string, Entry> | null {
  if (!isObject(value)) return null;
  const record: Record<string, Entry> = {};
  for (const [key, entry] of Object.entries(value)) {
    const decoded = decode(entry);
    if (decoded === null) return null;
    record[key] = decoded;
  }
  return record;
}

function decodeList<Entry>(
  value: JsonValue | undefined,
  decode: (entry: JsonValue) => Entry | null
): Entry[] | null {
  if (!Array.isArray(value)) return null;
  const list = value.map(decode);
  return list.includes(null) ? null : (list as Entry[]);
}

const LEVELS: readonly LintLevel[] = ['error', 'warn', 'info'];

function decodeDiagnostic(value: JsonValue): LintDiagnostic | null {
  if (!isObject(value)) return null;
  const { line, column, code, message } = value;
  const level = LEVELS.find((known) => known === value.level);
  const text = value.value;
  if (
    !isCount(line) ||
    !isCount(column) ||
    !isText(message) ||
    level === undefined ||
    !(code === null || isText(code)) ||
    !(text === null || isText(text))
  ) {
    return null;
  }
  return { line, column, level, code, message, value: text };
}

export function decodeDiagnosticsFile(text: string): DiagnosticsFile | null {
  const value = parseObject(text);
  if (value === null || !isCount(value.schemaVersion)) return null;
  const witnesses = decodeTextRecord(value.witnesses);
  const files = decodeRecords(value.files, (entry) => {
    if (!isObject(entry) || !isText(entry.hash)) return null;
    const diagnostics = decodeList(entry.diagnostics, decodeDiagnostic);
    return diagnostics && { hash: entry.hash, diagnostics };
  });
  if (witnesses === null || files === null) return null;
  return { schemaVersion: value.schemaVersion, witnesses, files };
}

function decodeSite(value: JsonValue): StyleSite | null {
  if (!isObject(value) || !isCount(value.start)) return null;
  const method = value.method;
  return isText(method) && STYLE_METHODS.has(method)
    ? { method: method as StyleMethod, start: value.start }
    : null;
}

const decodeNames = (value: JsonValue): string[] | null =>
  decodeList(value, (name) => (isText(name) ? name : null));

export function decodeTokensFile(text: string): TokensFile | null {
  const value = parseObject(text);
  if (value === null || !isCount(value.schemaVersion)) return null;
  const witnesses = decodeTextRecord(value.witnesses);
  const scales = decodeRecords(value.scales, (scale) =>
    decodeTextRecord(scale)
  );
  const props = decodeTextRecord(value.props);
  const files = decodeRecords(value.files, (entry) => {
    if (!isObject(entry) || !isText(entry.hash)) return null;
    const styles = decodeList(entry.styles, decodeSite);
    const tags = decodeRecords(entry.tags, decodeNames);
    return styles && tags && { hash: entry.hash, styles, tags };
  });
  if (witnesses === null || scales === null || props === null) return null;
  if (files === null) return null;
  return {
    schemaVersion: value.schemaVersion,
    witnesses,
    scales,
    props,
    files,
  };
}

function decodeUnused(value: JsonValue): UnusedDefinition | null {
  if (!isObject(value)) return null;
  const { line, column, prop, name, message } = value;
  const kind = UNUSED_KINDS.find((known) => known === value.kind);
  const components = decodeNames(value.components ?? null);
  if (
    !isCount(line) ||
    !isCount(column) ||
    kind === undefined ||
    !(prop === null || isText(prop)) ||
    !isText(name) ||
    !isText(message) ||
    components === null
  ) {
    return null;
  }
  return { line, column, kind, prop, name, components, message };
}

export function decodeUnusedFile(text: string): UnusedFile | null {
  const value = parseObject(text);
  if (value === null || !isCount(value.schemaVersion)) return null;
  const witnesses = decodeTextRecord(value.witnesses);
  const files = decodeRecords(value.files, (entry) => {
    if (!isObject(entry) || !isText(entry.hash)) return null;
    const unused = decodeList(entry.unused, decodeUnused);
    return unused && { hash: entry.hash, unused };
  });
  if (witnesses === null || files === null) return null;
  return { schemaVersion: value.schemaVersion, witnesses, files };
}
