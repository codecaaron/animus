import { componentValues, tokenize } from '@animus-ui/properties';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzipSync } from 'node:zlib';

import type { ComponentValue } from '@animus-ui/properties';

export interface SheetSelector {
  text: string;
  start: number;
  end: number;
  classes: string[];
  named: string[];
}

export type SheetNode =
  | {
      type: 'style';
      start: number;
      end: number;
      selectors: SheetSelector[];
      declarations: string[];
      context: string[];
      children: SheetNode[];
    }
  | {
      type: 'at';
      name: string;
      prelude: string;
      start: number;
      end: number;
      declarations: string[];
      children: SheetNode[];
    };

const isBlock = (
  value: ComponentValue
): value is Extract<ComponentValue, { kind: 'block' }> =>
  value.kind === 'block';

const isToken = (value: ComponentValue, type: string): boolean =>
  value.kind === 'token' && value.token.type === type;

function trimmed(values: ComponentValue[]): ComponentValue[] {
  let from = 0;
  let to = values.length;
  while (from < to && isToken(values[from]!, 'whitespace')) from++;
  while (to > from && isToken(values[to - 1]!, 'whitespace')) to--;
  return values.slice(from, to);
}

function ownClasses(values: ComponentValue[]): string[] {
  const classes: string[] = [];
  for (let i = 0; i + 1 < values.length; i++) {
    const dot = values[i]!;
    const name = values[i + 1]!;
    if (
      dot.kind === 'token' &&
      dot.token.type === 'delim' &&
      dot.token.value === '.' &&
      name.kind === 'token' &&
      name.token.type === 'ident' &&
      name.start === dot.end
    ) {
      classes.push(name.token.value);
    }
  }
  return classes;
}

function namedClasses(values: ComponentValue[]): string[] {
  return [
    ...ownClasses(values),
    ...values.flatMap((value) =>
      isBlock(value) && value.open.type !== '{'
        ? namedClasses(value.children)
        : []
    ),
  ];
}

function nestsInParent(
  values: ComponentValue[],
  css: string,
  start: number,
  end: number
): boolean {
  const own = values.some(
    (value) =>
      value.kind === 'token' &&
      value.token.type === 'delim' &&
      value.token.value === '&'
  );
  return own || !css.slice(start, end).includes('&');
}

function selectorsOf(
  css: string,
  prelude: ComponentValue[],
  parent: readonly string[] | null
): SheetSelector[] {
  const selectors: SheetSelector[] = [];
  let part: ComponentValue[] = [];
  const flush = () => {
    const values = trimmed(part);
    part = [];
    if (values.length === 0) return;
    const start = values[0]!.start;
    const end = values[values.length - 1]!.end;
    const classes = ownClasses(values);
    if (parent !== null && nestsInParent(values, css, start, end)) {
      classes.push(...parent);
    }
    selectors.push({
      text: css.slice(start, end),
      start,
      end,
      classes,
      named: namedClasses(values),
    });
  };
  for (const value of prelude) {
    if (isToken(value, ',')) flush();
    else part.push(value);
  }
  flush();
  return selectors;
}

function commonClasses(selectors: SheetSelector[]): string[] {
  const [first, ...rest] = selectors;
  if (first === undefined) return [];
  return first.classes.filter((name) =>
    rest.every((selector) => selector.classes.includes(name))
  );
}

interface RuleBody {
  declarations: string[];
  children: SheetNode[];
}

function ruleBody(
  css: string,
  values: ComponentValue[],
  context: string[],
  parent: readonly string[] | null
): RuleBody {
  const declarations: string[] = [];
  const children: SheetNode[] = [];
  let part: ComponentValue[] = [];
  const flush = () => {
    const segment = trimmed(part);
    part = [];
    if (segment.length === 0) return;
    declarations.push(
      css.slice(segment[0]!.start, segment[segment.length - 1]!.end)
    );
  };
  for (const value of values) {
    if (isToken(value, ';')) {
      flush();
    } else if (isBlock(value) && value.open.type === '{') {
      const head = trimmed(part);
      part = [];
      const first = head[0];
      if (first === undefined) continue;
      if (first.kind === 'token' && first.token.type === 'at-keyword') {
        const name = first.token.value.toLowerCase();
        const text = css.slice(first.end, value.start).trim();
        const inner = [...context, `@${name} ${text}`];
        children.push({
          type: 'at',
          name,
          prelude: text,
          start: first.start,
          end: value.end,
          ...ruleBody(css, value.children, inner, parent),
        });
      } else {
        const selectors = selectorsOf(css, head, parent);
        children.push({
          type: 'style',
          start: first.start,
          end: value.end,
          selectors,
          context,
          ...ruleBody(css, value.children, context, commonClasses(selectors)),
        });
      }
    } else {
      part.push(value);
    }
  }
  flush();
  return { declarations, children };
}

export interface Sheet {
  css: string;
  rules: SheetNode[];
}

export function parseSheet(css: string): Sheet {
  return {
    css,
    rules: ruleBody(css, componentValues(tokenize(css)), [], null).children,
  };
}

export function addSelectedClasses(
  nodes: readonly SheetNode[],
  into: Set<string>,
  keep: (rule: Extract<SheetNode, { type: 'style' }>) => boolean = () => true
): Set<string> {
  eachStyleRule(nodes, (rule) => {
    if (!keep(rule)) return;
    for (const selector of rule.selectors) {
      for (const name of selector.classes) into.add(name);
    }
  });
  return into;
}

export function addNamedClasses(
  nodes: readonly SheetNode[],
  into: Set<string>,
  keep: (rule: Extract<SheetNode, { type: 'style' }>) => boolean = () => true
): Set<string> {
  eachStyleRule(nodes, (rule) => {
    if (!keep(rule)) return;
    for (const selector of rule.selectors) {
      for (const name of selector.named) into.add(name);
    }
  });
  return into;
}

export function eachStyleRule(
  nodes: readonly SheetNode[],
  visit: (rule: Extract<SheetNode, { type: 'style' }>) => void
): void {
  for (const node of nodes) {
    if (node.type === 'style') visit(node);
    eachStyleRule(node.children, visit);
  }
}

function cutSelectors(
  selectors: SheetSelector[],
  dead: boolean[],
  cuts: Array<[number, number]>
): void {
  if (!dead.some(Boolean) || dead.every(Boolean)) return;
  for (let a = 0; a < dead.length; a++) {
    if (!dead[a]) continue;
    let b = a;
    while (b + 1 < dead.length && dead[b + 1]) b++;
    cuts.push(
      b + 1 < selectors.length
        ? [selectors[a]!.start, selectors[b + 1]!.start]
        : [selectors[a - 1]!.end, selectors[b]!.end]
    );
    a = b;
  }
}

const CONDITIONAL_AT_RULES = new Set(['media', 'supports', 'container']);

export function withoutSelectors(
  sheet: Sheet,
  drop: (
    selector: SheetSelector,
    rule: Extract<SheetNode, { type: 'style' }>
  ) => boolean,
  dropAt: (rule: Extract<SheetNode, { type: 'at' }>) => boolean = () => false
): string | null {
  const { css } = sheet;
  const cuts: Array<[number, number]> = [];
  const goes = (node: SheetNode): boolean => {
    if (node.type === 'at' && dropAt(node)) return true;
    const gone = node.children.filter(goes);
    const emptied = gone.length === node.children.length;
    if (node.type === 'at') {
      if (
        emptied &&
        gone.length > 0 &&
        node.declarations.length === 0 &&
        CONDITIONAL_AT_RULES.has(node.name)
      ) {
        return true;
      }
    } else {
      const dead = node.selectors.map((selector) => drop(selector, node));
      if (dead.every(Boolean) && emptied) return true;
      cutSelectors(node.selectors, dead, cuts);
    }
    for (const child of gone) cuts.push([child.start, child.end]);
    return false;
  };
  for (const node of sheet.rules) {
    if (goes(node)) cuts.push([node.start, node.end]);
  }
  if (cuts.length === 0) return null;
  cuts.sort((a, b) => a[0] - b[0]);
  let text = '';
  let from = 0;
  for (const [start, end] of cuts) {
    if (start < from) continue;
    text += css.slice(from, start);
    from = end;
  }
  return text + css.slice(from);
}

export interface Sizes {
  raw: number;
  gzip: number;
  brotli: number;
}

export function gzipSize(text: string): number {
  return gzipSync(Buffer.from(text), { level: 9 }).length;
}

const brotli = promisify(brotliCompress);

export async function brotliSize(text: string): Promise<number> {
  const bytes = Buffer.from(text);
  const compressed = await brotli(bytes, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_LGWIN]: 22,
      [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
    },
  });
  return compressed.length;
}
