import { createHash } from 'node:crypto';

import { AssertionError } from './assert-css';

import type { JsonObject } from './json';

const DEFAULT_MARKER = 'data-animus-bootstrap';

const FETCHED_STYLESHEET_REFERENCES: readonly RegExp[] = [
  /<link\b[^>]*\brel\s*=\s*["']?stylesheet\b/i,
  /<link\b[^>]*\bas\s*=\s*["']?style\b/i,
];
const STYLESHEET_REFERENCES: readonly RegExp[] = [
  ...FETCHED_STYLESHEET_REFERENCES,
  /<style\b/i,
];

interface HeadSlice {
  html: string;
  offset: number;
}

function headOf(html: string): HeadSlice {
  const open = html.search(/<head\b[^>]*>/i);
  if (open === -1) return { html, offset: 0 };
  const start = html.indexOf('>', open) + 1;
  const end = html.search(/<\/head\s*>/i);
  return {
    html: html.slice(start, end === -1 ? undefined : end),
    offset: start,
  };
}

type StylesheetReference = {
  pattern: string;
  index: number;
};

function firstStylesheetReference(
  head: HeadSlice,
  assertion: string,
  details: JsonObject = {},
  patterns: readonly RegExp[] = STYLESHEET_REFERENCES
): StylesheetReference & { references: StylesheetReference[] } {
  const references = patterns
    .map((pattern) => {
      const found = head.html.match(pattern);
      return { pattern: pattern.source, index: found?.index ?? -1 };
    })
    .filter((reference) => reference.index !== -1);
  if (references.length === 0) {
    throw new AssertionError(
      `${assertion}: no stylesheet reference found in <head> — the ordering contract cannot be witnessed against an empty set`,
      details
    );
  }
  const first = references.reduce((a, b) => (a.index <= b.index ? a : b));
  return { ...first, references };
}

function scriptRe(marker: string): RegExp {
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    `<script\\b[^>]*\\b${escaped}\\b[^>]*>([\\s\\S]*?)<\\/script>`,
    'i'
  );
}

export interface BootstrapScriptConfig {
  marker?: string;
  code?: string;
  cspHash?: string;
}

export function assertBootstrapScriptFirst(
  html: string,
  config?: BootstrapScriptConfig
): void {
  const marker = config?.marker ?? DEFAULT_MARKER;
  const head = headOf(html);

  const match = head.html.match(scriptRe(marker));
  if (!match || match.index === undefined) {
    throw new AssertionError(
      `assertBootstrapScriptFirst: no <script ${marker}> found in <head>`,
      { marker, headLength: head.html.length }
    );
  }
  const scriptIndex = match.index;

  const { references, ...first } = firstStylesheetReference(
    head,
    'assertBootstrapScriptFirst',
    { marker }
  );
  if (scriptIndex >= first.index) {
    throw new AssertionError(
      `assertBootstrapScriptFirst: bootstrap script (head offset ${scriptIndex}) must precede the first stylesheet reference /${first.pattern}/ (head offset ${first.index})`,
      { scriptIndex, firstReference: first, references }
    );
  }

  const emitted = match[1];
  if (config?.code !== undefined && emitted !== config.code) {
    throw new AssertionError(
      'assertBootstrapScriptFirst: emitted script text is not the artifact code verbatim',
      { emittedLength: emitted.length, expectedLength: config.code.length }
    );
  }

  if (config?.cspHash !== undefined) {
    const actual = `sha256-${createHash('sha256').update(emitted, 'utf8').digest('base64')}`;
    if (actual !== config.cspHash) {
      throw new AssertionError(
        `assertBootstrapScriptFirst: sha256 of the emitted script (${actual}) does not match the artifact cspHash (${config.cspHash}) — a CSP built from the artifact would block this script`,
        { actual, expected: config.cspHash }
      );
    }
  }
}

const CHARSET_BYTE_BUDGET = 1024;

export function assertCharsetWithinByteBudget(html: string): void {
  const head = headOf(html);
  const match = head.html.match(
    /<meta\b[^>]*\b(?:charset\s*=|http-equiv\s*=\s*["']?content-type)[^>]*>/i
  );
  if (!match || match.index === undefined) {
    throw new AssertionError(
      'assertCharsetWithinByteBudget: no character-encoding declaration (<meta charset> or http-equiv content-type) found in <head>',
      { budget: CHARSET_BYTE_BUDGET }
    );
  }
  const end = head.offset + match.index + match[0].length;
  const endByte = new TextEncoder().encode(html.slice(0, end)).length;
  if (endByte > CHARSET_BYTE_BUDGET) {
    throw new AssertionError(
      `assertCharsetWithinByteBudget: the encoding declaration ends at byte ${endByte}, past the ${CHARSET_BYTE_BUDGET}-byte limit — browsers will ignore it and sniff the encoding`,
      {
        endByte,
        budget: CHARSET_BYTE_BUDGET,
        headroom: CHARSET_BYTE_BUDGET - endByte,
        declaration: match[0],
      }
    );
  }
}

export function assertHeadInjectionContract(
  html: string,
  config?: BootstrapScriptConfig
): void {
  assertBootstrapScriptFirst(html, config);
  assertCharsetWithinByteBudget(html);
}

export function assertNoBootstrapScript(
  html: string,
  config?: { marker?: string }
): void {
  const marker = config?.marker ?? DEFAULT_MARKER;
  const index = html.indexOf(marker);
  if (index !== -1) {
    throw new AssertionError(
      `assertNoBootstrapScript: found '${marker}' at offset ${index}`,
      { marker, context: html.slice(Math.max(0, index - 60), index + 90) }
    );
  }
}

const FONT_PRELOAD_PRECEDING_METAS: readonly RegExp[] = [
  /<meta\b[^>]*\bcharset\s*=/i,
  /<meta\b[^>]*\bname\s*=\s*["']?viewport\b/i,
];

export function assertFontPreload(html: string, href: string): void {
  const head = headOf(html);
  const preloads = [...head.html.matchAll(/<link\b[^>]*>/gi)].filter(
    ([tag]) =>
      /\brel\s*=\s*["']?preload\b/i.test(tag) &&
      /\bas\s*=\s*["']?font\b/i.test(tag)
  );
  if (preloads.length !== 1) {
    throw new AssertionError(
      `assertFontPreload: expected one font preload in <head>, found ${preloads.length}`,
      { preloads: preloads.map(([tag]) => tag) }
    );
  }
  const [tag] = preloads[0]!;
  const actual = /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
  const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(tag)?.[1];
  if (type !== undefined && !/^font\/(?:woff2|woff|ttf|otf)$/.test(type)) {
    throw new AssertionError(
      `assertFontPreload: the preload's type "${type}" is no font MIME type, so the browser ignores it`,
      { tag }
    );
  }
  if (actual !== href || !/\bcrossorigin\b/i.test(tag)) {
    throw new AssertionError(
      `assertFontPreload: the preload must name ${href} with crossorigin`,
      { tag }
    );
  }
  const at = preloads[0]!.index!;
  for (const meta of FONT_PRELOAD_PRECEDING_METAS) {
    const found = head.html.search(meta);
    if (found > at) {
      throw new AssertionError(
        `assertFontPreload: the font preload (head offset ${at}) must follow /${meta.source}/ (head offset ${found})`,
        { tag }
      );
    }
  }
  assertCharsetWithinByteBudget(html);
  const first = firstStylesheetReference(
    head,
    'assertFontPreload',
    {},
    FETCHED_STYLESHEET_REFERENCES
  );
  if (at >= first.index) {
    throw new AssertionError(
      `assertFontPreload: the font preload (head offset ${at}) must precede the first stylesheet reference /${first.pattern}/ (head offset ${first.index})`,
      { tag }
    );
  }
}
