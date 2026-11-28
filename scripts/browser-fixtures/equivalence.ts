import { createSystem, createTheme } from '../../packages/core/src/index';
import { resolveClasses } from '../../packages/core/src/runtime/resolveClasses';
import { buildDynamicPropConfig } from '../../packages/extract/pipeline/index';
import { analyzeFixture, fixtureStylesheet } from './analyze';
import { VIEWPORT_WIDTH } from './cases';

import type { FixtureCase, Probe } from './cases';

type Breakpoint = '_' | 'sm' | 'md';
type Value = string | number | Partial<Record<Breakpoint, string | number>>;
type Reads = Record<string, string>;

interface Row {
  kind: string;
  prop: string;
  value: Value;
  expected: Record<number, Reads>;
  child?: string;
}

const everywhere = (reads: Reads) => ({ [VIEWPORT_WIDTH]: reads });

const ROWS: Row[] = [
  {
    kind: 'a scale token',
    prop: 'padding',
    value: 4,
    expected: everywhere({ 'padding-left': '12px' }),
  },
  {
    kind: 'a negative scale token',
    prop: 'marginLeft',
    value: -4,
    expected: everywhere({ 'margin-left': '-12px' }),
  },
  {
    kind: 'a raw value',
    prop: 'width',
    value: '37px',
    expected: everywhere({ width: '37px' }),
  },
  {
    kind: 'a bare number on a length property',
    prop: 'width',
    value: 100,
    expected: everywhere({ width: '100px' }),
  },
  {
    kind: 'a negative bare number on a length property',
    prop: 'marginTop',
    value: -8,
    expected: everywhere({ 'margin-top': '-8px' }),
  },
  {
    kind: 'a bare number a larger-font child inherits',
    prop: 'lineHeight',
    value: 1.5,
    expected: everywhere({ 'line-height': '48px' }),
    child: 'font-size: 32px',
  },
  {
    kind: 'a bare number on a number-valued property',
    prop: 'flexGrow',
    value: 2,
    expected: everywhere({ 'flex-grow': '2' }),
  },
  {
    kind: 'a bare number on a shorthand of numbers and lengths',
    prop: 'flex',
    value: 1,
    expected: everywhere({
      'flex-grow': '1',
      'flex-shrink': '1',
      'flex-basis': '0%',
    }),
  },
  {
    kind: 'a value with mixed components',
    prop: 'flex',
    value: '1 1 0',
    expected: everywhere({
      'flex-grow': '1',
      'flex-shrink': '1',
      'flex-basis': '0px',
    }),
  },
  {
    kind: 'a string of bare numbers on a length property',
    prop: 'margin',
    value: '0 8',
    expected: everywhere({ 'margin-top': '0px', 'margin-left': '8px' }),
  },
  {
    kind: 'a keyword',
    prop: 'display',
    value: 'inline-flex',
    expected: everywhere({ display: 'inline-flex' }),
  },
  {
    kind: 'a responsive object',
    prop: 'width',
    value: { _: 50, sm: 80, md: '120px' },
    expected: {
      500: { width: '50px' },
      700: { width: '80px' },
      900: { width: '120px' },
    },
  },
];

const STATIC = 'the static class';

const PATHS = [
  'a run-time slot variable',
  'a variant option',
  'a state',
  'the base styles',
  'a component inheriting them through .extend()',
] as const;

type Path = typeof STATIC | (typeof PATHS)[number];

const ORDER: readonly Path[] = [STATIC, ...PATHS];

const DOM_ID = (row: number, path: Path) => `row${row}-${ORDER.indexOf(path)}`;

const literal = (value: Value) => JSON.stringify(value);

function source(rows: readonly Row[]): string {
  const props = [...new Set(rows.map((row) => row.prop))];
  const components = rows.flatMap(({ prop, value }, at) => {
    const style = `{ ${prop}: ${literal(value)} }`;
    return [
      `export const Base${at} = ds.styles(${style}).asElement('div');`,
      `export const Heir${at} = Base${at}.extend().styles({}).asElement('div');`,
      `export const Choice${at} = ds.styles({}).variant({ prop: 'v', variants: { k: ${style} } }).states({ on: ${style} }).asElement('div');`,
    ];
  });
  const usages = rows.flatMap(({ prop, value }, at) => [
    `<Box ${prop}={${literal(value)}} />`,
    `<Choice${at} v="k" />`,
    `<Choice${at} on />`,
    `<Base${at} />`,
    `<Heir${at} />`,
  ]);
  return [
    `import { ds } from './setup';`,
    `export const Box = ds.styles({}).system({ probe: true }).asElement('div');`,
    ...components,
    `export const App = ({ n }) => <>${[...props.map((prop) => `<Box ${prop}={n} />`), ...usages].join('')}</>;`,
  ].join('\n');
}

export function equivalenceCases(): FixtureCase[] {
  const theme = createTheme()
    .addBreakpoints({ sm: 600, md: 800 })
    .addScale({ name: 'space', values: { 4: '12px' }, emit: true })
    .build()
    .serialize();
  const config = createSystem()
    .addGroup('probe', {
      padding: { property: 'padding', scale: 'space' },
      marginLeft: { property: 'marginLeft', scale: 'space', negative: true },
      marginTop: { property: 'marginTop' },
      margin: { property: 'margin' },
      width: { property: 'width' },
      lineHeight: { property: 'lineHeight' },
      flexGrow: { property: 'flexGrow' },
      flex: { property: 'flex' },
      display: { property: 'display' },
    })
    .build()
    .seal()
    .toConfig();
  const file = 'fixtures/equivalence.tsx';
  const manifest = analyzeFixture({
    path: file,
    source: source(ROWS),
    theme,
    config,
  });
  const css = fixtureStylesheet(manifest, theme.variableCss);
  const dynamicPropConfig = buildDynamicPropConfig(manifest.dynamic_props);
  const descriptor = (binding: string) =>
    manifest.components[`${file}::${binding}`];
  const component = (binding: string) => {
    const { class_name: className, replacement } = descriptor(binding);
    const options = replacement.slice(
      replacement.indexOf('{'),
      replacement.lastIndexOf('}') + 1
    );
    return { className, config: JSON.parse(options) };
  };
  const box = descriptor('Box').class_name;

  const render = (row: Row, at: number) => {
    const prop = { [row.prop]: row.value };
    const system = (classMap: Record<string, Record<string, string>>) =>
      resolveClasses(
        box,
        prop,
        { systemPropNames: [row.prop] },
        classMap,
        dynamicPropConfig
      );
    const fixed = system(manifest.system_prop_map);
    const slot = system({});
    if (fixed.dynamicStyle !== undefined || fixed.classes.length < 2) {
      throw new Error(
        `${row.prop}: ${literal(row.value)} written as a JSX literal resolved to no static class`
      );
    }
    if (slot.dynamicStyle === undefined) {
      throw new Error(
        `${row.prop}: ${literal(row.value)} resolved to no run-time slot`
      );
    }
    const choice = component(`Choice${at}`);
    const own = (binding: string) => {
      const { className, config: options } = component(binding);
      return resolveClasses(className, {}, options);
    };
    const inner =
      row.child === undefined ? '' : `<div style="${row.child}"></div>`;
    return {
      [STATIC]: element(fixed, inner),
      'a run-time slot variable': element(slot, inner),
      'a variant option': element(
        resolveClasses(choice.className, { v: 'k' }, choice.config),
        inner
      ),
      'a state': element(
        resolveClasses(choice.className, { on: true }, choice.config),
        inner
      ),
      'the base styles': element(own(`Base${at}`), inner),
      'a component inheriting them through .extend()': element(
        own(`Heir${at}`),
        inner
      ),
    } satisfies Record<Path, (id: string) => string>;
  };

  return ROWS.flatMap((row, at) => {
    const elements = render(row, at);
    const body = ORDER.map((path) => elements[path](DOM_ID(at, path))).join('');
    const responsive = Object.keys(row.expected).length > 1;
    const target = (path: Path) =>
      `#${DOM_ID(at, path)}${row.child === undefined ? '' : ' > div'}`;
    return Object.entries(row.expected).map(
      ([viewport, reads]): FixtureCase => ({
        name: `equivalence: ${row.kind}, ${row.prop}: ${literal(row.value)}${responsive ? ` at ${viewport}px` : ''}`,
        css,
        body,
        viewport: Number(viewport),
        probes: Object.entries(reads).flatMap(([property, expected]) => [
          {
            label: `${STATIC} gives ${property}`,
            selector: target(STATIC),
            property,
            expected,
          },
          ...PATHS.map((path): Probe => ({
            label: `${path} matches ${STATIC} on ${property}`,
            selector: target(path),
            property,
            sameAs: target(STATIC),
          })),
        ]),
      })
    );
  });
}

function element(
  {
    classes,
    dynamicStyle,
  }: {
    classes: string[];
    dynamicStyle?: Record<string, string>;
  },
  inner: string
) {
  const style = Object.entries(dynamicStyle ?? {})
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');
  return (id: string) =>
    `<div id="${id}" class="${classes.join(' ').trim()}" style="${style}">${inner}</div>`;
}
