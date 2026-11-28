import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { formatted } from './css-keywords.ts';

import type {
  CompatData,
  CompatStatement,
  Identifier,
  SupportStatement,
} from '@mdn/browser-compat-data/types';

const ROOT = join(import.meta.dirname, '../../..');

const SUPPORT_FILE = join(
  ROOT,
  'packages/extract/pipeline/css-support-table.ts'
);

const BROWSERS = [
  'chrome',
  'chrome_android',
  'edge',
  'firefox',
  'firefox_android',
  'safari',
  'safari_ios',
] as const;

const NOT_FUNCTION_GROUPS = new Set([
  'corner-shape-value',
  'global_keywords',
  'length',
  'url',
]);

type Browser = (typeof BROWSERS)[number];

const RELEASED = new Set(['current', 'esr', 'retired']);

interface WebFeature {
  kind: string;
  name: string;
  compat_features?: string[];
}

interface Specification {
  functions: { name: string }[];
  types: { name: string }[];
}

type Entry = { feature: string; support: Partial<Record<Browser, string>> };

function readJson<T>(specifier: string): T {
  return JSON.parse(
    readFileSync(new URL(import.meta.resolve(specifier)), 'utf8')
  );
}

function compareVersions(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true });
}

function releasedVersion(
  bcd: CompatData,
  browser: Browser,
  raw: string | false | undefined
): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const written = raw.replace(/^≤/, '');
  return RELEASED.has(bcd.browsers[browser].releases[written]?.status ?? '')
    ? written
    : undefined;
}

function shippedSince(
  bcd: CompatData,
  browser: Browser,
  statements: SupportStatement | undefined
): string | undefined {
  const spans = [statements ?? []].flat().flatMap((statement) => {
    if (statement.prefix || statement.alternative_name || statement.flags) {
      return [];
    }
    const added = releasedVersion(bcd, browser, statement.version_added);
    if (added === undefined) return [];
    const removed = releasedVersion(bcd, browser, statement.version_removed);
    return [{ added, removed }];
  });
  let since = spans
    .filter(({ removed }) => removed === undefined)
    .map(({ added }) => added)
    .sort(compareVersions)[0];
  if (since === undefined) return undefined;
  for (let extended = true; extended;) {
    extended = false;
    for (const { added, removed } of spans) {
      if (
        compareVersions(added, since) < 0 &&
        (removed === undefined || compareVersions(removed, since) >= 0)
      ) {
        since = added;
        extended = true;
      }
    }
  }
  return since;
}

function keySupport(
  bcd: CompatData,
  key: string
): Entry['support'] | undefined {
  const path = key.split('.');
  const support: Entry['support'] = {};
  let node: Identifier | undefined = bcd.css;
  const chain: CompatStatement[] = [];
  for (const part of path.slice(1)) {
    node = node[part];
    if (node === undefined) return undefined;
    if (node.__compat) chain.push(node.__compat);
  }
  for (const browser of BROWSERS) {
    const versions = chain.map((compat) =>
      shippedSince(bcd, browser, compat.support[browser])
    );
    if (versions.includes(undefined)) continue;
    support[browser] = (versions as string[]).sort(compareVersions).at(-1);
  }
  return support;
}

function compatEntries(): Map<string, Entry> {
  const { features } = readJson<{ features: Record<string, WebFeature> }>(
    'web-features/data.json'
  );
  const bcd = readJson<CompatData>('@mdn/browser-compat-data');
  const entries = new Map<string, Entry>();
  for (const [feature, record] of Object.entries(features)) {
    if (record.kind !== 'feature') continue;
    for (const key of record.compat_features ?? []) {
      if (!key.startsWith('css.')) continue;
      const support = keySupport(bcd, key);
      if (support === undefined) {
        throw new Error(
          `css-support: ${key} is missing from browser-compat-data`
        );
      }
      entries.set(key, { feature, support });
    }
  }
  return entries;
}

function row(entry: Entry): string {
  return [entry.feature, ...BROWSERS.map((b) => entry.support[b] ?? '-')].join(
    ' '
  );
}

function widest(entries: Entry[]): Entry {
  const support: Entry['support'] = {};
  for (const browser of BROWSERS) {
    const versions = entries
      .map((entry) => entry.support[browser])
      .filter((v): v is string => v !== undefined);
    if (versions.length === 0) continue;
    support[browser] = versions.sort(compareVersions)[0];
  }
  return { feature: entries[0]!.feature, support };
}

function sorted(record: Map<string, string>, separator: string): string[] {
  return [...record]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}${separator}${value}`);
}

function deriveCssSupport() {
  const entries = compatEntries();
  const properties = new Map<string, string>();
  const atRules = new Map<string, string>();
  const functions = new Map<string, string>();
  for (const [key, entry] of entries) {
    const path = key.split('.');
    if (path.length !== 3) continue;
    if (path[1] === 'properties') properties.set(path[2]!, row(entry));
    if (path[1] === 'at-rules') atRules.set(path[2]!, row(entry));
  }
  const css = readJson<Specification>('@webref/css/css.json');
  const typeNames = new Set(css.types.map((type) => type.name));
  for (const { name } of css.functions) {
    const fn = name.replace(/\(\)$/, '');
    if (fn.startsWith('-')) continue;
    const candidates = [...entries].filter(([key]) => {
      const path = key.split('.');
      return (
        path[1] === 'types' &&
        path.at(-1) === fn &&
        (path.length === 3 ||
          (path.length === 4 && !NOT_FUNCTION_GROUPS.has(path[2]!)))
      );
    });
    const grouped = candidates.filter(([key]) => key.split('.').length === 4);
    const chosen =
      typeNames.has(fn) || grouped.length > 0 ? grouped : candidates;
    if (chosen.length === 0) continue;
    functions.set(fn.toLowerCase(), row(widest(chosen.map(([, e]) => e))));
  }
  const { features } = readJson<{ features: Record<string, WebFeature> }>(
    'web-features/data.json'
  );
  const used = new Set(
    [...properties.values(), ...atRules.values(), ...functions.values()].map(
      (value) => value.split(' ')[0]!
    )
  );
  return {
    browsers: [...BROWSERS],
    features: sorted(
      new Map([...used].map((id) => [id, features[id]!.name] as const)),
      '='
    ),
    properties: sorted(properties, ' '),
    atRules: sorted(atRules, ' '),
    functions: sorted(functions, ' '),
  };
}

function renderCssSupport(): string {
  const table = deriveCssSupport();
  return formatted(
    SUPPORT_FILE,
    `export const CSS_SUPPORT = ${JSON.stringify(table)} as const;\n`
  );
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const rendered = renderCssSupport();
  if (process.argv.includes('--check')) {
    if (readFileSync(SUPPORT_FILE, 'utf8') !== rendered) {
      // oxlint-disable-next-line no-console
      console.error(
        `css-support: stale ${SUPPORT_FILE}; run node packages/extract/scripts/css-support.ts --write`
      );
      process.exit(1);
    }
  } else if (process.argv.includes('--write')) {
    writeFileSync(SUPPORT_FILE, rendered);
  }
}
