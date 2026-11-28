import { existsSync, readFileSync } from 'fs';
import { dirname, isAbsolute, join, resolve } from 'path';

import { requireAnchoredAt } from './resolve-asset';

import type { PathAliasPair } from './path-aliases';

function stripJsonc(text: string): string {
  let out = '';
  let inString = false;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inLine) {
      if (ch === '\n') {
        inLine = false;
        out += ch;
      }
      continue;
    }
    if (inBlock) {
      if (ch === '*' && next === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += next ?? '';
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLine = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlock = true;
      i++;
      continue;
    }
    out += ch;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | JsonBlock;

export interface JsonBlock {
  readonly [key: string]: JsonValue;
}

export function isJsonBlock(value: JsonValue | undefined): value is JsonBlock {
  return (
    Object(value) === value &&
    Object.prototype.toString.call(value) === '[object Object]'
  );
}

function isJsonKeyed(
  value: JsonValue | undefined
): value is JsonBlock | readonly JsonValue[] {
  return Object(value) === value;
}

export function isJsonString(value: JsonValue | undefined): value is string {
  return typeof value === 'string';
}

interface TsconfigNode {
  dir: string;
  baseUrl: string | null;
  paths: ReadonlyMap<string, string> | null;
  extends: readonly string[];
}

function decodePaths(
  value: JsonValue | undefined
): ReadonlyMap<string, string> | null {
  if (!isJsonKeyed(value)) return null;
  const decoded = new Map<string, string>();
  for (const [pattern, targets] of Object.entries(value)) {
    const [first] = Array.isArray(targets) ? targets : [];
    if (isJsonString(first)) decoded.set(pattern, first);
  }
  return decoded;
}

function decodeExtends(value: JsonValue | undefined): readonly string[] {
  return (Array.isArray(value) ? value : [value]).filter(isJsonString);
}

function readConfig(path: string): TsconfigNode | null {
  let raw: string;
  try {
    raw = readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(stripJsonc(raw));
  } catch {
    return null;
  }
  const root: JsonBlock = isJsonBlock(parsed) ? parsed : {};
  const compilerOptions: JsonBlock = isJsonBlock(root.compilerOptions)
    ? root.compilerOptions
    : {};
  return {
    dir: dirname(path),
    baseUrl: isJsonString(compilerOptions.baseUrl)
      ? compilerOptions.baseUrl
      : null,
    paths: decodePaths(compilerOptions.paths),
    extends: decodeExtends(root.extends),
  };
}

function extendsCandidates(specifier: string, fromDir: string): string[] {
  if (specifier.startsWith('.') || isAbsolute(specifier)) {
    const base = resolve(fromDir, specifier);
    return [base, `${base}.json`, join(base, 'tsconfig.json')];
  }
  const target = specifier.endsWith('.json')
    ? specifier
    : `${specifier}/tsconfig.json`;
  const candidates: string[] = [];
  for (let dir = resolve(fromDir); ; dir = dirname(dir)) {
    candidates.push(join(dir, 'node_modules', target));
    if (dirname(dir) === dir) return candidates;
  }
}

function resolveExtendsTarget(
  specifier: string,
  fromDir: string
): string | null {
  if (specifier.startsWith('.') || isAbsolute(specifier)) {
    return (
      extendsCandidates(specifier, fromDir).find((candidate) =>
        existsSync(candidate)
      ) ?? null
    );
  }
  const anchored = requireAnchoredAt(fromDir);
  try {
    return anchored.resolve(
      specifier.endsWith('.json') ? specifier : `${specifier}/tsconfig.json`
    );
  } catch {
    try {
      return anchored.resolve(specifier);
    } catch {
      return null;
    }
  }
}

function loadChain(
  entryPath: string,
  visited = new Set<string>(),
  absent = new Set<string>()
): TsconfigNode[] {
  const chain: TsconfigNode[] = [];
  const queue: string[] = [entryPath];

  while (queue.length > 0) {
    const path = queue.shift()!;
    const key = resolve(path);
    if (visited.has(key)) continue;
    visited.add(key);

    const node = readConfig(key);
    if (!node) continue;
    chain.push(node);

    for (const parent of node.extends) {
      const resolved = resolveExtendsTarget(parent, node.dir);
      if (resolved) queue.push(resolved);
      else {
        for (const candidate of extendsCandidates(parent, node.dir)) {
          absent.add(candidate);
        }
      }
    }
  }
  return chain;
}

export function tsconfigChainPaths(rootDir: string): string[] {
  const visited = new Set<string>();
  const absent = new Set<string>();
  loadChain(join(rootDir, 'tsconfig.json'), visited, absent);
  return [...visited, ...absent];
}

export function readTsconfigAliasPairs(rootDir: string): PathAliasPair[] {
  const chain = loadChain(join(rootDir, 'tsconfig.json'));
  if (chain.length === 0) return [];

  const pathsOwner = chain.find((node) => node.paths !== null);
  const paths = pathsOwner?.paths ?? null;
  if (pathsOwner === undefined || paths === null) return [];

  const baseOwner = chain.find((node) => node.baseUrl !== null);
  const baseUrl = baseOwner?.baseUrl ?? null;
  const base =
    baseOwner !== undefined && baseUrl !== null
      ? resolve(baseOwner.dir, baseUrl)
      : pathsOwner.dir;

  const pairs: PathAliasPair[] = [];
  for (const [pattern, target] of paths) {
    const patternStars = pattern.split('*').length - 1;
    const targetStars = target.split('*').length - 1;
    if (pattern === '*' || patternStars > 1 || targetStars > 1) continue;

    if (pattern.endsWith('/*')) {
      if (!target.endsWith('/*')) continue;
      pairs.push({
        pattern: pattern.slice(0, -2),
        target: resolve(base, target.slice(0, -2)),
        kind: 'prefix',
      });
      continue;
    }
    if (patternStars > 0 || targetStars > 0) continue;

    pairs.push({
      pattern,
      target: resolve(base, target),
      kind: 'exact',
    });
  }
  return pairs;
}
