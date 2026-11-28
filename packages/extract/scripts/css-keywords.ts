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
}

const OPAQUE: ValueSyntax = {
  keywords: new Set(),
  empty: false,
  length: false,
};

const LENGTH: ValueSyntax = { ...OPAQUE, length: true };

const BASE_TYPES = new Map<string, ValueSyntax>([
  ['length', LENGTH],
  ['length-percentage', LENGTH],
]);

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
  };
}

function anyOf(terms: ValueSyntax[]): ValueSyntax {
  return {
    keywords: new Set(terms.flatMap((term) => [...term.keywords])),
    empty: terms.some((term) => term.empty),
    length: terms.some((term) => term.length),
  };
}

function valueSyntaxes(
  css: SpecificationCss
): (property: string) => ValueSyntax {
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
      source === undefined ? OPAQUE : summarize(definitionSyntax.parse(source));
    resolved.set(key, syntax);
    return syntax;
  };
  const summarize = (node: DSNode): ValueSyntax => {
    switch (node.type) {
      case 'Keyword':
        return { ...OPAQUE, keywords: new Set([node.name]) };
      case 'Type':
        return BASE_TYPES.get(node.name) ?? reference(`<${node.name}>`);
      case 'Property':
        return reference(`<'${node.name}'>`);
      case 'Multiplier': {
        const term = summarize(node.term);
        const single = node.min <= 1 && (node.max === 0 || node.max >= 1);
        return {
          keywords: single || term.empty ? term.keywords : new Set(),
          empty: node.min === 0 || term.empty,
          length: single && term.length,
        };
      }
      case 'Group': {
        const terms = node.terms.map(summarize);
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
  return (property) => reference(`<'${property}'>`);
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

export function renderSpecificationProperties(): string {
  const css = packageJson<SpecificationCss>(
    import.meta.resolve('@webref/css/css.json')
  );
  const syntaxOf = valueSyntaxes(css);
  const known = csstypePropertyNames();
  const shipped = shippedPropertyNames();
  const members: string[] = [];
  for (const { name, styleDeclaration = [] } of [...css.properties].sort(
    (a, b) => (a.name < b.name ? -1 : 1)
  )) {
    const key = styleDeclaration.find((attribute) => !attribute.includes('-'));
    if (key === undefined) {
      throw new Error(`css-keywords: ${name} has no camel-cased attribute`);
    }
    if (known.has(key) || !shipped.has(name)) continue;
    members.push(`  ${key}?: ${memberType(syntaxOf(name))};`);
  }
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
  const properties: Record<string, string[]> = {};
  names.forEach((name, i) => {
    const own = unions[i].filter((keyword) => !globals.includes(keyword));
    if (own.length > 0) properties[name] = own;
  });
  return {
    globals,
    properties: Object.fromEntries(
      Object.entries(properties).sort(([a], [b]) => (a < b ? -1 : 1))
    ),
    propertyNames: [...names].sort(),
  };
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const specification = renderSpecificationProperties();
  if (process.argv.includes('--check')) {
    const stale =
      readFileSync(SPECIFICATION_TYPES_FILE, 'utf8') !== specification
        ? SPECIFICATION_TYPES_FILE
        : JSON.stringify(JSON.parse(readFileSync(KEYWORD_FILE, 'utf8'))) !==
            JSON.stringify(deriveCssKeywords())
          ? KEYWORD_FILE
          : undefined;
    if (stale) {
      // oxlint-disable-next-line no-console
      console.error(`css-keywords: stale ${stale}; run --write`);
      process.exit(1);
    }
  } else {
    writeFileSync(SPECIFICATION_TYPES_FILE, specification);
    const derived = deriveCssKeywords();
    writeFileSync(KEYWORD_FILE, `${JSON.stringify(derived, null, 2)}\n`);
    checkFormatterRun(
      spawnSync(join(ROOT, 'node_modules/.bin/vp'), ['fmt', KEYWORD_FILE], {
        cwd: ROOT,
        encoding: 'utf8',
      })
    );
  }
}
