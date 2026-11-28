export const DEFAULT_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mdx',
] as const;

export type DefaultExtension = (typeof DEFAULT_EXTENSIONS)[number];

export const ENGINE_TRANSFORM_EXTENSIONS = [
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
] as const;

const ENGINE_TRANSFORM_RE = new RegExp(
  `\\.(?:${ENGINE_TRANSFORM_EXTENSIONS.join('|')})$`
);

export function isEngineTransformExtension(path: string): boolean {
  return ENGINE_TRANSFORM_RE.test(path);
}

export type MdxUsageSourceResult =
  | {
      kind: 'ok';
      source: string;
      synthesizedComponents: string[];
    }
  | { kind: 'error'; error: string };

const CONTAINER = String.raw`(?:[ \t]*(?:[-*+]|\d{1,9}[.)]|>)[ \t]+)*[ \t]*`;
const block = (pattern: string, flags = 'm') =>
  new RegExp(`^${CONTAINER}${pattern}`, flags);

const TABLE_ROW = /^ {0,3}\|?.*\|.*$/m;
const TABLE_DELIMITER = /^ {0,3}\|?\s*:?-+:?\s*\|/m;

const MARKDOWN_ELEMENTS: ReadonlyArray<[string, RegExp]> = [
  ['h1', new RegExp(`^${CONTAINER}#(?:\\s|$)|^ {0,3}=+[ \\t]*$`, 'm')],
  ['h2', new RegExp(`^${CONTAINER}##(?:\\s|$)|^ {0,3}-+[ \\t]*$`, 'm')],
  ['h3', block('###(?:\\s|$)')],
  ['h4', block('####(?:\\s|$)')],
  ['h5', block('#####(?:\\s|$)')],
  ['h6', block('######(?:\\s|$)')],
  ['blockquote', /^[ \t]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*>/m],
  ['ul', block('[-*+]\\s')],
  ['ol', block('\\d{1,9}[.)]\\s')],
  ['li', block('(?:[-*+]|\\d{1,9}[.)])\\s')],
  ['hr', block('([-*_])(?: *\\1){2,} *$')],
  ['pre', block('(?:`{3,}|~{3,})')],
  ['table', TABLE_ROW],
  ['thead', TABLE_DELIMITER],
  ['tbody', TABLE_DELIMITER],
  ['tr', TABLE_ROW],
  ['th', TABLE_DELIMITER],
  ['td', TABLE_ROW],
  ['p', /\S/],
  ['a', /\]\(|\]\[|^ {0,3}\[[^\]]+\]:/m],
  ['img', /!\[/],
  ['em', /(?:^|[^*])\*[^*\s]|(?:^|[^_\w])_[^_\s]/m],
  ['strong', /\*\*|__/],
  ['code', /`/],
  ['del', /~~/],
];

type MdxTokenizer = (
  source: string
) => ReturnType<typeof import('micromark').postprocess>;
let mdxTokenizer: MdxTokenizer | undefined;

function tokenizerForMdx(): MdxTokenizer {
  if (mdxTokenizer === undefined) {
    const micromark = require('micromark') as typeof import('micromark');
    const { mdxjs } =
      require('micromark-extension-mdxjs') as typeof import('micromark-extension-mdxjs');
    const extensions = [mdxjs({ addResult: false })];
    mdxTokenizer = (source) =>
      micromark.postprocess(
        micromark
          .parse({ extensions })
          .document()
          .write(micromark.preprocess()(source, undefined, true))
      );
  }
  return mdxTokenizer;
}

function flowBlocks(source: string, filename: string) {
  let events: ReturnType<MdxTokenizer>;
  try {
    events = tokenizerForMdx()(source);
  } catch (err) {
    if (!(err instanceof Error) || !('ruleId' in err && 'place' in err)) {
      throw err;
    }
    throw new MdxSyntaxError(`could not read ${filename}: ${err.message}`);
  }
  const esm: Array<[first: number, last: number]> = [];
  const code: Array<[first: number, last: number]> = [];
  for (const [kind, token] of events) {
    const type: string = token.type;
    const rows =
      type === 'mdxjsEsm' ? esm : type === 'codeFenced' ? code : undefined;
    if (kind === 'enter' && rows !== undefined) {
      rows.push([token.start.line - 1, token.end.line - 1]);
    }
  }
  return { esm, code };
}

function rowAt(rowStarts: readonly number[], at: number, from = 0): number {
  let row = from;
  while (row + 1 < rowStarts.length && rowStarts[row + 1]! <= at) row++;
  return row;
}
const TAG_START = /[A-Za-z_$>/]/;
const INLINE_SPECIAL = /[\\`{<]/g;
const BACKTICKS = /`+/y;
const TAG_NAME = /[^\s/>{]*/y;
const EXPRESSION_TAG = /<([A-Za-z_$][\w$.]*)/g;

function declaredNames(esm: string): Set<string> {
  const names = new Set<string>();
  for (const [, clause] of esm.matchAll(/\bimport\s+([^'"]*?)\s+from\b/g)) {
    const named = /\{([^}]*)\}/.exec(clause!)?.[1] ?? '';
    for (const entry of named.split(',')) {
      const local = entry
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (local) names.add(local.replace(/^type\s+/, ''));
    }
    const rest = clause!.replace(/\{[^}]*\}/, '');
    for (const [, local] of rest.matchAll(
      /(?:\*\s*as\s+)?([A-Za-z_$][\w$]*)/g
    )) {
      if (local !== 'as' && local !== 'type') names.add(local!);
    }
  }
  for (const [, name] of esm.matchAll(
    /\bexport\s+(?:const|let|var|function\*?|class|async\s+function)\s+([A-Za-z_$][\w$]*)/g
  )) {
    names.add(name!);
  }
  return names;
}

class MdxSyntaxError extends Error {}

function expressionEnd(source: string, start: number): number {
  let depth = 0;
  let at = start;
  while (at < source.length) {
    const char = source[at]!;
    if (char === '"' || char === "'") {
      at += 1;
      while (at < source.length && source[at] !== char) {
        if (source[at] === '\\') at += 1;
        at += 1;
      }
      if (at >= source.length) break;
    } else if (char === '`') {
      at += 1;
      while (at < source.length && source[at] !== '`') {
        if (source[at] === '\\') at += 1;
        else if (source.startsWith('${', at))
          at = expressionEnd(source, at + 1) - 1;
        at += 1;
      }
    } else if (source.startsWith('//', at)) {
      at = source.indexOf('\n', at);
      if (at === -1) break;
    } else if (source.startsWith('/*', at)) {
      at = source.indexOf('*/', at);
      if (at === -1) break;
      at += 1;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
    at += 1;
  }
  throw new MdxSyntaxError(`unclosed expression at offset ${start}`);
}

interface MdxTag {
  end: number;
  name: string;
  closing: boolean;
  selfClosing: boolean;
}

function tagAt(source: string, start: number): MdxTag {
  let at = start + 1;
  const closing = source[at] === '/';
  if (closing) at += 1;
  TAG_NAME.lastIndex = at;
  const name = TAG_NAME.exec(source)![0];
  at += name.length;
  while (at < source.length) {
    const char = source[at]!;
    if (char === '>') {
      return { end: at + 1, name, closing, selfClosing: false };
    }
    if (source.startsWith('/>', at)) {
      return { end: at + 2, name, closing, selfClosing: true };
    }
    if (char === '{') {
      at = expressionEnd(source, at);
      continue;
    }
    if (char === '"' || char === "'") {
      at = source.indexOf(char, at + 1);
      if (at === -1) break;
    }
    at += 1;
  }
  throw new MdxSyntaxError(`unclosed tag <${name}> at offset ${start}`);
}

function blank(text: string): string {
  return text.replace(/[^\n]/g, ' ');
}

function runs(
  count: number,
  inRun: (index: number) => boolean
): Array<[number, number]> {
  const found: Array<[number, number]> = [];
  for (let index = 0; index < count; index++) {
    if (!inRun(index)) continue;
    const first = index;
    while (index + 1 < count && inRun(index + 1)) index++;
    found.push([first, index]);
  }
  return found;
}

interface InlineScan {
  kept: string;
  markdown: string;
  tags: Array<[name: string, offset: number]>;
  depths: Array<[offset: number, open: number]>;
}

function scanInline(text: string, filename: string): InlineScan {
  let kept = '';
  let markdown = '';
  const tags: InlineScan['tags'] = [];
  const depths: InlineScan['depths'] = [];
  const open: string[] = [];
  let at = 0;
  const keep = (end: number) => {
    kept += text.slice(at, end);
    markdown += blank(text.slice(at, end));
    at = end;
  };
  const drop = (end: number) => {
    kept += blank(text.slice(at, end));
    markdown += text.slice(at, end);
    at = end;
  };
  while (at < text.length) {
    INLINE_SPECIAL.lastIndex = at;
    const special = INLINE_SPECIAL.exec(text);
    if (special === null) {
      drop(text.length);
      break;
    }
    drop(special.index);
    const char = text[at]!;
    if (char === '\\') {
      drop(Math.min(at + 2, text.length));
    } else if (char === '`') {
      BACKTICKS.lastIndex = at;
      const run = BACKTICKS.exec(text)![0];
      const close = text.indexOf(run, at + run.length);
      drop(close === -1 ? at + run.length : close + run.length);
    } else if (char === '{') {
      const end = expressionEnd(text, at);
      for (const match of text.slice(at, end).matchAll(EXPRESSION_TAG)) {
        tags.push([match[1]!, at + match.index]);
      }
      keep(end);
    } else if (char === '<' && TAG_START.test(text[at + 1] ?? '')) {
      const tag = tagAt(text, at);
      if (tag.closing) {
        if (open.pop() !== tag.name) {
          throw new MdxSyntaxError(
            `closing tag </${tag.name}> does not match an open element in ${filename}`
          );
        }
      } else {
        if (!tag.selfClosing) open.push(tag.name);
        if (tag.name !== '') tags.push([tag.name, at]);
      }
      depths.push([tag.end, open.length]);
      keep(tag.end);
    } else {
      drop(at + 1);
    }
  }
  if (open.length > 0) {
    throw new MdxSyntaxError(
      `unclosed element <${open[open.length - 1]}> in ${filename}`
    );
  }
  return { kept, markdown, tags, depths };
}

export function mdxUsageSource(
  source: string,
  filename: string
): MdxUsageSourceResult {
  try {
    return { kind: 'ok', ...mdxToTsx(source, filename) };
  } catch (err) {
    if (!(err instanceof MdxSyntaxError)) throw err;
    return { kind: 'error', error: err.message };
  }
}

function mdxToTsx(input: string, filename: string) {
  const source = input.replace(/\r(?!\n)/g, '\n');
  const lines = source.split('\n');
  const esm = lines.map(() => false);
  const inline = lines.map(() => false);
  const out = lines.map(blank);
  const markdown = lines.map(() => '');
  const tags: string[][] = lines.map(() => []);

  let line = 0;
  const delimiter = (text: string) => text.replace(/\r$/, '') === '---';
  if (delimiter(lines[0]!)) {
    const close = lines.findIndex((text, row) => row > 0 && delimiter(text));
    if (close !== -1) line = close + 1;
  }
  const rowStarts: number[] = [];
  for (let row = 0, at = 0; row < lines.length; row++) {
    rowStarts.push(at);
    at += lines[row]!.length + 1;
  }
  const body = lines
    .map((text, row) => (row < line ? blank(text) : text))
    .join('\n');
  const flow = flowBlocks(body, filename);
  const fenced = lines.map(() => false);
  for (const [first, last] of flow.code) {
    markdown[first] = '```';
    for (let row = first; row <= last; row++) fenced[row] = true;
  }
  const blocks = flow.esm;
  for (const [first, last] of blocks) {
    for (let row = first; row <= last; row++) {
      esm[row] = true;
      out[row] = lines[row]!;
    }
  }
  for (; line < lines.length; line++) {
    inline[line] = !esm[line] && !fenced[line];
  }

  const scan = scanInline(
    lines.map((text, row) => (inline[row] ? text : blank(text))).join('\n'),
    filename
  );
  const kept = scan.kept.split('\n');
  const written = scan.markdown.split('\n');
  for (let row = 0; row < lines.length; row++) {
    if (!inline[row]) continue;
    out[row] = kept[row]!;
    markdown[row] = written[row]!;
  }
  let tagRow = 0;
  for (const [name, offset] of scan.tags) {
    tagRow = rowAt(rowStarts, offset, tagRow);
    tags[tagRow]!.push(name);
  }
  const hoisted = new Set<number>();
  for (const [first, last] of blocks) {
    const open =
      scan.depths.findLast(([offset]) => offset <= rowStarts[first]!)?.[1] ?? 0;
    if (open === 0) continue;
    for (let row = first; row <= last; row++) {
      out[row] = blank(lines[row]!);
      hoisted.add(row);
    }
  }

  const declared = declaredNames(
    lines.filter((_, index) => esm[index]).join('\n')
  );
  const spelled = new Set(
    source.match(/[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*/gu)
  );
  let next = 0;
  const wrapperName = () => {
    let name = `_MDXContent${next++}`;
    while (spelled.has(name)) name = `_MDXContent${next++}`;
    return name;
  };
  const contents: string[] = [];
  for (const [start, end] of runs(
    lines.length,
    (row) => !esm[row] || hoisted.has(row)
  )) {
    const provided = [
      ...new Set(
        tags
          .slice(start, end + 1)
          .flat()
          .filter((tag) => tag.includes('.') || /^[A-Z]/.test(tag))
          .map((tag) => tag.split('.')[0]!)
          .filter((root) => !declared.has(root))
      ),
    ];
    const md = markdown.slice(start, end + 1).join('\n');
    const elements = MARKDOWN_ELEMENTS.filter(([, test]) => test.test(md)).map(
      ([name]) => name
    );
    if (
      out
        .slice(start, end + 1)
        .join('')
        .trim() === '' &&
      elements.length === 0
    ) {
      continue;
    }
    const name = wrapperName();
    contents.push(name);
    const defaults = elements
      .map((element) => `${element}: "${element}", `)
      .join('');
    out[start] =
      `function ${name}(props) { const _components = { ${defaults}...props.components }${provided.length ? `, { ${provided.join(', ')} } = _components` : ''}; return <>` +
      out[start];
    out[end] +=
      elements.map((element) => `<_components.${element} />`).join('') +
      '</>; }';
  }
  const content = contents.map((name) => `<${name} {...props} />`).join('');
  const layout = lines.findIndex(
    (row, index) => esm[index] && /^export\s+default\b/.test(row)
  );
  const asLayout = (row: string) =>
    row.replace(/^export\s+default\b/, 'const MDXLayout =');
  if (layout !== -1 && !hoisted.has(layout)) {
    out[layout] = asLayout(out[layout]!);
  }
  const moved = [...hoisted].map(
    (row) => `${row === layout ? asLayout(lines[row]!) : lines[row]}\n`
  );
  const wrapped = `<MDXLayout {...props}>${content}</MDXLayout>`;
  const render =
    layout !== -1
      ? `return ${wrapped};`
      : `const { wrapper: MDXLayout } = props.components || {}; return MDXLayout ? ${wrapped} : <>${content}</>;`;
  return {
    source: `${out.join('\n')}\n${moved.join('')}export default function MDXContent(props = {}) { ${render} }\n/* @mdx-source: ${filename} */\n`,
    synthesizedComponents: contents,
  };
}
