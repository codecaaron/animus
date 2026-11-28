import { definitionSyntax, type DSNode } from 'css-tree';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

interface SpecificationFeature {
  name: string;
  logicalPropertyGroup?: string;
  longhands?: string[];
  legacyAliasOf?: string;
  syntax?: string;
  styleDeclaration?: string[];
}

interface SpecificationCss {
  properties: SpecificationFeature[];
  types: SpecificationFeature[];
  functions: SpecificationFeature[];
}

interface ValueSyntax {
  keywords: ReadonlySet<string>;
  empty: boolean;
  length: boolean;
  numeric: boolean;
  open: boolean;
  number: boolean;
  lengths: boolean;
  foreign: boolean;
  colour: boolean;
  plain: boolean;
  textual: boolean;
}

const OPAQUE: ValueSyntax = {
  keywords: new Set(),
  empty: false,
  length: false,
  numeric: false,
  open: false,
  number: false,
  lengths: false,
  foreign: false,
  colour: false,
  plain: false,
  textual: false,
};

const OPEN: ValueSyntax = { ...OPAQUE, open: true, plain: true };

const FOREIGN: ValueSyntax = { ...OPEN, foreign: true };

const LENGTH: ValueSyntax = {
  ...OPAQUE,
  length: true,
  lengths: true,
  plain: true,
};

const NUMBER: ValueSyntax = {
  ...OPAQUE,
  number: true,
  numeric: true,
  plain: true,
};

const BASE_TYPES = new Map<string, ValueSyntax>([
  ['length', LENGTH],
  ['length-percentage', { ...LENGTH, open: true }],
  ['percentage', OPEN],
  ['number', NUMBER],
  ['integer', NUMBER],
]);

const UNDEFINED_TYPE_REFERENCES: ReadonlyMap<string, readonly string[]> =
  new Map([
    [
      '@webref/css',
      [
        'age',
        'angle',
        'animation-action',
        'custom-ident',
        'dashed-ident',
        'decibel',
        'flex',
        'frequency',
        'gender',
        'hex-color',
        'id',
        'marker-ref',
        'resolution',
        'semitones',
        'string',
        'target-name',
        'time',
        'timeline-range-center-subject',
        'url-set',
        'voice-family-name',
      ],
    ],
    [
      'mdn-data',
      [
        'angle',
        'autospace',
        'custom-ident',
        'dashed-ident',
        'declaration-value',
        'flex',
        'hex-color',
        'resolution',
        'string',
        'time',
        'url',
        'x',
        'y',
      ],
    ],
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
    open: terms.some((term) => term.open),
    number: terms.some((term) => term.number),
    lengths: terms.some((term) => term.lengths),
    foreign: terms.some((term) => term.foreign),
  };
}

function alone(terms: ValueSyntax[]): ValueSyntax {
  const keywords = new Set<string>();
  let length = false;
  let numeric = false;
  let colour = false;
  let plain = false;
  let textual = false;
  terms.forEach((term, index) => {
    if (!terms.every((other, at) => at === index || other.empty)) return;
    for (const keyword of term.keywords) keywords.add(keyword);
    length ||= term.length;
    numeric ||= term.numeric;
    colour ||= term.colour;
    plain ||= term.plain;
    textual ||= term.textual;
  });
  const parts = components(terms);
  return {
    keywords,
    empty: terms.every((term) => term.empty),
    length,
    numeric,
    colour,
    plain,
    textual,
    ...parts,
    open: parts.open || terms.length > 1,
  };
}

function anyOf(terms: ValueSyntax[]): ValueSyntax {
  return {
    keywords: new Set(terms.flatMap((term) => [...term.keywords])),
    empty: terms.some((term) => term.empty),
    length: terms.some((term) => term.length),
    numeric: terms.some((term) => term.numeric),
    colour: terms.some((term) => term.colour),
    plain: terms.some((term) => term.plain),
    textual: terms.some((term) => term.textual),
    ...components(terms),
  };
}

interface Grammar {
  css: SpecificationCss;
  syntaxOf: (property: string) => ValueSyntax;
  sources: ReadonlyMap<string, string | undefined>;
}

function syntaxSummaries(
  source: string,
  definition: (key: string) => DSNode | undefined,
  opaque: ReadonlySet<string> = new Set()
): (key: string) => ValueSyntax {
  const resolved = new Map<string, ValueSyntax>();
  const resolving: string[] = [];
  const reference = (key: string): ValueSyntax => {
    const known = resolved.get(key);
    if (known) return known;
    if (resolving.includes(key)) {
      throw new Error(
        `css-keywords: ${source} grammar reference cycle: ${[...resolving.slice(resolving.indexOf(key)), key].join(' -> ')}`
      );
    }
    resolving.push(key);
    const node = definition(key);
    let syntax: ValueSyntax;
    if (node !== undefined) {
      syntax = summarize(node);
    } else if (key === '<timeline-range-name>') {
      syntax = { ...OPEN, plain: false };
    } else if (
      key.endsWith('()>') ||
      UNDEFINED_TYPE_REFERENCES.get(source)?.includes(key.slice(1, -1))
    ) {
      syntax = FOREIGN;
    } else {
      throw new Error(
        `css-keywords: ${source} has no grammar for ${key}; list it in UNDEFINED_TYPE_REFERENCES only if the source references it without defining it`
      );
    }
    resolving.pop();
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
          numeric: NUMERIC_KEYWORD.test(node.name),
        };
      case 'Type': {
        if (node.name === 'color') {
          const colour = opaque.has('color') ? OPEN : reference('<color>');
          return { ...colour, colour: true, plain: false };
        }
        if (opaque.has(node.name)) return OPAQUE;
        const type = BASE_TYPES.get(node.name) ?? reference(`<${node.name}>`);
        return node.name === 'string' ? { ...type, textual: true } : type;
      }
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
          numeric: single && term.numeric,
          colour: single && term.colour,
          plain: single && term.plain,
          textual: single && term.textual,
          open: term.open || node.max === 0 || node.max > 1,
        };
      }
      case 'Group': {
        const terms = outsideFunctions(node.terms).map(summarize);
        const group =
          node.combinator === '|'
            ? anyOf(terms)
            : node.combinator === '||'
              ? { ...anyOf(terms), open: terms.length > 1 || anyOf(terms).open }
              : alone(terms);
        return node.disallowEmpty ? { ...group, empty: false } : group;
      }
      case 'Function':
        return OPEN;
      case 'Comma':
        return { ...OPAQUE, empty: true };
      case 'Token':
        return node.value === ',' ? { ...OPAQUE, empty: true } : OPAQUE;
      default:
        return OPAQUE;
    }
  };
  return reference;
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
  const reference = syntaxSummaries(
    '@webref/css',
    (key) => {
      const source = sources.get(key);
      return source === undefined ? undefined : definitionSyntax.parse(source);
    },
    opaque
  );
  return { css, sources, syntaxOf: (property) => reference(`<'${property}'>`) };
}

interface MdnSyntaxes {
  properties: Record<string, { syntax: string }>;
  types: Record<string, { syntax: string }>;
}

let mdnCache: MdnSyntaxes | undefined;

function mdnSyntaxes(): MdnSyntaxes {
  if (mdnCache) return mdnCache;
  const fromCssTree = createRequire(
    fileURLToPath(import.meta.resolve('css-tree'))
  );
  const read = (file: string): Record<string, { syntax: string }> =>
    JSON.parse(
      readFileSync(fromCssTree.resolve(`mdn-data/css/${file}`), 'utf8')
    );
  const mdn = {
    properties: read('properties.json'),
    types: read('syntaxes.json'),
  };
  if (Object.keys(mdn.properties).length === 0) {
    throw new Error('css-keywords: mdn-data lists no properties');
  }
  mdnCache = mdn;
  return mdn;
}

function establishedSyntaxes(
  opaque: ReadonlySet<string> = new Set()
): (property: string) => ValueSyntax | undefined {
  const { properties, types } = mdnSyntaxes();
  const reference = syntaxSummaries(
    'mdn-data',
    (key) => {
      const property = /^<'(.*)'>$/.exec(key)?.[1];
      const type = /^<(.*)>$/.exec(key)?.[1];
      const syntax =
        property !== undefined
          ? properties[property]?.syntax
          : type !== undefined
            ? types[type]?.syntax
            : undefined;
      return syntax === undefined ? undefined : definitionSyntax.parse(syntax);
    },
    opaque
  );
  return (property) =>
    properties[property] === undefined
      ? undefined
      : reference(`<'${property}'>`);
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

interface SupportStatement {
  alternative_name?: string;
  prefix?: string;
}

interface CompatData {
  css: {
    properties: Record<
      string,
      {
        __compat?: {
          support?: Record<string, SupportStatement | SupportStatement[]>;
        };
      }
    >;
  };
}

function alternativeNames(): ReadonlyMap<string, string> {
  const compat = packageJson<CompatData>(
    import.meta.resolve('@mdn/browser-compat-data')
  );
  const alternatives = new Map<string, string>();
  for (const [property, entry] of Object.entries(compat.css.properties)) {
    for (const support of Object.values(entry.__compat?.support ?? {})) {
      for (const statement of [support].flat()) {
        if (statement.alternative_name !== undefined) {
          alternatives.set(statement.alternative_name, property);
        }
        if (statement.prefix !== undefined) {
          alternatives.set(`${statement.prefix}${property}`, property);
        }
      }
    }
  }
  return alternatives;
}

const STAYS_CLOSED: ReadonlySet<string> = new Set([
  'color-interpolation',
  'column-width',
  'float',
  'initial-letter-align',
  'letter-spacing',
  'object-fit',
  'position',
  'stroke-linejoin',
  'text-align',
  'text-justify',
  'text-spacing-trim',
  'word-spacing',
]);

const COLOUR_KEYWORDS = ['currentColor', 'transparent'];

const GLOBALS = [
  '-moz-initial',
  'inherit',
  'initial',
  'revert',
  'revert-layer',
  'unset',
];

const VENDOR_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['-webkit-', 'Webkit'],
  ['-moz-', 'Moz'],
  ['-ms-', 'ms'],
  ['-o-', 'O'],
];

function camelKey(name: string): string {
  const vendor = VENDOR_KEYS.find(([prefix]) => name.startsWith(prefix));
  const rest = vendor ? name.slice(vendor[0].length) : name;
  const camel = rest.replace(/-([a-z])/g, (_, char: string) =>
    char.toUpperCase()
  );
  return vendor
    ? `${vendor[1]}${camel[0].toUpperCase()}${camel.slice(1)}`
    : camel;
}

const SIZE_GROUPS: ReadonlySet<string> = new Set([
  'border-width',
  'inset',
  'max-size',
  'min-size',
  'size',
]);

function isSize(name: string): boolean {
  const feature = specificationGrammar().css.properties.find(
    (property) => property.name === name
  );
  if (feature === undefined) return false;
  if (feature.logicalPropertyGroup !== undefined) {
    return SIZE_GROUPS.has(feature.logicalPropertyGroup);
  }
  return (
    feature.longhands !== undefined &&
    feature.longhands.length > 0 &&
    feature.longhands.every(isSize)
  );
}

function colourOnly(summaries: readonly (ValueSyntax | undefined)[]): boolean {
  const known = summaries.filter(
    (summary): summary is ValueSyntax => summary !== undefined
  );
  return (
    known.some((summary) => summary.colour) &&
    known.every(
      (summary) => !summary.length && !summary.numeric && !summary.textual
    )
  );
}

interface PropertyVocabulary {
  key: string;
  name: string;
  keywords: string[];
  length: boolean;
  numeric: boolean;
  unitless: boolean;
  open: boolean;
  size: boolean;
}

let vocabularyCache: PropertyVocabulary[] | undefined;

function propertyVocabulary(): PropertyVocabulary[] {
  if (vocabularyCache) return vocabularyCache;
  const { css } = specificationGrammar();
  const webref = new Map(
    css.properties.map((property) => [property.name, property])
  );
  const current = valueSyntaxes(css).syntaxOf;
  const currentColourless = valueSyntaxes(css, new Set(['color'])).syntaxOf;
  const established = establishedSyntaxes();
  const establishedColourless = establishedSyntaxes(new Set(['color']));
  const defined = (name: string) =>
    webref.get(name)?.syntax !== undefined || established(name) !== undefined;
  const bases = new Map<string, string>();
  const ungrammatical = new Set<string>();
  for (const [alternative, property] of alternativeNames()) {
    if (defined(alternative)) continue;
    if (
      webref.get(property)?.syntax !== undefined &&
      established(property) !== undefined
    ) {
      bases.set(alternative, property);
    } else {
      ungrammatical.add(alternative);
    }
  }
  const names = new Set([
    ...webref.keys(),
    ...Object.keys(mdnSyntaxes().properties),
    ...bases.keys(),
    ...ungrammatical,
  ]);
  const entries = new Map<string, PropertyVocabulary>();
  const usedClosures = new Set<string>();
  for (const name of [...names].sort()) {
    if (!/^-?[a-z][a-z-]*$/.test(name)) continue;
    const feature = webref.get(name);
    const base = bases.get(name) ?? feature?.legacyAliasOf ?? name;
    const key = feature ? styleKey(feature) : camelKey(name);
    if (entries.has(key)) continue;
    const lookups = ungrammatical.has(name) ? [] : [name, base];
    const grammarName = lookups.find(
      (candidate) => webref.get(candidate)?.syntax !== undefined
    );
    const establishedName = lookups.find(
      (candidate) => established(candidate) !== undefined
    );
    const summary = (
      syntaxes: (property: string) => ValueSyntax | undefined,
      property: string | undefined
    ) => (property === undefined ? undefined : syntaxes(property));
    const colour = colourOnly([
      summary(current, grammarName),
      summary(established, establishedName),
    ]);
    const own = summary(colour ? currentColourless : current, grammarName);
    const mdn = summary(
      colour ? establishedColourless : established,
      establishedName
    );
    let keywords = [
      ...new Set([...(own?.keywords ?? []), ...(mdn?.keywords ?? [])]),
    ].filter((keyword) => IDENTIFIER.test(keyword));
    const grammatical = own !== undefined || mdn !== undefined;
    const grammarOpen = Boolean(
      own?.open || mdn?.open || (mdn ?? own)?.numeric
    );
    if (STAYS_CLOSED.has(base) && grammarOpen && !colour) {
      usedClosures.add(base);
    }
    const open =
      colour || !grammatical || (!STAYS_CLOSED.has(base) && grammarOpen);
    if (colour) keywords = [...COLOUR_KEYWORDS, ...keywords];
    const spelled = new Set<string>(GLOBALS);
    keywords = keywords.filter((keyword) => {
      const lower = keyword.toLowerCase();
      if (spelled.has(lower) || spelled.has(keyword)) return false;
      spelled.add(lower);
      return true;
    });
    entries.set(key, {
      key,
      name,
      keywords: keywords.sort(),
      length: Boolean(own?.length || mdn?.length),
      numeric: Boolean(
        (mdn ?? own)?.numeric || (own?.numeric && mdn?.open !== false)
      ),
      unitless: Boolean(own?.number || mdn?.number),
      open,
      size: Boolean(own?.length || mdn?.length) && isSize(base),
    });
  }
  const unused = [...STAYS_CLOSED].filter((base) => !usedClosures.has(base));
  if (unused.length > 0) {
    throw new Error(
      `css-keywords: STAYS_CLOSED entries no longer change the output: ${unused.join(', ')}`
    );
  }
  vocabularyCache = [...entries.values()].sort((a, b) =>
    a.key < b.key ? -1 : 1
  );
  return vocabularyCache;
}

const ROOT = join(import.meta.dirname, '../../..');

export const KEYWORD_FILE = join(
  ROOT,
  'packages/extract/crates/extractor/src/css_keywords.json'
);

export const PROPERTY_TYPES_FILE = join(
  ROOT,
  'packages/core/src/types/css-properties.ts'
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
  sizeProperties: string[];
}

interface ToolRun {
  error?: Error;
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string | null;
  stderr: string | null;
}

export function checkFormatterRun(run: ToolRun): void {
  if (run.error) {
    throw new Error(`css-keywords: vp fmt could not run: ${run.error.message}`);
  }
  if (run.status !== 0) {
    const ended =
      run.status === null ? `signal ${run.signal}` : `status ${run.status}`;
    throw new Error(
      `css-keywords: vp fmt ended with ${ended}, expected 0\n` +
        `${run.stdout ?? ''}${run.stderr ?? ''}`
    );
  }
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

function quoted(keyword: string): string {
  return `'${keyword}'`;
}

export function renderPropertyTypes(): string {
  const members = propertyVocabulary().map(
    ({ key, keywords, length, numeric, open }) =>
      `  ${key}?: ${[
        'Globals',
        ...(length ? ['Overrides'] : []),
        ...keywords.map(quoted),
        ...(numeric ? ['(number & {})'] : []),
        ...(open ? ['(string & {})'] : ['Variable']),
        'undefined',
      ].join(' | ')};`
  );
  const sizes = propertyVocabulary()
    .filter(({ size }) => size)
    .map(({ key }) => quoted(key));
  const types = [
    '/* oxlint-disable anti-slop/no-shape-in-symbol-names */',
    `export type Globals = ${GLOBALS.map(quoted).join(' | ')};`,
    '',
    `export type SizeProperty = ${sizes.join(' | ')};`,
    '',
    'export interface CssProperties<Overrides = (string & {}) | 0, Variable = never> {',
    ...members,
    '}',
    '',
  ].join('\n');
  return formatted(PROPERTY_TYPES_FILE, types);
}

export function deriveCssKeywords(): CssKeywords {
  const vocabulary = propertyVocabulary();
  return {
    globals: [...GLOBALS],
    properties: Object.fromEntries(
      vocabulary
        .filter(({ keywords }) => keywords.length > 0)
        .map(({ key, keywords }) => [key, keywords])
    ),
    propertyNames: vocabulary.map(({ key }) => key),
    sizeProperties: vocabulary.filter(({ size }) => size).map(({ key }) => key),
  };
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
  const unitless = new Set([
    ...specificationGrammar()
      .css.properties.filter(takesNumbers)
      .map(({ name }) => name),
    ...propertyVocabulary()
      .filter((entry) => entry.unitless)
      .map(({ name }) => name),
  ]);
  return withConstant(
    UNITLESS_FILE,
    'SPECIFICATION_UNITLESS_PROPERTIES',
    [...unitless].sort()
  );
}

export function renderZeroLengths(): string {
  const { css, syntaxOf } = specificationGrammar();
  const included = new Set(propertyVocabulary().map(({ name }) => name));
  const kept = readFileSync(ZERO_LENGTHS_FILE, 'utf8').split(
    'export const ZERO_LENGTH_PROPERTIES'
  )[1];
  const handKept = new Set(
    [...(kept ?? '').matchAll(/'(\w+)'/g)].map((match) => match[1])
  );
  const zeroLengths = css.properties
    .filter(({ name, syntax: source }) => {
      if (!included.has(name) || source === undefined) return false;
      const syntax = syntaxOf(name);
      return syntax.length && !syntax.number && !syntax.foreign;
    })
    .map(styleKey)
    .filter((key) => !handKept.has(key))
    .sort();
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

function jsonText(file: string, value: ValueGrammar | CssKeywords): string {
  return formatted(file, `${JSON.stringify(value, null, 2)}\n`);
}

export const OUTPUTS: ReadonlyArray<readonly [string, () => string]> = [
  [PROPERTY_TYPES_FILE, renderPropertyTypes],
  [UNITLESS_FILE, renderUnitless],
  [ZERO_LENGTHS_FILE, renderZeroLengths],
  [
    VALUE_GRAMMAR_FILE,
    () => jsonText(VALUE_GRAMMAR_FILE, deriveValueGrammar()),
  ],
  [KEYWORD_FILE, () => jsonText(KEYWORD_FILE, deriveCssKeywords())],
];

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const check = process.argv.includes('--check');
  for (const [file, render] of OUTPUTS) {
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
