import { readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';

import {
  contentHash,
  fileTextOrNull,
  firstChangedFile,
} from '../pipeline/content-hash';
import { posixPath } from '../session/prop-order';
import { lintFilePath } from '../session/session-paths';

import type { Context, ESTree } from '@oxlint/plugins';

const RECHECK_MS = 1000;

const SETTLE_READS = 5;
const SETTLE_MS = 5;
const settleClock = new Int32Array(new SharedArrayBuffer(4));

export type Edit = [range: [number, number], text: string];

interface FixBaseline {
  recorded: string;
  original: string;
  fixes: Map<string, Edit>;
  accepted: Set<string>;
  rejected: string | null;
}

const fixBaselines = new Map<string, FixBaseline>();

export const sourceText = (context: Context): string =>
  (context.sourceCode.hasBOM ? '﻿' : '') + context.sourceCode.text;

export const lintedPath = (context: Context): string =>
  resolve(context.cwd, context.filename);

export function baselineOf(
  path: string,
  recorded: string
): FixBaseline | undefined {
  const baseline = fixBaselines.get(path);
  return baseline?.recorded === recorded ? baseline : undefined;
}

export function isOwnFix(
  baseline: FixBaseline,
  text: string,
  hash: string
): boolean {
  const { original, fixes, accepted } = baseline;
  if (accepted.has(hash)) return true;
  const bounds = new Set([0, original.length]);
  const fixedFrom = new Map<number, Edit[]>();
  for (const edit of fixes.values()) {
    const [[start, end]] = edit;
    bounds.add(start).add(end);
    fixedFrom.set(start, [...(fixedFrom.get(start) ?? []), edit]);
  }
  const points = [...bounds].sort((a, b) => a - b);
  const reached = new Map<number, Set<number>>([[0, new Set([0])]]);
  const reach = (at: number, cursor: number): void => {
    reached.set(at, (reached.get(at) ?? new Set()).add(cursor));
  };
  for (const [index, at] of points.entries()) {
    const next = points[index + 1];
    const kept = next === undefined ? null : original.slice(at, next);
    for (const cursor of reached.get(at) ?? []) {
      if (kept !== null && text.startsWith(kept, cursor)) {
        reach(next, cursor + kept.length);
      }
      for (const [[, end], replacement] of fixedFrom.get(at) ?? []) {
        if (text.startsWith(replacement, cursor)) {
          reach(end, cursor + replacement.length);
        }
      }
    }
  }
  if (!reached.get(original.length)?.has(text.length)) return false;
  accepted.add(hash);
  return true;
}

export function diskMatchesRecorded(
  path: string,
  recorded: string,
  actual: string
): boolean {
  if (actual === recorded) return true;
  const baseline = baselineOf(path, recorded);
  if (baseline === undefined || actual === baseline.rejected) return false;
  if (baseline.accepted.has(actual)) return true;
  for (let read = 1; ; read++) {
    const text = fileTextOrNull(path) ?? '';
    const hash = contentHash(text);
    if (isOwnFix(baseline, text, hash)) return true;
    if (read === SETTLE_READS) {
      baseline.rejected = hash;
      return false;
    }
    Atomics.wait(settleClock, 0, 0, SETTLE_MS);
  }
}

export function keepFixes(
  recorded: string,
  fixes: readonly Edit[],
  context: Context
): void {
  const path = lintedPath(context);
  let baseline = baselineOf(path, recorded);
  if (baseline === undefined) {
    baseline = {
      recorded,
      original: sourceText(context),
      fixes: new Map(),
      accepted: new Set(),
      rejected: null,
    };
    fixBaselines.set(path, baseline);
  }
  baseline.rejected = null;
  const shift = context.sourceCode.hasBOM ? 1 : 0;
  for (const [[start, end], replacement] of fixes) {
    const range: [number, number] = [start + shift, end + shift];
    baseline.fixes.set(`${range}:${replacement}`, [range, replacement]);
  }
}

interface LocatedArtifact {
  path: string | null;
  checkedAt: number;
}

const locatedArtifacts = new Map<string, LocatedArtifact>();

export function locateArtifact(
  directory: string,
  name: string,
  now: number
): string | null {
  const key = `${name}\0${directory}`;
  const known = locatedArtifacts.get(key);
  if (known !== undefined && now - known.checkedAt < RECHECK_MS) {
    return known.path;
  }
  const candidate = lintFilePath(directory, name);
  const parent = dirname(directory);
  let found: string | null;
  try {
    statSync(candidate);
    found = candidate;
  } catch {
    found = parent === directory ? null : locateArtifact(parent, name, now);
  }
  locatedArtifacts.set(key, { path: found, checkedAt: now });
  return found;
}

interface CachedArtifact {
  version: string;
  file: unknown;
  checkedAt: number;
  read: unknown;
}

const cachedArtifacts = new Map<string, CachedArtifact>();

export function loadArtifact<File, Read>(
  path: string,
  now: number,
  parse: (path: string) => File,
  check: (file: File) => Read
): Read {
  let version: string;
  try {
    const stats = statSync(path);
    version = `${stats.mtimeMs}:${stats.size}`;
  } catch {
    version = 'absent';
  }
  const cached = cachedArtifacts.get(path);
  if (cached?.version === version && now - cached.checkedAt < RECHECK_MS) {
    return cached.read as Read;
  }
  const file =
    cached?.version === version ? (cached.file as File) : parse(path);
  const read = check(file);
  cachedArtifacts.set(path, { version, file, checkedAt: now, read });
  return read;
}

export const artifactRoot = (path: string): string => dirname(dirname(path));

interface WitnessedFile {
  schemaVersion: number;
  witnesses: Record<string, string>;
  files: Record<string, { hash: string }>;
}

export function freshEntry<File extends WitnessedFile>(
  context: Context,
  name: string,
  schemaVersion: number,
  decode: (text: string) => File | null
): { file: File; entry: File['files'][string] } | null {
  const now = Date.now();
  const linted = lintedPath(context);
  const path = locateArtifact(dirname(linted), name, now);
  if (path === null) return null;
  const root = artifactRoot(path);
  const file = loadArtifact(
    path,
    now,
    (at) => {
      let text: string;
      try {
        text = readFileSync(at, 'utf-8');
      } catch {
        return null;
      }
      const decoded = decode(text);
      return decoded?.schemaVersion === schemaVersion ? decoded : null;
    },
    (decoded) =>
      decoded !== null &&
      firstChangedFile(
        Object.entries(decoded.witnesses).map(([recorded, hash]) => [
          join(root, recorded),
          hash,
        ])
      ) === undefined
        ? decoded
        : null
  );
  const entry = file?.files[posixPath(relative(root, linted))] as
    | File['files'][string]
    | undefined;
  if (file === null || entry === undefined) return null;
  return contentHash(sourceText(context)) === entry.hash
    ? { file, entry }
    : null;
}

export function tagText(name: ESTree.JSXElementName): string | null {
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXNamespacedName') return null;
  const object = tagText(name.object);
  return object === null ? null : `${object}.${name.property.name}`;
}

export function attributeName(
  attribute: ESTree.JSXAttributeItem
): string | null {
  return attribute.type === 'JSXAttribute' &&
    attribute.name.type === 'JSXIdentifier'
    ? attribute.name.name
    : null;
}
