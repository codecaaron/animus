import { transform as lcssTransform } from 'lightningcss';

import type { ManifestComponentDescriptor } from './manifest-schema';
import type { Rule, Selector } from 'lightningcss';

export function classStem(name: string): string {
  const stem = name.indexOf('--');
  return stem > 0 ? name.slice(0, stem) : name;
}

const MEDIA_FILE =
  /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|tiff?|woff2?|ttf|otf|eot|mp3|mp4|m4a|wav|ogg|oga|webm|flac|mov)$/i;

export function isMediaFile(fileName: string): boolean {
  return MEDIA_FILE.test(fileName);
}

const MEDIA_TYPE =
  /^(?:image\/(?!svg\+xml)|font\/|audio\/|video\/|application\/(?:font-|x-font-))/i;

const DATA_URL =
  /data:([\w.+-]+\/[\w.+-]+)?((?:;[\w.+-]+=[\w.+-]+)*)(;base64)?,([^\s"'`()<>\\$]*)/gi;

export type OutputFile =
  | { fileName: string; code: string }
  | { fileName: string; bytes: Uint8Array };

export interface EvidenceText {
  fileName: string;
  text: string;
}

export interface OutputEvidence {
  texts: EvidenceText[];
  unreadable: string | null;
}

export function outputEvidence(
  files: Iterable<OutputFile>,
  skipped: ReadonlySet<string>
): OutputEvidence {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const texts: EvidenceText[] = [];
  const pending: Array<EvidenceText & { origin: string }> = [];
  for (const file of files) {
    const { fileName } = file;
    if (skipped.has(fileName) || isMediaFile(fileName)) continue;
    try {
      const text = 'code' in file ? file.code : decoder.decode(file.bytes);
      pending.push({ fileName, origin: fileName, text });
    } catch {
      return { texts, unreadable: fileName };
    }
  }
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    texts.push({ fileName: next.fileName, text: next.text });
    if (!/data:/i.test(next.text)) continue;
    for (const [, type, , base64, payload] of next.text.matchAll(DATA_URL)) {
      if (type !== undefined && MEDIA_TYPE.test(type)) continue;
      const origin = `a data URL in ${next.origin}`;
      try {
        const text = base64
          ? decoder.decode(
              Buffer.from(/^[A-Za-z0-9+/=_-]*/.exec(payload!)![0], 'base64')
            )
          : decodeURIComponent(payload!);
        pending.push({ fileName: next.fileName, origin, text });
      } catch {
        return { texts, unreadable: origin };
      }
    }
  }
  return { texts, unreadable: null };
}

const PROVABLE_NAME = /^[A-Za-z0-9_-]+$/;

export function shippedClasses(
  texts: Iterable<string>,
  classNames: Iterable<string>
): Set<string> {
  const shipped = new Set<string>();
  const lengths = new Map<string, number[]>();
  const candidates = new Set<string>();
  for (const name of classNames) {
    const prefix = name.slice(0, name.indexOf('-') + 1);
    if (!PROVABLE_NAME.test(name) || prefix === '') {
      shipped.add(name);
      continue;
    }
    candidates.add(name);
    const known = lengths.get(prefix) ?? [];
    if (!known.includes(name.length)) known.push(name.length);
    lengths.set(prefix, known);
  }
  const provable = /[A-Za-z0-9_-]*/y;
  let found = 0;
  for (const text of texts) {
    for (const [prefix, sizes] of lengths) {
      for (
        let at = text.indexOf(prefix);
        at !== -1 && found < candidates.size;
        at = text.indexOf(prefix, at + 1)
      ) {
        provable.lastIndex = at;
        const run = provable.exec(text)![0].length;
        for (const size of sizes) {
          if (size > run) continue;
          const name = text.slice(at, at + size);
          if (candidates.has(name) && !shipped.has(name)) {
            shipped.add(name);
            found += 1;
          }
        }
      }
    }
  }
  return shipped;
}

export function unbundledComponents(
  components: Record<string, ManifestComponentDescriptor>,
  shipped: ReadonlySet<string>,
  staticCssBindings: ReadonlySet<string>
): Map<string, string> {
  const keptClasses = new Set(
    Object.values(components)
      .filter(
        (component) =>
          shipped.has(component.class_name) ||
          staticCssBindings.has(component.binding)
      )
      .map((component) => component.class_name)
  );
  const removed = new Map<string, string>();
  for (const [id, component] of Object.entries(components)) {
    if (!keptClasses.has(component.class_name)) {
      removed.set(id, component.class_name);
    }
  }
  return removed;
}

export type KeptRuleReason = 'shared-list' | 'nested' | 'conditional';

const KEPT_RANK = {
  conditional: 0,
  nested: 1,
  'shared-list': 2,
} satisfies Record<KeptRuleReason, number>;

export function noteKept(
  kept: Map<string, KeptRuleReason>,
  name: string,
  reason: KeptRuleReason
): void {
  const noted = kept.get(name);
  if (noted === undefined || KEPT_RANK[reason] > KEPT_RANK[noted]) {
    kept.set(name, reason);
  }
}

export interface RuleRemoval {
  css: string | null;
  went: Set<string>;
  refused: string | null;
  kept: Map<string, KeptRuleReason>;
}

function neededClasses(
  selector: Selector,
  classes: ReadonlySet<string>,
  parent: readonly string[]
): string[] {
  const needed: string[] = [];
  for (const part of selector) {
    if (part.type === 'class') {
      const stem = classStem(part.name);
      if (classes.has(stem)) needed.push(stem);
    } else if (part.type === 'nesting') {
      needed.push(...parent);
    } else if (
      part.type === 'pseudo-class' &&
      (part.kind === 'is' || part.kind === 'where')
    ) {
      const alternatives = part.selectors.map((alternative) =>
        neededClasses(alternative, classes, parent)
      );
      if (alternatives.every((alternative) => alternative.length > 0)) {
        needed.push(...alternatives.flat());
      }
    }
  }
  return needed;
}

function eachClass(selector: Selector, visit: (name: string) => void): void {
  for (const part of selector) {
    if (part.type === 'class') visit(part.name);
    else if (
      part.type === 'pseudo-class' &&
      (part.kind === 'not' ||
        part.kind === 'is' ||
        part.kind === 'where' ||
        part.kind === 'any' ||
        part.kind === 'has')
    ) {
      for (const inner of part.selectors) eachClass(inner, visit);
    } else if (part.type === 'pseudo-class' && part.kind === 'host') {
      if (part.selectors) eachClass(part.selectors, visit);
    } else if ('selector' in part) eachClass(part.selector, visit);
    else if ('of' in part && part.of) {
      for (const inner of part.of) eachClass(inner, visit);
    }
  }
}

function lineStarts(css: string): number[] {
  const starts = [0];
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\r' && css[i + 1] === '\n') continue;
    if (c === '\n' || c === '\r' || c === '\f') starts.push(i + 1);
  }
  return starts;
}

function stringEnd(css: string, at: number): number {
  const quote = css[at];
  for (let i = at + 1; i < css.length; i++) {
    if (css[i] === '\\') i++;
    else if (css[i] === quote) return i;
  }
  return -1;
}

const UNQUOTED_URL = /(?<![\w-])url\((?!\s*["'])/iy;

function unquotedUrl(css: string, at: number): boolean {
  UNQUOTED_URL.lastIndex = at - 3;
  return at >= 3 && UNQUOTED_URL.test(css);
}

function literalEnd(css: string, at: number): number {
  const c = css[at];
  if (c === '\\') return at + 1;
  if (c === '"' || c === "'") return stringEnd(css, at);
  if (c === '/' && css[at + 1] === '*') {
    const close = css.indexOf('*/', at + 2);
    return close < 0 ? -1 : close + 1;
  }
  if (c === '(' && unquotedUrl(css, at)) {
    let i = at + 1;
    for (; i < css.length && css[i] !== ')'; i++) {
      if (css[i] === '\\') i++;
    }
    return i < css.length ? i : -1;
  }
  return at;
}

function ruleEnd(css: string, start: number): number {
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    const end = literalEnd(css, i);
    if (end < 0) return -1;
    if (end !== i) {
      i = end;
    } else if (css[i] === '{') {
      depth++;
    } else if (css[i] === '}') {
      depth--;
      if (depth === 0) return i + 1;
      if (depth < 0) return -1;
    }
  }
  return -1;
}

const CHARSET = /@charset/iy;

function declaresEncoding(css: string): boolean {
  if (css.charCodeAt(0) === 0xfeff) return true;
  if (!/@charset/i.test(css)) return false;
  for (let i = 0; i < css.length; i++) {
    const end = literalEnd(css, i);
    if (end < 0) return true;
    if (end !== i) {
      i = end;
    } else if (css[i] === '@') {
      CHARSET.lastIndex = i;
      if (CHARSET.test(css)) return true;
    }
  }
  return false;
}

function childRules(rule: Rule): Rule[] {
  switch (rule.type) {
    case 'style':
      return rule.value.rules ?? [];
    case 'media':
    case 'supports':
    case 'container':
    case 'layer-block':
    case 'scope':
    case 'starting-style':
    case 'moz-document':
      return rule.value.rules;
    default:
      return [];
  }
}

function ruleKey(rule: Rule, children: number): string {
  return `${children}:${JSON.stringify(rule, (key, value) =>
    key === 'loc' || key === 'rules' ? undefined : value
  )}`;
}

function eachRule(css: string, visit: (rule: Rule) => [] | void): void {
  lcssTransform({
    filename: 'animus-bundle-removal.css',
    code: Buffer.from(css),
    visitor: { Rule: visit },
  });
}

interface SheetRule {
  start: number;
  end: number;
  kind: 'statement' | 'group' | 'rule';
  rules: SheetRule[];
}

const GROUPING = new Set(['media', 'supports', 'container', 'layer']);

const CLOSER = { '(': ')', '[': ']', '{': '}' } as const;

const isNewline = (c: string | undefined) =>
  c === '\n' || c === '\r' || c === '\f';

const isWhitespace = (c: string | undefined) =>
  c === ' ' || c === '\t' || isNewline(c);

const isHex = (c: string | undefined) =>
  c !== undefined && /^[0-9a-fA-F]$/.test(c);

function isNameCode(code: number): boolean {
  return (
    (code >= 0x61 && code <= 0x7a) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x30 && code <= 0x39) ||
    code === 0x5f ||
    code === 0x2d ||
    code >= 0x80
  );
}

function cssEscape(
  css: string,
  at: number
): { end: number; value: string } | null {
  const next = css[at + 1];
  if (next === undefined || isNewline(next)) return null;
  if (!isHex(next)) {
    const code = css.codePointAt(at + 1)!;
    return { end: at + 1 + (code > 0xffff ? 2 : 1), value: next };
  }
  let i = at + 1;
  while (i < at + 7 && isHex(css[i])) i++;
  const code = parseInt(css.slice(at + 1, i), 16);
  const value =
    code === 0 || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff
      ? '�'
      : String.fromCodePoint(code);
  if (css[i] === '\r' && css[i + 1] === '\n') return { end: i + 2, value };
  return { end: isWhitespace(css[i]) ? i + 1 : i, value };
}

function tokenEnd(css: string, at: number): number {
  const c = css[at]!;
  if (c === '/' && css[at + 1] === '*') {
    const close = css.indexOf('*/', at + 2);
    return close < 0 ? -1 : close + 2;
  }
  if (c === '"' || c === "'") {
    for (let i = at + 1; i < css.length;) {
      const d = css[i];
      if (d === c) return i + 1;
      if (isNewline(d)) return -1;
      if (d !== '\\') i++;
      else if (css[i + 1] === undefined) return -1;
      else i += css[i + 1] === '\r' && css[i + 2] === '\n' ? 3 : 2;
    }
    return -1;
  }
  if (c !== '\\' && !isNameCode(css.charCodeAt(at))) return at + 1;
  let i = at;
  let value = '';
  while (i < css.length) {
    if (css[i] === '\\') {
      const escape = cssEscape(css, i);
      if (escape === null) break;
      if (value.length <= 3) value += escape.value;
      i = escape.end;
    } else if (isNameCode(css.charCodeAt(i))) {
      if (value.length <= 3) value += css[i];
      i++;
    } else break;
  }
  if (i === at) return -1;
  const ident = css[at - 1] !== '@' && css[at - 1] !== '#';
  if (!ident || value.toLowerCase() !== 'url' || css[i] !== '(') return i;
  let j = i + 1;
  while (isWhitespace(css[j])) j++;
  if (css[j] === '"' || css[j] === "'") return i;
  while (j < css.length) {
    const d = css[j]!;
    if (d === ')') return j + 1;
    if (isWhitespace(d)) {
      while (isWhitespace(css[j])) j++;
      return css[j] === ')' ? j + 1 : -1;
    }
    if (d === '\\') {
      const escape = cssEscape(css, j);
      if (escape === null) return -1;
      j = escape.end;
      continue;
    }
    const code = css.charCodeAt(j);
    const nonPrintable =
      code <= 0x08 ||
      code === 0x0b ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f;
    if (d === '"' || d === "'" || d === '(' || nonPrintable) return -1;
    j++;
  }
  return -1;
}

function blockStep(css: string, at: number, open: string[]): number {
  const c = css[at];
  if (c === '(' || c === '[' || c === '{') {
    open.push(CLOSER[c]);
    return at + 1;
  }
  if (c === ')' || c === ']' || c === '}') {
    return open.pop() === c ? at + 1 : -1;
  }
  return tokenEnd(css, at);
}

function sheetRules(
  css: string,
  from: number,
  nested: boolean
): { rules: SheetRule[]; end: number } | null {
  const rules: SheetRule[] = [];
  let i = from;
  for (;;) {
    while (i < css.length) {
      if (isWhitespace(css[i])) i++;
      else if (css[i] === '/' && css[i + 1] === '*') {
        i = tokenEnd(css, i);
        if (i < 0) return null;
      } else break;
    }
    if (i >= css.length) return nested ? null : { rules, end: i };
    if (css[i] === '}') return nested ? { rules, end: i } : null;
    const start = i;
    const name =
      css[i] === '@'
        ? (/@([\w-]+)/y.exec(css.slice(i, i + 64))?.[1] ?? '')
        : null;
    const open: string[] = [];
    let statement = false;
    for (;;) {
      const c = css[i];
      if (c === undefined) return null;
      if (open.length === 0 && c === '{') break;
      if (open.length === 0 && c === ';') {
        if (name === null) return null;
        statement = true;
        i++;
        break;
      }
      i = blockStep(css, i, open);
      if (i < 0) return null;
    }
    if (statement) {
      rules.push({ start, end: i, kind: 'statement', rules: [] });
      continue;
    }
    if (name !== null && GROUPING.has(name.toLowerCase())) {
      const inner = sheetRules(css, i + 1, true);
      if (inner === null) return null;
      i = inner.end + 1;
      rules.push({ start, end: i, kind: 'group', rules: inner.rules });
      continue;
    }
    open.push('}');
    i++;
    while (open.length > 0) {
      if (i >= css.length) return null;
      i = blockStep(css, i, open);
      if (i < 0) return null;
    }
    rules.push({ start, end: i, kind: 'rule', rules: [] });
  }
}

const LONE_SURROGATE =
  /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

const CLASS_OR_ESCAPE = /\.([\w\u0080-\uffff-]+)|\\|\/\*/g;

function removedMarks(css: string, classes: ReadonlySet<string>): number[] {
  const marks: number[] = [];
  for (const match of css.matchAll(CLASS_OR_ESCAPE)) {
    const name = match[1];
    if (name === undefined || classes.has(name) || classes.has(classStem(name)))
      marks.push(match.index);
  }
  return marks;
}

function marked(marks: readonly number[], start: number, end: number): boolean {
  let low = 0;
  let high = marks.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (marks[middle]! < start) low = middle + 1;
    else high = middle;
  }
  return low < marks.length && marks[low]! < end;
}

function placeholder(text: string): string {
  let filled = 0;
  return text.replace(/[^\n\r\f]+/g, (run) => {
    const head = 'x{}'.slice(filled, filled + run.length);
    filled += head.length;
    return head + ' '.repeat(run.length - head.length);
  });
}

function visitedForm(css: string, classes: ReadonlySet<string>): string {
  if (css.includes('\0') || LONE_SURROGATE.test(css)) return css;
  const read = sheetRules(css, 0, false);
  if (read === null) return css;
  const marks = removedMarks(css, classes);
  const runs: Array<[number, number]> = [];
  const reduce = (rules: readonly SheetRule[]) => {
    let run: [number, number] | null = null;
    for (const rule of rules) {
      const named = marked(marks, rule.start, rule.end);
      if (!named && rule.kind !== 'statement') {
        run = run === null ? [rule.start, rule.end] : [run[0], rule.end];
        continue;
      }
      if (run !== null) runs.push(run);
      run = null;
      if (named && rule.kind === 'group') reduce(rule.rules);
    }
    if (run !== null) runs.push(run);
  };
  reduce(read.rules);
  runs.sort((a, b) => a[0] - b[0]);
  let blank = 0;
  for (const [start, end] of runs) blank += end - start;
  if (blank * 2 < css.length) return css;
  let sheet = '';
  let from = 0;
  for (const [start, end] of runs) {
    sheet += css.slice(from, start) + placeholder(css.slice(start, end));
    from = end;
  }
  return sheet + css.slice(from);
}

const BASELINE_PSEUDO_CLASSES = new Set([
  'hover',
  'active',
  'focus',
  'focus-visible',
  'focus-within',
  'visited',
  'link',
  'any-link',
  'target',
  'checked',
  'indeterminate',
  'default',
  'disabled',
  'enabled',
  'required',
  'optional',
  'valid',
  'invalid',
  'in-range',
  'out-of-range',
  'read-only',
  'read-write',
  'placeholder-shown',
  'defined',
  'lang',
  'root',
  'empty',
  'first-child',
  'last-child',
  'only-child',
  'first-of-type',
  'last-of-type',
  'only-of-type',
  'nth-child',
  'nth-last-child',
  'nth-of-type',
  'nth-last-of-type',
  'not',
  'is',
  'where',
]);
const BASELINE_PSEUDO_ELEMENTS = new Set([
  'before',
  'after',
  'first-line',
  'first-letter',
  'placeholder',
  'selection',
  'marker',
  'backdrop',
  'file-selector-button',
]);
const PLAIN_LANGUAGE_RANGE = /^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i;
const BASELINE_COMBINATORS = new Set([
  'child',
  'descendant',
  'next-sibling',
  'later-sibling',
]);

function baselineSelector(selector: Selector): boolean {
  return selector.every((part) => {
    switch (part.type) {
      case 'class':
      case 'id':
      case 'type':
      case 'universal':
        return true;
      case 'attribute':
        return (
          part.namespace?.type !== 'specific' &&
          part.operation?.caseSensitivity !== 'explicit-case-sensitive'
        );
      case 'namespace':
        return part.kind !== 'named';
      case 'combinator':
        return BASELINE_COMBINATORS.has(part.value);
      case 'pseudo-class': {
        const prefixed =
          'vendorPrefix' in part &&
          Array.isArray(part.vendorPrefix) &&
          part.vendorPrefix.length > 0;
        if (prefixed || !BASELINE_PSEUDO_CLASSES.has(part.kind)) return false;
        if ('of' in part && part.of) return false;
        if (part.kind === 'lang') {
          return (
            part.languages.length === 1 &&
            PLAIN_LANGUAGE_RANGE.test(part.languages[0])
          );
        }
        return part.kind === 'not' ||
          part.kind === 'is' ||
          part.kind === 'where'
          ? part.selectors.every((inner) => baselineSelector(inner))
          : true;
      }
      case 'pseudo-element': {
        const prefixed =
          'vendorPrefix' in part &&
          Array.isArray(part.vendorPrefix) &&
          part.vendorPrefix.length > 0;
        return !prefixed && BASELINE_PSEUDO_ELEMENTS.has(part.kind);
      }
      default:
        return false;
    }
  });
}

function selectorSpans(
  css: string,
  start: number
): Array<[number, number]> | null {
  const spans: Array<[number, number]> = [];
  let from = start;
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    const end = literalEnd(css, i);
    if (end < 0) return null;
    if (end !== i) {
      i = end;
      continue;
    }
    const c = css[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (depth === 0 && c === ',') {
      spans.push([from, i]);
      from = i + 1;
    } else if (depth === 0 && c === '{') {
      spans.push([from, i]);
      return spans;
    }
  }
  return null;
}

function deadBranches(
  css: string,
  start: number,
  selectors: Selector[],
  needs: string[][]
): { cuts: Array<[number, number]>; live: Selector[]; gone: string[] } | null {
  const dead = selectors.map(
    (selector, index) =>
      needs[index]!.length > 0 &&
      baselineSelector(selector) &&
      !selector.some((part) => part.type === 'nesting')
  );
  if (!dead.includes(true) || dead.every(Boolean)) return null;
  const spans = selectorSpans(css, start);
  if (spans === null || spans.length !== selectors.length) return null;
  const cuts: Array<[number, number]> = [];
  for (let a = 0; a < dead.length; a++) {
    if (!dead[a]) continue;
    let b = a;
    while (b + 1 < dead.length && dead[b + 1]) b++;
    cuts.push(
      b + 1 < spans.length
        ? [spans[a]![0], spans[b + 1]![0]]
        : [spans[a - 1]![1], spans[b]![1]]
    );
    a = b;
  }
  return {
    cuts,
    live: selectors.filter((_, index) => !dead[index]),
    gone: needs.filter((_, index) => dead[index]).flat(),
  };
}

export function removeComponentRules(
  css: string,
  classes: ReadonlySet<string>
): RuleRemoval {
  const went = new Set<string>();
  const kept = new Map<string, KeptRuleReason>();
  if (![...classes].some((name) => css.includes(name))) {
    return { css: null, went, kept, refused: null };
  }
  const needsOf = (selectors: Selector[], parent: readonly string[] = []) =>
    selectors.map((selector) => neededClasses(selector, classes, parent));
  const everyNeeds = (needs: string[][]) =>
    needs.every((needed) => needed.length > 0);
  const goneClasses = (
    rule: Rule,
    parent: readonly string[] = []
  ): string[] | null => {
    const gone: string[] = [];
    const all = (rules: Rule[], within: readonly string[]) =>
      rules.every((inner) => {
        const inside = goneClasses(inner, within);
        if (inside !== null) gone.push(...inside);
        return inside !== null;
      });
    switch (rule.type) {
      case 'style': {
        const needs = needsOf(rule.value.selectors, parent);
        if (!everyNeeds(needs)) return null;
        const own = needs.flat();
        gone.push(...own);
        return all(rule.value.rules ?? [], own) ? gone : null;
      }
      case 'nested-declarations':
        return parent.length > 0 ? gone : null;
      case 'media':
      case 'supports':
      case 'container':
        return rule.value.rules.length > 0 && all(rule.value.rules, parent)
          ? gone
          : null;
      default:
        return null;
    }
  };
  const starts = lineStarts(css);
  const drops = (
    rule: Rule
  ): { loc: { line: number; column: number }; gone: string[] } | null => {
    switch (rule.type) {
      case 'style':
      case 'media':
      case 'supports':
      case 'container': {
        const gone = goneClasses(rule);
        return gone === null ? null : { loc: rule.value.loc, gone };
      }
      default:
        return null;
    }
  };
  const offsetOf = ({ line, column }: { line: number; column: number }) =>
    (starts[line] ?? Number.NaN) + column - 1;
  const cutStarts: number[] = [];
  const branchCuts: Array<[number, number]> = [];
  const nestedStyles = new Set<number>();
  const keys: string[] = [];
  const visit = (rule: Rule): [] | void => {
    const dropped = drops(rule);
    if (dropped !== null) {
      cutStarts.push(offsetOf(dropped.loc));
      for (const name of dropped.gone) went.add(name);
      return [];
    }
    const children = childRules(rule).filter((child) => drops(child) === null);
    if (rule.type !== 'style') {
      keys.push(ruleKey(rule, children.length));
      return;
    }
    for (const child of rule.value.rules ?? []) {
      if (child.type === 'style') nestedStyles.add(offsetOf(child.value.loc));
    }
    const start = offsetOf(rule.value.loc);
    const branches =
      (rule.value.rules ?? []).length === 0 && !nestedStyles.has(start)
        ? deadBranches(
            css,
            start,
            rule.value.selectors,
            needsOf(rule.value.selectors)
          )
        : null;
    let selectors = rule.value.selectors;
    if (branches !== null) {
      branchCuts.push(...branches.cuts);
      for (const name of branches.gone) went.add(name);
      selectors = branches.live;
    }
    keys.push(
      ruleKey({ ...rule, value: { ...rule.value, selectors } }, children.length)
    );
    const needs = needsOf(selectors);
    const needed = new Set(needs.flat());
    const nested = everyNeeds(needs);
    for (const selector of selectors) {
      eachClass(selector, (name) => {
        const stem = classStem(name);
        if (!classes.has(stem)) return;
        noteKept(
          kept,
          stem,
          !needed.has(stem) ? 'conditional' : nested ? 'nested' : 'shared-list'
        );
      });
    }
  };
  const readRules = (sheet: string) => {
    went.clear();
    kept.clear();
    cutStarts.length = 0;
    branchCuts.length = 0;
    nestedStyles.clear();
    keys.length = 0;
    eachRule(sheet, visit);
  };
  let sheet = visitedForm(css, classes);
  if (sheet === css) readRules(css);
  else {
    lcssTransform({
      filename: 'animus-bundle-removal.css',
      code: Buffer.from(css),
    });
    try {
      readRules(sheet);
    } catch {
      sheet = css;
      readRules(css);
    }
  }
  if (cutStarts.length === 0 && branchCuts.length === 0) {
    return { css: null, went, kept, refused: null };
  }
  const refuse = (why: string): RuleRemoval => ({
    css: null,
    went: new Set(),
    kept,
    refused: why,
  });
  if (declaresEncoding(css)) {
    return refuse(
      'it declares its encoding (a byte-order mark or @charset), which cutting rules could change'
    );
  }
  const cuts: Array<[number, number]> = [...branchCuts];
  for (const start of cutStarts) {
    const end = ruleEnd(css, start);
    if (end < 0) return refuse('a removed rule does not end where it should');
    cuts.push([start, end]);
  }
  cuts.sort((a, b) => a[0] - b[0]);
  let from = 0;
  for (const [start, end] of cuts) {
    if (start < from) return refuse('two of its cuts overlap');
    from = end;
  }
  const cutFrom = (text: string) => {
    let left = '';
    let at = 0;
    for (const [start, end] of cuts) {
      left += text.slice(at, start);
      at = end;
    }
    return left + text.slice(at);
  };
  const trimmed = cutFrom(css);
  const after: string[] = [];
  try {
    eachRule(sheet === css ? trimmed : cutFrom(sheet), (rule) => {
      after.push(ruleKey(rule, childRules(rule).length));
    });
  } catch {
    return refuse('the sheet no longer reads once its removed rules are cut');
  }
  if (after.join('\n') !== keys.join('\n')) {
    return refuse('cutting its removed rules would change a rule it keeps');
  }
  return { css: trimmed, went, kept, refused: null };
}
