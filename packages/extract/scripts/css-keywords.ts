import { definitionSyntax, type DSNode } from 'css-tree';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

interface SpecificationFeature {
  name: string;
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
};

const OPEN: ValueSyntax = { ...OPAQUE, open: true };

const FOREIGN: ValueSyntax = { ...OPEN, foreign: true };

const LENGTH: ValueSyntax = { ...OPAQUE, length: true, lengths: true };

const NUMBER: ValueSyntax = { ...OPAQUE, number: true, numeric: true };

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
        'flex',
        'hex-color',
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
  terms.forEach((term, index) => {
    if (!terms.every((other, at) => at === index || other.empty)) return;
    for (const keyword of term.keywords) keywords.add(keyword);
    length ||= term.length;
    numeric ||= term.numeric;
  });
  const parts = components(terms);
  return {
    keywords,
    empty: terms.every((term) => term.empty),
    length,
    numeric,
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
  const reference = (key: string): ValueSyntax => {
    const known = resolved.get(key);
    if (known) return known;
    resolved.set(key, OPAQUE);
    const node = definition(key);
    let syntax: ValueSyntax;
    if (node !== undefined) {
      syntax = summarize(node);
    } else if (key === '<timeline-range-name>') {
      syntax = OPEN;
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
      case 'Type':
        if (opaque.has(node.name)) return OPAQUE;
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
          numeric: single && term.numeric,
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

interface WebFeatures {
  features: Record<
    string,
    {
      status?: {
        by_compat_key?: Record<
          string,
          { baseline?: string | false; support: Record<string, string> }
        >;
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

interface SupportStatement {
  version_added?: string | boolean | null;
  version_removed?: string | boolean | null;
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
  browsers: Record<string, { releases: Record<string, { status: string }> }>;
  css: { properties: Record<string, CompatFeature> };
}

let compat: CompatData | undefined;

function compatData(): CompatData {
  compat ??= packageJson<CompatData>(
    import.meta.resolve('@mdn/browser-compat-data')
  );
  return compat;
}

function released(statement: SupportStatement): boolean {
  const added = statement.version_added;
  return (
    (added === true || (typeof added === 'string' && added !== 'preview')) &&
    statement.flags === undefined
  );
}

function shipsUnderItsName(statement: SupportStatement): boolean {
  return (
    released(statement) &&
    statement.prefix === undefined &&
    statement.alternative_name === undefined
  );
}

let currentBrowsers: ReadonlySet<string> | undefined;

function currentStatements(
  feature: CompatFeature | undefined
): SupportStatement[] {
  currentBrowsers ??= new Set(
    Object.entries(compatData().browsers)
      .filter(([, browser]) =>
        Object.values(browser.releases).some(
          (release) => release.status === 'current'
        )
      )
      .map(([name]) => name)
  );
  const browsers = currentBrowsers;
  return Object.entries(feature?.__compat?.support ?? {})
    .filter(([browser]) => browsers.has(browser))
    .flatMap(([, support]) => [support].flat())
    .filter((statement) => released(statement) && !statement.version_removed);
}

type ValueStatus = 'shipped' | 'unshipped' | 'unrecorded';

function valueStatus(property: string, keyword: string): ValueStatus {
  const value = compatData().css.properties[property]?.[keyword] as
    | CompatFeature
    | undefined;
  if (value?.__compat === undefined) return 'unrecorded';
  return currentStatements(value).some(shipsUnderItsName)
    ? 'shipped'
    : 'unshipped';
}

const VENDOR = /^-(webkit|moz|ms|o)-(.+)$/;

const DATA_SILENT_BROWSER_VERIFIED_PROPERTIES: ReadonlyMap<string, string> =
  new Map([
    ['-webkit-border-before-color', 'border-block-start-color'],
    ['-webkit-border-before-style', 'border-block-start-style'],
    ['-webkit-border-before-width', 'border-block-start-width'],
    ['-webkit-font-smoothing', '-webkit-font-smoothing'],
    ['-webkit-logical-height', 'block-size'],
    ['-webkit-logical-width', 'inline-size'],
  ]);

const TIMELINE_RANGE_NAMES = [
  'contain',
  'cover',
  'entry',
  'entry-crossing',
  'exit',
  'exit-crossing',
];

const DATA_SILENT_BROWSER_VERIFIED_KEYWORDS: ReadonlyMap<
  string,
  readonly string[]
> = new Map([
  [
    '-webkit-appearance',
    [
      '-apple-pay-button',
      'push-button',
      'slider-horizontal',
      'slider-vertical',
      'square-button',
    ],
  ],
  ['-webkit-mask', ['border', 'content', 'padding', 'text']],
  [
    '-webkit-mask-composite',
    [
      'clear',
      'copy',
      'destination-atop',
      'destination-in',
      'destination-out',
      'destination-over',
      'source-atop',
      'source-in',
      'source-out',
      'source-over',
      'xor',
    ],
  ],
  [
    '-webkit-font-smoothing',
    ['antialiased', 'auto', 'none', 'subpixel-antialiased'],
  ],
  ['-webkit-text-combine', ['horizontal', 'none']],
  ['animation-range', TIMELINE_RANGE_NAMES],
  ['animation-range-end', TIMELINE_RANGE_NAMES],
  ['animation-range-start', TIMELINE_RANGE_NAMES],
  ['color-rendering', ['optimizeQuality']],
  ['font-family', ['emoji', 'fangsong']],
  ['speak', ['none', 'normal', 'spell-out']],
  ['zoom', ['normal']],
]);

const MDN_DOCUMENTED_FIREFOX_ONLY_PROPERTIES: ReadonlyMap<
  string,
  readonly string[]
> = new Map([['-moz-osx-font-smoothing', ['auto', 'grayscale']]]);

const BROWSER_REJECTED_PROPERTIES: ReadonlySet<string> = new Set([
  '-ms-high-contrast-adjust',
  '-webkit-border-image-slice',
  '-webkit-font-variant-ligatures',
  '-webkit-max-inline-size',
  '-webkit-scroll-snap-type',
  'motion',
  'motion-distance',
  'motion-path',
  'motion-rotation',
  'offset-rotation',
]);

const BROWSER_REJECTED_KEYWORDS: ReadonlyMap<string, readonly string[]> =
  new Map([
    ['break-after', ['all', 'avoid-region', 'region']],
    ['break-before', ['all', 'avoid-region', 'region']],
    ['break-inside', ['avoid-region']],
    ['speak', ['always', 'auto', 'never']],
    ['stroke-linejoin', ['arcs']],
    ['text-align', ['-khtml-center', '-khtml-left', '-khtml-right']],
    ['vector-effect', ['fixed-position', 'non-rotation', 'non-scaling-size']],
  ]);

const STAYS_CLOSED: ReadonlySet<string> = new Set([
  'color-interpolation',
  'column-width',
  'flex-wrap',
  'float',
  'initial-letter-align',
  'letter-spacing',
  'margin-trim',
  'object-fit',
  'position',
  'stroke-linejoin',
  'text-align',
  'text-justify',
  'text-spacing-trim',
  'word-spacing',
]);

const COLOUR_KEYWORDS = ['currentColor', 'transparent'];

const PAINT_KEYWORDS = ['context-fill', 'context-stroke', 'none'];

const GLOBALS = [
  '-moz-initial',
  'inherit',
  'initial',
  'revert',
  'revert-layer',
  'unset',
];

let alternatives: ReadonlyMap<string, string> | undefined;

function alternativeOf(name: string): string | undefined {
  alternatives ??= new Map(
    Object.entries(compatData().css.properties).flatMap(([property, entry]) =>
      currentStatements(entry)
        .filter((statement) => statement.alternative_name !== undefined)
        .map((statement): [string, string] => [
          statement.alternative_name ?? '',
          property,
        ])
    )
  );
  return alternatives.get(name);
}

interface Origin {
  ships: boolean;
  base: string;
}

function originOf(name: string, aliasOf: string | undefined): Origin {
  const properties = compatData().css.properties;
  if (
    currentStatements(properties[name]).some(
      (statement) =>
        statement.prefix === undefined &&
        statement.alternative_name === undefined
    )
  ) {
    return { ships: true, base: aliasOf ?? name };
  }
  const vendor = VENDOR.exec(name);
  if (
    vendor &&
    currentStatements(properties[vendor[2]]).some(
      (statement) => statement.prefix === `-${vendor[1]}-`
    )
  ) {
    return { ships: true, base: vendor[2] };
  }
  const alternative = alternativeOf(name);
  if (alternative !== undefined) return { ships: true, base: alternative };
  return { ships: false, base: aliasOf ?? vendor?.[2] ?? name };
}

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

function isColourKey(key: string): boolean {
  return (
    key === 'color' ||
    key.endsWith('Color') ||
    key === 'fill' ||
    key === 'stroke'
  );
}

function vendorValues(
  name: string,
  property: string,
  keywords: readonly string[]
): string[] {
  const values = compatData().css.properties[property] ?? {};
  const own = VENDOR.exec(name)?.[1];
  const matches = (spelling: string) => {
    const vendor = VENDOR.exec(spelling)?.[1];
    return own === undefined || vendor === undefined || vendor === own;
  };
  return keywords.flatMap((keyword) =>
    currentStatements(values[keyword] as CompatFeature | undefined)
      .flatMap((statement) => [
        ...(statement.prefix ? [`${statement.prefix}${keyword}`] : []),
        ...(statement.alternative_name &&
        IDENTIFIER.test(statement.alternative_name)
          ? [statement.alternative_name]
          : []),
      ])
      .filter(matches)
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
}

let grammarKeywords: ReadonlySet<string> | undefined;

function keywordsInAnyGrammar(): ReadonlySet<string> {
  if (grammarKeywords) return grammarKeywords;
  const found = new Set<string>();
  const visit = (node: DSNode) => {
    if (node.type === 'Keyword') found.add(node.name);
    if (node.type === 'Multiplier') visit(node.term);
    if (node.type === 'Group') node.terms.forEach(visit);
  };
  const { css } = specificationGrammar();
  const { properties, types } = mdnSyntaxes();
  for (const syntax of [
    ...css.properties.map((property) => property.syntax),
    ...css.types.map((type) => type.syntax),
    ...Object.values(properties).map((entry) => entry.syntax),
    ...Object.values(types).map((entry) => entry.syntax),
  ]) {
    if (syntax !== undefined) visit(definitionSyntax.parse(syntax));
  }
  grammarKeywords = found;
  return found;
}

function recordedValues(property: string): string[] {
  const keywords = keywordsInAnyGrammar();
  const functions = new Set(
    specificationGrammar().css.functions.map(({ name }) =>
      name.replace(/\(\)$/, '')
    )
  );
  return Object.keys(compatData().css.properties[property] ?? {}).filter(
    (value) =>
      value !== '__compat' && keywords.has(value) && !functions.has(value)
  );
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
  const shipped = shippedPropertyNames();
  const names = new Set([
    ...webref.keys(),
    ...Object.keys(mdnSyntaxes().properties),
    ...DATA_SILENT_BROWSER_VERIFIED_PROPERTIES.keys(),
    ...Object.entries(compatData().css.properties).flatMap(
      ([property, entry]) => [
        property,
        ...currentStatements(entry).flatMap((statement) => [
          ...(statement.prefix ? [`${statement.prefix}${property}`] : []),
          ...(statement.alternative_name ? [statement.alternative_name] : []),
        ]),
      ]
    ),
  ]);
  const entries = new Map<string, PropertyVocabulary>();
  for (const name of [...names].sort()) {
    if (!/^-?[a-z][a-z-]*$/.test(name) || name === 'custom-property') continue;
    const feature = webref.get(name);
    if (BROWSER_REJECTED_PROPERTIES.has(name)) continue;
    const firefoxOnly = MDN_DOCUMENTED_FIREFOX_ONLY_PROPERTIES.get(name);
    const verified =
      DATA_SILENT_BROWSER_VERIFIED_PROPERTIES.get(name) ??
      (firefoxOnly === undefined ? undefined : name);
    const origin =
      verified === undefined
        ? originOf(name, feature?.legacyAliasOf)
        : { ships: true, base: verified };
    if (!origin.ships && !shipped.has(name)) continue;
    const key = feature ? styleKey(feature) : camelKey(name);
    if (entries.has(key)) continue;
    const grammarName = [name, origin.base].find(
      (candidate) => webref.get(candidate)?.syntax !== undefined
    );
    const establishedName = [name, origin.base].find(
      (candidate) => established(candidate) !== undefined
    );
    const colour = isColourKey(key);
    const summary = (
      syntaxes: (property: string) => ValueSyntax | undefined,
      property: string | undefined
    ) => (property === undefined ? undefined : syntaxes(property));
    const own = summary(colour ? currentColourless : current, grammarName);
    const mdn = summary(
      colour ? establishedColourless : established,
      establishedName
    );
    const candidates = new Set([
      ...(own?.keywords ?? []),
      ...(mdn?.keywords ?? []),
      ...recordedValues(origin.base),
    ]);
    let keywords = [...candidates].filter((keyword) => {
      if (!IDENTIFIER.test(keyword)) return false;
      const status = valueStatus(origin.base, keyword);
      if (status !== 'unrecorded') return status === 'shipped';
      return (
        (own !== undefined || mdn !== undefined) &&
        (own?.keywords.has(keyword) ?? true) &&
        (mdn?.keywords.has(keyword) ?? true)
      );
    });
    keywords.push(...vendorValues(name, origin.base, [...candidates]));
    keywords.push(
      ...(DATA_SILENT_BROWSER_VERIFIED_KEYWORDS.get(name) ?? []),
      ...(firefoxOnly ?? [])
    );
    const rejected = new Set(BROWSER_REJECTED_KEYWORDS.get(origin.base) ?? []);
    keywords = keywords.filter((keyword) => !rejected.has(keyword));
    const open =
      colour ||
      (own === undefined && mdn === undefined
        ? keywords.length === 0
        : !STAYS_CLOSED.has(origin.base) &&
          Boolean(own?.open || mdn?.open || (mdn ?? own)?.numeric));
    if (colour) {
      keywords = [
        ...COLOUR_KEYWORDS,
        ...(key === 'fill' || key === 'stroke' ? PAINT_KEYWORDS : []),
        ...keywords,
      ];
    }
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
    });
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
  const types = [
    '/* oxlint-disable anti-slop/no-shape-in-symbol-names */',
    `export type Globals = ${GLOBALS.map(quoted).join(' | ')};`,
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
