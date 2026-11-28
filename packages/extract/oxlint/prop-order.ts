import { defineRule } from '@oxlint/plugins';
import { readFileSync, statSync } from 'fs';
import { basename, dirname, join, relative, resolve } from 'path';

import {
  contentHash,
  fileTextOrNull,
  firstChangedFile,
} from '../pipeline/content-hash';
import {
  decodePropOrderFile,
  posixPath,
  PROP_ORDER_SCHEMA_VERSION,
} from '../session/prop-order';
import {
  ANIMUS_ARTIFACT_DIR,
  PROP_ORDER_ARTIFACT,
  propOrderPath,
} from '../session/session-paths';

import type { PropOrderFile } from '../session/prop-order';
import type { Context, ESTree, Fixer } from '@oxlint/plugins';

const PROP_ORDER =
  "Animus's prop order (variants, then states, then system props, then custom props)";

const REFRESH =
  'Set `propOrderFile: true` in the Animus plugin options so any build or dev server writes it, or run `animus prop-order` from `@animus-ui/cli`; until then no props are ordered.';

const MISSING = `No Animus prop-order file (${ANIMUS_ARTIFACT_DIR}/${PROP_ORDER_ARTIFACT}) was found above this file. ${REFRESH}`;

const RECHECK_MS = 1000;

const SETTLE_READS = 5;
const SETTLE_MS = 5;
const settleClock = new Int32Array(new SharedArrayBuffer(4));

interface FreshOrder {
  path: string;
  root: string;
  file: PropOrderFile;
}

type ReadOrder = { fresh: FreshOrder } | { stale: string };

interface CachedOrder {
  version: string;
  file: PropOrderFile | string;
  checkedAt: number;
  read: ReadOrder;
}

interface LocatedOrder {
  path: string | null;
  checkedAt: number;
}

interface PropOrderOptions {
  orderFile?: string;
}

const cachedOrders = new Map<string, CachedOrder>();
const locatedOrders = new Map<string, LocatedOrder>();
type Edit = [range: [number, number], text: string];

interface FixBaseline {
  recorded: string;
  original: string;
  fixes: Map<string, Edit>;
  accepted: Set<string>;
  rejected: string | null;
}

const fixBaselines = new Map<string, FixBaseline>();
const reportedProblems = new Map<string, string>();

function baselineOf(path: string, recorded: string): FixBaseline | undefined {
  const baseline = fixBaselines.get(path);
  return baseline?.recorded === recorded ? baseline : undefined;
}

function isOwnFix(baseline: FixBaseline, text: string, hash: string): boolean {
  const { original, fixes, accepted } = baseline;
  if (text.length !== original.length) return false;
  if (accepted.has(hash)) return true;
  const bounds = new Set([0, text.length]);
  const fixedFrom = new Map<number, number[]>();
  for (const [[start, end], replacement] of fixes.values()) {
    bounds.add(start).add(end);
    if (text.slice(start, end) === replacement) {
      fixedFrom.set(start, [...(fixedFrom.get(start) ?? []), end]);
    }
  }
  const points = [...bounds].sort((a, b) => a - b);
  const reached = new Set([0]);
  for (const [index, at] of points.entries()) {
    if (!reached.has(at)) continue;
    const next = points[index + 1];
    if (
      next !== undefined &&
      text.slice(at, next) === original.slice(at, next)
    ) {
      reached.add(next);
    }
    for (const end of fixedFrom.get(at) ?? []) reached.add(end);
  }
  if (!reached.has(text.length)) return false;
  accepted.add(hash);
  return true;
}

function diskMatchesRecorded(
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

const sourceText = (context: Context): string =>
  (context.sourceCode.hasBOM ? '\uFEFF' : '') + context.sourceCode.text;

function reportChanged(
  key: string,
  node: ESTree.JSXOpeningElement,
  context: Context,
  message: string
): void {
  if (reportedProblems.get(key) === message) return;
  reportedProblems.set(key, message);
  context.report({ node, message });
}

function reportStale(
  path: string,
  reason: string,
  node: ESTree.JSXOpeningElement,
  context: Context
): void {
  reportChanged(
    `stale:${path}`,
    node,
    context,
    `The Animus prop-order file ${path} cannot be used: ${reason}. ${REFRESH}`
  );
}

function locateOrder(directory: string, now: number): string | null {
  const known = locatedOrders.get(directory);
  if (known !== undefined && now - known.checkedAt < RECHECK_MS) {
    return known.path;
  }
  const candidate = propOrderPath(directory);
  const parent = dirname(directory);
  let found: string | null;
  try {
    statSync(candidate);
    found = candidate;
  } catch {
    found = parent === directory ? null : locateOrder(parent, now);
  }
  locatedOrders.set(directory, { path: found, checkedAt: now });
  return found;
}

function parseOrder(path: string): PropOrderFile | string {
  let text: string;
  try {
    text = readFileSync(path, 'utf-8');
  } catch (error) {
    return `it cannot be read (${String(error)})`;
  }
  const file = decodePropOrderFile(text);
  if (file === null) return 'its contents are not a prop-order file';
  if (file.schemaVersion !== PROP_ORDER_SCHEMA_VERSION) {
    return `another Animus version wrote it (schema ${file.schemaVersion}; this rule reads ${PROP_ORDER_SCHEMA_VERSION})`;
  }
  return file;
}

function checkOrder(path: string, file: PropOrderFile | string): ReadOrder {
  if (!(file instanceof Object)) return { stale: file };
  const root = dirname(dirname(path));
  const changed = firstChangedFile(
    Object.entries(file.files).map(([recorded, hash]) => [
      join(root, recorded),
      hash,
    ]),
    diskMatchesRecorded
  );
  if (changed !== undefined) {
    return {
      stale: `${posixPath(relative(root, changed))} changed since it was written`,
    };
  }
  return { fresh: { path, root, file } };
}

function loadOrder(path: string, now: number): ReadOrder {
  let version: string;
  try {
    const stats = statSync(path);
    version = `${stats.mtimeMs}:${stats.size}`;
  } catch {
    version = 'absent';
  }
  const cached = cachedOrders.get(path);
  if (cached?.version === version && now - cached.checkedAt < RECHECK_MS) {
    return cached.read;
  }
  const file = cached?.version === version ? cached.file : parseOrder(path);
  const read = checkOrder(path, file);
  cachedOrders.set(path, { version, file, checkedAt: now, read });
  return read;
}

function misplacedOrderFile(path: string): boolean {
  return (
    basename(path) !== PROP_ORDER_ARTIFACT ||
    basename(dirname(path)) !== ANIMUS_ARTIFACT_DIR
  );
}

function orderFor(
  node: ESTree.JSXOpeningElement,
  context: Context
): FreshOrder | null {
  const now = Date.now();
  const options = (context.options[0] ?? {}) as PropOrderOptions;
  const path =
    options.orderFile === undefined
      ? locateOrder(dirname(resolve(context.cwd, context.filename)), now)
      : resolve(context.cwd, options.orderFile);
  if (path === null) {
    reportChanged('missing', node, context, MISSING);
    return null;
  }
  reportedProblems.delete('missing');
  if (misplacedOrderFile(path)) {
    reportChanged(
      `misplaced:${path}`,
      node,
      context,
      `The \`orderFile\` ${path} is not a ${ANIMUS_ARTIFACT_DIR}/${PROP_ORDER_ARTIFACT}: its paths are relative to the directory that holds ${ANIMUS_ARTIFACT_DIR}, so the rule reads it only there; until then no props are ordered.`
    );
    return null;
  }
  const read = loadOrder(path, now);
  if ('stale' in read) {
    reportStale(path, read.stale, node, context);
    return null;
  }
  reportedProblems.delete(`stale:${path}`);
  return read.fresh;
}

interface LintedFile {
  ranks: Map<string, Map<string, number>>;
  recorded: string | null;
}

function lintedFile(
  node: ESTree.JSXOpeningElement,
  context: Context
): LintedFile {
  const ranks = new Map<string, Map<string, number>>();
  const unordered = { ranks, recorded: null };
  const order = orderFor(node, context);
  if (order === null) return unordered;
  const path = resolve(context.cwd, context.filename);
  const file = posixPath(relative(order.root, path));
  const tags = order.file.tags[file];
  const recorded = order.file.files[file];
  if (tags === undefined) return unordered;
  const text = sourceText(context);
  const hash = contentHash(text);
  const exact = hash === recorded;
  const baseline =
    exact || recorded === undefined ? undefined : baselineOf(path, recorded);
  if (!exact && (baseline === undefined || !isOwnFix(baseline, text, hash))) {
    reportStale(
      order.path,
      `${file} changed since it was written`,
      node,
      context
    );
    return unordered;
  }
  for (const [tag, id] of Object.entries(tags)) {
    const props = order.file.components[id];
    if (props !== undefined) {
      const ordered = props.filter((prop) => prop.forwarded !== true);
      ranks.set(tag, new Map(ordered.map((prop) => [prop.name, prop.rank])));
    }
  }
  return { ranks, recorded: exact ? hash : null };
}

function keepFixes(
  recorded: string,
  fixes: readonly Edit[],
  context: Context
): void {
  const path = resolve(context.cwd, context.filename);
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

function tagText(name: ESTree.JSXElementName): string | null {
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXNamespacedName') return null;
  const object = tagText(name.object);
  return object === null ? null : `${object}.${name.property.name}`;
}

function attributeName(attribute: ESTree.JSXAttributeItem): string | null {
  return attribute.type === 'JSXAttribute' &&
    attribute.name.type === 'JSXIdentifier'
    ? attribute.name.name
    : null;
}

function isLiteralValue(value: ESTree.JSXAttributeValue | null): boolean {
  if (value === null || value.type === 'Literal') return true;
  if (value.type !== 'JSXExpressionContainer') return false;
  const expression = value.expression;
  if (expression.type === 'Literal') return true;
  if (expression.type === 'TemplateLiteral') {
    return expression.expressions.length === 0;
  }
  return (
    expression.type === 'UnaryExpression' &&
    (expression.operator === '-' || expression.operator === '+') &&
    expression.argument.type === 'Literal' &&
    Number.isFinite(expression.argument.value)
  );
}

function fixBlocker(
  node: ESTree.JSXOpeningElement,
  runs: readonly Run[],
  context: Context
): string | null {
  if (context.sourceCode.getCommentsInside(node).length > 0) {
    return 'a comment';
  }
  const names = node.attributes.map(attributeName);
  if (names.includes('as')) return '`as`';
  if (names.includes('asChild')) return '`asChild`';
  const written = names.filter((name) => name !== null);
  if (new Set(written).size !== written.length) return 'a repeated prop';
  const moving = runs.some((run) =>
    run.written.some(({ attribute }) => !isLiteralValue(attribute.value))
  );
  return moving
    ? 'a non-literal value among the props the fix would move'
    : null;
}

interface WrittenProp {
  attribute: ESTree.JSXAttribute;
  name: string;
}

interface Run {
  written: WrittenProp[];
  ordered: WrittenProp[];
}

function unorderedRuns(
  node: ESTree.JSXOpeningElement,
  ranks: Map<string, number>
): Run[] {
  const runs: WrittenProp[][] = [[]];
  for (const attribute of node.attributes) {
    const name = attributeName(attribute);
    if (attribute.type === 'JSXAttribute' && name !== null && ranks.has(name)) {
      runs[runs.length - 1].push({ attribute, name });
    } else {
      runs.push([]);
    }
  }
  const rank = (name: string): number => ranks.get(name) ?? 0;
  return runs
    .map((written) => ({
      written,
      ordered: written.toSorted((a, b) => rank(a.name) - rank(b.name)),
    }))
    .filter(({ written, ordered }) =>
      ordered.some((prop, index) => prop !== written[index])
    );
}

const runOrder = (run: Run): string =>
  run.ordered.map(({ name }) => name).join(', ');

function orderedText(run: Run, context: Context): string {
  const { written, ordered } = run;
  const text = context.sourceCode.text;
  return ordered
    .map(({ attribute }, index) => {
      const gap =
        index + 1 < written.length
          ? text.slice(
              written[index].attribute.range[1],
              written[index + 1].attribute.range[0]
            )
          : '';
      return context.sourceCode.getText(attribute) + gap;
    })
    .join('');
}

export const propOrderRule = defineRule({
  meta: {
    type: 'layout',
    fixable: 'code',
    docs: {
      description: `Order an Animus component's props in ${PROP_ORDER}.`,
    },
    schema: [
      {
        type: 'object',
        properties: { orderFile: { type: 'string' } },
        additionalProperties: false,
      },
    ],
  },
  createOnce(context) {
    let linted: LintedFile | null = null;
    return {
      before() {
        linted = null;
      },
      JSXOpeningElement(node) {
        const tag = tagText(node.name);
        if (tag === null || (/^[a-z]/.test(tag) && !tag.includes('.'))) return;
        linted ??= lintedFile(node, context);
        const ranks = linted.ranks.get(tag);
        if (ranks === undefined) return;
        const runs = unorderedRuns(node, ranks);
        if (runs.length === 0) return;
        const message = (expected: string): string =>
          `Order <${tag}>'s props in ${PROP_ORDER}: ${expected}.`;
        const blocker = fixBlocker(node, runs, context);
        if (blocker !== null) {
          context.report({
            node,
            message: `${message(runs.map(runOrder).join('; '))} Not fixed automatically: the tag has ${blocker}.`,
          });
          return;
        }
        const fixes = runs.map((run): Edit => [
          [
            run.written[0].attribute.range[0],
            run.written[run.written.length - 1].attribute.range[1],
          ],
          orderedText(run, context),
        ]);
        if (linted.recorded !== null) {
          keepFixes(linted.recorded, fixes, context);
        }
        for (const [index, [range, text]] of fixes.entries()) {
          context.report({
            node,
            message: message(runOrder(runs[index])),
            fix: (fixer: Fixer) => fixer.replaceTextRange(range, text),
          });
        }
      },
    };
  },
});
