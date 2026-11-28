import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { EnvironmentFailure, ExtractionFailure, UsageFailure } from './build';

import type { ResolvedCliConfig } from './config';
import type { JsonBlock, JsonValue } from '@animus-ui/extract/pipeline';

interface BuiltTheme {
  serialize(): object;
}

interface DtcgModule {
  toDTCG(theme: BuiltTheme): JsonBlock;
  fromDTCG(
    document: JsonBlock,
    options: { sources: Record<string, JsonBlock> }
  ): { build(): object };
}

interface PackageManifest {
  exports?: { './dtcg'?: { import?: string; default?: string } };
}

const messageOf = <Thrown>(error: Thrown): string =>
  error instanceof Error ? error.message : String(error);

const isObject = <Value>(value: Value): value is Value & object =>
  typeof value === 'object' && value !== null;

const isJsonBlock = (value: JsonValue): value is JsonBlock =>
  isObject(value) && !Array.isArray(value);

function packageDir(name: string, from: string): string | null {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) {
      return realpathSync(candidate);
    }
    if (dirname(dir) === dir) return null;
  }
}

async function loadDtcg(from: string): Promise<DtcgModule> {
  const throughReact = (): string | null => {
    const react = packageDir('@animus-ui/react', from);
    return react === null ? null : packageDir('@animus-ui/core', react);
  };
  const core = packageDir('@animus-ui/core', from) ?? throughReact();
  if (core === null) {
    throw new EnvironmentFailure(
      `@animus-ui/core could not be found from ${from}; the tokens commands use the project's own install`
    );
  }
  const manifest = JSON.parse(
    readFileSync(join(core, 'package.json'), 'utf8')
  ) as PackageManifest;
  const entry =
    manifest.exports?.['./dtcg']?.import ??
    manifest.exports?.['./dtcg']?.default;
  if (entry === undefined) {
    throw new EnvironmentFailure(
      `the @animus-ui/core at ${core} has no ./dtcg entry; upgrade it to a release with DTCG support`
    );
  }
  return (await import(pathToFileURL(join(core, entry)).href)) as DtcgModule;
}

function isBuiltTheme<Value>(value: Value): value is Value & BuiltTheme {
  return (
    isObject(value) &&
    typeof (value as Value & Partial<BuiltTheme>).serialize === 'function'
  );
}

async function loadTheme(system: string): Promise<BuiltTheme> {
  let namespace: { theme?: object; tokens?: object };
  try {
    namespace = await import(pathToFileURL(system).href);
  } catch (error) {
    const code = isObject(error) && 'code' in error ? error.code : undefined;
    throw new EnvironmentFailure(
      `${system} could not be evaluated in Node to read its theme: ${messageOf(error)}` +
        (code === 'ERR_UNKNOWN_FILE_EXTENSION'
          ? ' (a TypeScript system needs a Node with type stripping, 22.18 or >= 23.6)'
          : '')
    );
  }
  const theme = [namespace.theme, namespace.tokens].find(isBuiltTheme);
  if (theme === undefined) {
    throw new ExtractionFailure(
      `${system} exports no built theme as 'theme' or 'tokens'`
    );
  }
  return theme;
}

export async function exportTokens(config: ResolvedCliConfig): Promise<string> {
  const system = resolve(config.root, config.options.system);
  const theme = await loadTheme(system);
  const { toDTCG } = await loadDtcg(dirname(system));
  try {
    return `${JSON.stringify(toDTCG(theme), null, 2)}\n`;
  } catch (error) {
    throw new ExtractionFailure(messageOf(error));
  }
}

function fileReferences(node: JsonValue, refs: Set<string>): Set<string> {
  if (Array.isArray(node)) {
    for (const item of node) fileReferences(item, refs);
  } else if (isJsonBlock(node)) {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') {
        if (!value.startsWith('#')) refs.add(value);
      } else {
        fileReferences(value, refs);
      }
    }
  }
  return refs;
}

function readDocument(path: string): JsonBlock {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new UsageFailure(`${path} could not be read: ${messageOf(error)}`);
  }
  let document: JsonValue;
  try {
    document = JSON.parse(text) as JsonValue;
  } catch (error) {
    throw new ExtractionFailure(`${path} is not JSON: ${messageOf(error)}`);
  }
  if (!isJsonBlock(document)) {
    throw new ExtractionFailure(`${path} is not a DTCG document object`);
  }
  return document;
}

export async function checkTokens(path: string): Promise<void> {
  const document = readDocument(path);
  const sources: Record<string, JsonBlock> = {};
  for (const ref of fileReferences(document, new Set())) {
    sources[ref] = readDocument(resolve(dirname(path), ref));
  }
  const { fromDTCG } = await loadDtcg(dirname(path)).catch(() =>
    loadDtcg(process.cwd())
  );
  try {
    fromDTCG(document, { sources }).build();
  } catch (error) {
    throw new ExtractionFailure(messageOf(error));
  }
}
