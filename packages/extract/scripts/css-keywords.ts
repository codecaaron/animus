import { definitionSyntax, type DSNode } from 'css-tree';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(import.meta.dirname, '../../..');

export const KEYWORD_FILE = join(
  ROOT,
  'packages/extract/crates/extractor/src/css_keywords.json'
);

export const SPECIFICATION_TYPES_FILE = join(
  ROOT,
  'packages/core/src/types/specification-properties.ts'
);

export const UNITLESS_FILE = join(ROOT, 'packages/properties/src/unitless.ts');

export const ZERO_LENGTHS_FILE = join(
  ROOT,
  'packages/properties/src/zero-lengths.ts'
);

export const VALUE_GRAMMAR_FILE = join(
  ROOT,
  'packages/extract/crates/extractor/src/value_grammar.json'
);

export interface CssKeywords {
  globals: string[];
  properties: Record<string, string[]>;
  propertyNames: string[];
}

const PROBE_DIAGNOSTIC =
  /probe\.ts\((\d+),14\): error TS2322: Type 'unique symbol' is not assignable to type '(.*)'\.$/;

interface ToolRun {
  error?: Error;
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string | null;
  stderr: string | null;
}

function checkExit(tool: string, run: ToolRun, expected: number): void {
  if (run.error) {
    throw new Error(
      `css-keywords: ${tool} could not run: ${run.error.message}`
    );
  }
  if (run.status !== expected) {
    const ended =
      run.status === null ? `signal ${run.signal}` : `status ${run.status}`;
    throw new Error(
      `css-keywords: ${tool} ended with ${ended}, expected ${expected}\n` +
        `${run.stdout ?? ''}${run.stderr ?? ''}`
    );
  }
}

const PROBE_KEY = '~probe';

function mappedKeys(printed: string): string[] {
  const body = /\{(.*)\}/.exec(printed)?.[1] ?? '';
  return body
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
    .map((entry) => {
      const key = entry.slice(0, entry.lastIndexOf(':')).trim();
      return key.startsWith('"') ? String(JSON.parse(key)) : key;
    })
    .filter((key) => key !== PROBE_KEY);
}

function probeLiterals(
  run: ToolRun,
  firstLine: number,
  declarations: string[]
): string[][] {
  checkExit('tsc', run, 1);
  if (run.stderr?.trim()) {
    throw new Error(`css-keywords: tsc wrote to stderr: ${run.stderr}`);
  }
  const unions: (string[] | undefined)[] = declarations.map(() => undefined);
  for (const line of (run.stdout ?? '').split('\n')) {
    if (line.trim() === '') continue;
    const match = PROBE_DIAGNOSTIC.exec(line);
    const index = match ? Number(match[1]) - firstLine : -1;
    if (!match || index < 0 || index >= declarations.length) {
      throw new Error(`css-keywords: unexpected compiler output: ${line}`);
    }
    if (unions[index]) {
      throw new Error(
        `css-keywords: two diagnostics for probe ${index} (${declarations[index]}): ${line}`
      );
    }
    unions[index] = mappedKeys(match[2]);
  }
  return unions.map((union, index) => {
    if (union === undefined) {
      throw new Error(
        `css-keywords: no diagnostic for probe ${index} (${declarations[index]}); ` +
          'its type admits Symbol(), for example because it became any'
      );
    }
    return union;
  });
}

export function checkFormatterRun(run: ToolRun): void {
  checkExit('vp fmt', run, 0);
}

export function formatted(file: string, text: string): string {
  const run = spawnSync(
    join(ROOT, 'node_modules/.bin/vp'),
    ['fmt', `--stdin-filepath=${relative(ROOT, file)}`],
    { cwd: ROOT, encoding: 'utf8', input: text }
  );
  checkFormatterRun(run);
  return run.stdout;
}

interface SpecificationFeature {
  name: string;
  legacyAliasOf?: string;
  syntax?: string;
  styleDeclaration?: string[];
}

interface SpecificationCss {
  properties: SpecificationFeature[];
  types: SpecificationFeature[];
}

interface ValueSyntax {
  keywords: ReadonlySet<string>;
  empty: boolean;
  length: boolean;
  number: boolean;
  lengths: boolean;
  foreign: boolean;
}

const OPAQUE: ValueSyntax = {
  keywords: new Set(),
  empty: false,
  length: false,
  number: false,
  lengths: false,
  foreign: false,
};

const FOREIGN: ValueSyntax = { ...OPAQUE, foreign: true };

const LENGTH: ValueSyntax = { ...OPAQUE, length: true, lengths: true };

const NUMBER: ValueSyntax = { ...OPAQUE, number: true };

const BASE_TYPES = new Map<string, ValueSyntax>([
  ['length', LENGTH],
  ['length-percentage', LENGTH],
  ['percentage', OPAQUE],
  ['timeline-range-name', OPAQUE],
  ['number', NUMBER],
  ['integer', NUMBER],
]);

const NUMERIC_KEYWORD = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

const IDENTIFIER = /^-?[A-Za-z_][\w-]*$/;

function outsideFunctions(terms: DSNode[]): DSNode[] {
  const kept: DSNode[] = [];
  let depth = 0;
  for (const term of terms) {
    if (term.type === 'Function') {
      if (depth === 0) kept.push(term);
      depth++;
    } else if (depth > 0) {
      if (term.type === 'Token' && term.value === ')') depth--;
    } else {
      kept.push(term);
    }
  }
  return kept;
}

function components(terms: ValueSyntax[]) {
  return {
    number: terms.some((term) => term.number),
    lengths: terms.some((term) => term.lengths),
    foreign: terms.some((term) => term.foreign),
  };
}

function alone(terms: ValueSyntax[]): ValueSyntax {
  const keywords = new Set<string>();
  let length = false;
  terms.forEach((term, index) => {
    if (!terms.every((other, at) => at === index || other.empty)) return;
    for (const keyword of term.keywords) keywords.add(keyword);
    length ||= term.length;
  });
  return {
    keywords,
    empty: terms.every((term) => term.empty),
    length,
    ...components(terms),
  };
}

function anyOf(terms: ValueSyntax[]): ValueSyntax {
  return {
    keywords: new Set(terms.flatMap((term) => [...term.keywords])),
    empty: terms.some((term) => term.empty),
    length: terms.some((term) => term.length),
    ...components(terms),
  };
}

interface Grammar {
  css: SpecificationCss;
  syntaxOf: (property: string) => ValueSyntax;
  sources: ReadonlyMap<string, string | undefined>;
}

function valueSyntaxes(
  css: SpecificationCss,
  opaque: ReadonlySet<string> = new Set()
): Grammar {
  const sources = new Map<string, string | undefined>();
  for (const type of css.types) sources.set(`<${type.name}>`, type.syntax);
  for (const property of css.properties) {
    sources.set(`<'${property.name}'>`, property.syntax);
  }
  const resolved = new Map<string, ValueSyntax>();
  const reference = (key: string): ValueSyntax => {
    const known = resolved.get(key);
    if (known) return known;
    resolved.set(key, OPAQUE);
    const source = sources.get(key);
    const syntax =
      source === undefined
        ? FOREIGN
        : summarize(definitionSyntax.parse(source));
    resolved.set(key, syntax);
    return syntax;
  };
  const summarize = (node: DSNode): ValueSyntax => {
    switch (node.type) {
      case 'Keyword':
        return {
          ...OPAQUE,
          keywords: new Set([node.name]),
          number: NUMERIC_KEYWORD.test(node.name),
        };
      case 'Type':
        if (opaque.has(node.name)) return FOREIGN;
        return BASE_TYPES.get(node.name) ?? reference(`<${node.name}>`);
      case 'Property':
        return reference(`<'${node.name}'>`);
      case 'Multiplier': {
        const term = summarize(node.term);
        const single = node.min <= 1 && (node.max === 0 || node.max >= 1);
        return {
          ...term,
          keywords: single || term.empty ? term.keywords : new Set(),
          empty: node.min === 0 || term.empty,
          length: single && term.length,
        };
      }
      case 'Group': {
        const terms = outsideFunctions(node.terms).map(summarize);
        const group =
          node.combinator === '|' || node.combinator === '||'
            ? anyOf(terms)
            : alone(terms);
        return node.disallowEmpty ? { ...group, empty: false } : group;
      }
      default:
        return OPAQUE;
    }
  };
  return { css, sources, syntaxOf: (property) => reference(`<'${property}'>`) };
}

let grammar: Grammar | undefined;

function specificationGrammar(): Grammar {
  grammar ??= valueSyntaxes(
    packageJson<SpecificationCss>(import.meta.resolve('@webref/css/css.json'))
  );
  return grammar;
}

function styleKey({ name, styleDeclaration = [] }: SpecificationFeature) {
  const key = styleDeclaration.find((attribute) => !attribute.includes('-'));
  if (key === undefined) {
    throw new Error(`css-keywords: ${name} has no camel-cased attribute`);
  }
  return key;
}

function packageJson<T>(url: string): T {
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
}

interface WebFeatures {
  features: Record<
    string,
    {
      status?: {
        by_compat_key?: Record<string, { support: Record<string, string> }>;
      };
    }
  >;
}

const SHIPPED_PROPERTY = /^css\.properties\.([a-z-]+)$/;

function shippedPropertyNames(): ReadonlySet<string> {
  const { features } = packageJson<WebFeatures>(
    import.meta.resolve('web-features/data.json')
  );
  const shipped = new Set<string>();
  for (const feature of Object.values(features)) {
    const statuses = Object.entries(feature.status?.by_compat_key ?? {});
    for (const [key, { support }] of statuses) {
      const property = SHIPPED_PROPERTY.exec(key)?.[1];
      if (property && Object.keys(support).length > 0) shipped.add(property);
    }
  }
  return shipped;
}

function csstypePropertyNames(): ReadonlySet<string> {
  const [names] = literalUnions(
    [`import type { CsstypeProperties } from '${SYSTEM}/types/properties';`],
    ['keyof CsstypeProperties']
  );
  if (names.length === 0) {
    throw new Error('css-keywords: the csstype property list is empty');
  }
  return new Set(names);
}

function memberType(syntax: ValueSyntax): string {
  return [
    'Globals',
    ...(syntax.length ? ['Overrides'] : []),
    ...[...syntax.keywords].sort().map((keyword) => `'${keyword}'`),
    '(string & {})',
    'undefined',
  ].join(' | ');
}

function specificationOnly(): SpecificationFeature[] {
  const { css } = specificationGrammar();
  const known = csstypePropertyNames();
  const shipped = shippedPropertyNames();
  return [...css.properties]
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .filter(
      (property) => !known.has(styleKey(property)) && shipped.has(property.name)
    );
}

export function renderSpecificationProperties(): string {
  const { syntaxOf } = specificationGrammar();
  const members = specificationOnly().map(
    (property) =>
      `  ${styleKey(property)}?: ${memberType(syntaxOf(property.name))};`
  );
  const types = [
    '/* oxlint-disable anti-slop/no-shape-in-symbol-names */',
    "import type { Globals } from 'csstype';",
    '',
    'export interface SpecificationProperties<Overrides = (string & {}) | 0> {',
    ...members,
    '}',
    '',
  ].join('\n');
  return formatted(SPECIFICATION_TYPES_FILE, types);
}

function takesNumbers({ name, syntax }: SpecificationFeature): boolean {
  return syntax !== undefined && specificationGrammar().syntaxOf(name).number;
}

function withConstant(file: string, name: string, items: string[]): string {
  const source = readFileSync(file, 'utf8');
  const declaration = new RegExp(`const ${name} = \\[[^\\]]*\\] as const;`);
  if (!declaration.test(source)) {
    throw new Error(`css-keywords: ${file} declares no ${name}`);
  }
  const literal = [
    `const ${name} = [`,
    ...items.map((item) => `  '${item}',`),
    '] as const;',
  ].join('\n');
  return formatted(
    file,
    source.replace(declaration, () => literal)
  );
}

export function renderUnitless(): string {
  const unitless = specificationGrammar()
    .css.properties.filter(takesNumbers)
    .map(({ name }) => name)
    .sort();
  return withConstant(
    UNITLESS_FILE,
    'SPECIFICATION_UNITLESS_PROPERTIES',
    unitless
  );
}

export function renderZeroLengths(): string {
  const { syntaxOf } = specificationGrammar();
  const zeroLengths = specificationOnly()
    .filter(({ name }) => {
      const syntax = syntaxOf(name);
      return syntax.length && !syntax.number && !syntax.foreign;
    })
    .map(styleKey);
  return withConstant(
    ZERO_LENGTHS_FILE,
    'SPECIFICATION_ZERO_LENGTH_PROPERTIES',
    zeroLengths
  );
}

type GrammarNode =
  | {
      type: 'Group';
      combinator: string;
      disallowEmpty: boolean;
      terms: GrammarNode[];
    }
  | {
      type: 'Multiplier';
      min: number;
      max: number;
      comma: boolean;
      term: GrammarNode;
    }
  | { type: 'Keyword' | 'Type' | 'Property' | 'Function'; name: string }
  | { type: 'Token'; value: string }
  | { type: string };

interface ValueGrammar {
  properties: Record<string, GrammarNode>;
  references: Record<string, GrammarNode>;
}

export function deriveValueGrammar(): ValueGrammar {
  const { css, sources, syntaxOf } = specificationGrammar();
  const references: Record<string, GrammarNode> = {};
  const referred = new Set<string>();
  const pending: string[] = [];
  const refer = (key: string) => {
    if (sources.get(key) !== undefined && !referred.has(key)) {
      referred.add(key);
      pending.push(key);
    }
  };
  const compact = (node: DSNode): GrammarNode => {
    switch (node.type) {
      case 'Group':
        return {
          type: 'Group',
          combinator: node.combinator,
          disallowEmpty: node.disallowEmpty,
          terms: outsideFunctions(node.terms).map(compact),
        };
      case 'Multiplier':
        return {
          type: 'Multiplier',
          min: node.min,
          max: node.max,
          comma: node.comma,
          term: compact(node.term),
        };
      case 'Type':
        refer(`<${node.name}>`);
        return { type: node.type, name: node.name };
      case 'Property':
        refer(`<'${node.name}'>`);
        return { type: node.type, name: node.name };
      case 'Keyword':
      case 'Function':
        return { type: node.type, name: node.name };
      case 'Token':
        return { type: 'Token', value: node.value };
      default:
        return { type: node.type };
    }
  };
  const parse = (key: string) =>
    compact(definitionSyntax.parse(sources.get(key) ?? ''));
  const properties: Record<string, GrammarNode> = {};
  for (const property of [...css.properties].sort((a, b) =>
    a.name < b.name ? -1 : 1
  )) {
    const syntax = takesNumbers(property) && syntaxOf(property.name);
    if (syntax && syntax.lengths) {
      properties[property.name] = parse(`<'${property.name}'>`);
    }
  }
  for (let key = pending.pop(); key !== undefined; key = pending.pop()) {
    references[key] = parse(key);
  }
  return {
    properties,
    references: Object.fromEntries(
      Object.entries(references).sort(([a], [b]) => (a < b ? -1 : 1))
    ),
  };
}

interface SupportStatement {
  version_added?: string | boolean | null;
  flags?: object[];
  prefix?: string;
  alternative_name?: string;
}

interface CompatFeature {
  __compat?: {
    support?: Record<string, SupportStatement | SupportStatement[]>;
  };
  [value: string]: CompatFeature | CompatFeature['__compat'];
}

interface CompatData {
  css: { properties: Record<string, CompatFeature> };
}

function shipsUnderItsName(statement: SupportStatement): boolean {
  const added = statement.version_added;
  return (
    (added === true || (typeof added === 'string' && added !== 'preview')) &&
    statement.flags === undefined &&
    statement.prefix === undefined &&
    statement.alternative_name === undefined
  );
}

function shippedValue(
  compat: CompatData,
  property: string,
  keyword: string
): boolean {
  const value = compat.css.properties[property]?.[keyword] as
    | CompatFeature
    | undefined;
  return Object.values(value?.__compat?.support ?? {}).some((support) =>
    [support].flat().some(shipsUnderItsName)
  );
}

function specificationKeywords(): ReadonlyMap<string, string[]> {
  const { css } = specificationGrammar();
  const { syntaxOf } = valueSyntaxes(css, new Set(['color']));
  const compat = packageJson<CompatData>(
    import.meta.resolve('@mdn/browser-compat-data')
  );
  return new Map(
    css.properties
      .filter(({ syntax }) => syntax !== undefined)
      .map((property) => [
        styleKey(property),
        [...syntaxOf(property.name).keywords].filter(
          (keyword) =>
            IDENTIFIER.test(keyword) &&
            shippedValue(
              compat,
              property.legacyAliasOf ?? property.name,
              keyword
            )
        ),
      ])
  );
}

function literalUnions(header: string[], declarations: string[]): string[][] {
  const dir = mkdtempSync(join(tmpdir(), 'css-keywords-'));
  try {
    writeFileSync(
      join(dir, 'probe.ts'),
      [
        ...header,
        ...declarations.map(
          (type, i) =>
            `export const k${i}: { [K in ${type} | '${PROBE_KEY}']: 0 } | 0n = Symbol();`
        ),
      ].join('\n') + '\n'
    );
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        extends: join(ROOT, 'tsconfig.json'),
        compilerOptions: { noEmit: true, noErrorTruncation: true, types: [] },
        files: [join(dir, 'probe.ts')],
      })
    );
    const run = spawnSync(
      join(ROOT, 'node_modules/.bin/tsc'),
      ['-p', join(dir, 'tsconfig.json')],
      { cwd: dir, encoding: 'utf8' }
    );
    return probeLiterals(run, header.length + 1, declarations);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const SYSTEM = join(ROOT, 'packages/core/src');

export function deriveCssKeywords(): CssKeywords {
  const [names] = literalUnions(
    [`import type { PropertyTypes } from '${SYSTEM}/types/properties';`],
    ['Exclude<keyof PropertyTypes, `--${string}`>']
  );
  if (names.length === 0) {
    throw new Error('css-keywords: the property list could not be derived');
  }
  const unions = literalUnions(
    [
      `import type { PropertyValues } from '${SYSTEM}/types/config';`,
      'type Literal<T> = T extends string ? ({} extends Record<T, 1> ? never : T) : never;',
    ],
    names.map(
      (name) => `Literal<PropertyValues<{ property: '${name}' }, false>>`
    )
  );
  const admitting = unions.filter((union) => union.length > 0);
  const globals = admitting[0].filter((keyword) =>
    admitting.every((union) => union.includes(keyword))
  );
  const specified = specificationKeywords();
  const properties: Record<string, string[]> = {};
  names.forEach((name, i) => {
    const own = unions[i].filter((keyword) => !globals.includes(keyword));
    const spelled = new Set(
      [...globals, ...own].map((keyword) => keyword.toLowerCase())
    );
    const added = (specified.get(name) ?? []).filter(
      (keyword) => !spelled.has(keyword.toLowerCase())
    );
    const all = [...own, ...added.sort()];
    if (all.length > 0) properties[name] = all;
  });
  return {
    globals,
    properties: Object.fromEntries(
      Object.entries(properties).sort(([a], [b]) => (a < b ? -1 : 1))
    ),
    propertyNames: [...names].sort(),
  };
}

function jsonText(file: string, value: ValueGrammar | CssKeywords): string {
  return formatted(file, `${JSON.stringify(value, null, 2)}\n`);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const outputs: [string, () => string][] = [
    [SPECIFICATION_TYPES_FILE, renderSpecificationProperties],
    [UNITLESS_FILE, renderUnitless],
    [ZERO_LENGTHS_FILE, renderZeroLengths],
    [
      VALUE_GRAMMAR_FILE,
      () => jsonText(VALUE_GRAMMAR_FILE, deriveValueGrammar()),
    ],
    [KEYWORD_FILE, () => jsonText(KEYWORD_FILE, deriveCssKeywords())],
  ];
  const check = process.argv.includes('--check');
  for (const [file, render] of outputs) {
    const text = render();
    if (!check) {
      writeFileSync(file, text);
    } else if (readFileSync(file, 'utf8') !== text) {
      // oxlint-disable-next-line no-console
      console.error(`css-keywords: stale ${file}; run --write`);
      process.exit(1);
    }
  }
}
