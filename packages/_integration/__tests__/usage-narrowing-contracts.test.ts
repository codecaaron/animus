import { createSystem, createTheme } from '@animus-ui/react';
import { describe, expect, test } from 'vitest';

import { analyzeProjectFull } from './run-pipeline';

const theme = createTheme()
  .addBreakpoints({ sm: 640, md: 768 })
  .addScale({ name: 'space', values: { 4: '1rem', 8: '2rem' } })
  .build()
  .serialize();

const config = createSystem()
  .addGroup('space', {
    p: { property: 'padding', scale: 'space' },
    m: { property: 'margin', scale: 'space' },
    pt: { property: 'paddingTop', scale: 'space' },
  })
  .addGroup('display', {
    display: { property: 'display' },
  })
  .build()
  .seal()
  .toConfig();

function analyze(
  files: Array<{ path: string; source: string }>,
  inputs: { analysisContextJson?: string } = {}
) {
  return JSON.parse(
    analyzeProjectFull(JSON.stringify(files), {
      ...theme,
      propConfigJson: config.propConfig,
      groupRegistryJson: config.groupRegistry,
      ...inputs,
    })
  );
}

describe('usage narrowing contracts', () => {
  test('A run-time value passed to a prop at a matched call site always has its slot, at the conditions that value can carry.', () => {
    const manifest = analyze([
      {
        path: 'fixtures/matched-conditions.tsx',
        source: `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const App = ({ n, gap }: { n: number; gap: unknown }) => (
  <>
    <Box p={\`\${n}px\`} m={{ sm: \`\${n}px\` }} />
    <Box p={4} />
  </>
);`,
      },
    ]);
    const css: string = manifest.css;
    expect(css).toContain('--animus-p_');
    expect(css).not.toContain('--animus-p_-sm');
    expect(css).not.toContain('--animus-p_-md');
    expect(css).toContain('--animus-m_-sm');
    expect(css).not.toContain('--animus-m_)');
    expect(css).not.toContain('--animus-m_-md');
    expect(css).not.toContain('--animus-pt_');

    const anyCondition = analyze([
      {
        path: 'fixtures/matched-any-condition.tsx',
        source: `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const App = ({ value }: { value: any }) => <Box m={value} />;`,
      },
    ]);
    expect(anyCondition.css).toContain('--animus-m_');
    expect(anyCondition.css).toContain('--animus-m_-sm');
    expect(anyCondition.css).toContain('--animus-m_-md');
    expect(anyCondition.css).not.toContain('--animus-p_');
  });

  test('A spread onto a component keeps every slot of that component, and of no other.', () => {
    const manifest = analyze([
      {
        path: 'fixtures/spread-local.tsx',
        source: `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const Grid = ds.system({ display: true }).asElement('div');
export const App = ({ rest }: { rest: Record<string, unknown> }) => (
  <>
    <Box {...rest} />
    <Grid display="grid" />
  </>
);`,
      },
    ]);
    const css: string = manifest.css;
    for (const variable of [
      '--animus-p_',
      '--animus-p_-sm',
      '--animus-p_-md',
      '--animus-m_',
      '--animus-m_-sm',
      '--animus-m_-md',
      '--animus-pt_',
      '--animus-pt_-sm',
      '--animus-pt_-md',
    ]) {
      expect(css).toContain(variable);
    }
    expect(css).not.toContain('--animus-display_');
    expect(manifest.dynamic_props.display).toBeUndefined();
  });

  test('An unmatched tag keeps, on every component that accepts them, what the props written at that site can deliver.', () => {
    const base = `import { ds } from './setup';
export const Box = ds
  .system({ space: true })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { gap: '1px' },
      md: { gap: '2px' },
      lg: { gap: '3px' },
    },
  })
  .variant({
    prop: 'tone',
    defaultVariant: 'plain',
    variants: {
      plain: { color: 'black' },
      loud: { color: 'red' },
    },
  })
  .states({
    active: { opacity: 0.9 },
    busy: { opacity: 0.5 },
  })
  .props({ inset: { property: 'width' } })
  .asElement('div');
export const Card = ds
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { rowGap: '1px' },
      md: { rowGap: '2px' },
      lg: { rowGap: '3px' },
    },
  })
  .props({ inset: { property: 'height' } })
  .asElement('section');
export const Grid = ds.system({ display: true }).asElement('div');`;

    const narrow = analyze([
      {
        path: 'fixtures/unmatched-narrow.tsx',
        source: `${base}
export const App = ({ Unknown, n }: { Unknown: any; n: number }) => (
  <>
    <Box size="sm" tone="loud" active />
    <Card size="sm" />
    <Grid display="grid" />
    <Unknown p={\`\${n}px\`} m={8} size="lg" inset={n} />
  </>
);`,
      },
    ]);
    const variants: string = narrow.sheets.variants;
    expect(narrow.css).toContain('--animus-p_');
    expect(narrow.css).not.toContain('--animus-p_-sm');
    expect(narrow.css).not.toContain('--animus-m_');
    expect(narrow.css).not.toContain('--animus-pt_');
    expect(narrow.css).not.toContain('--animus-display_');
    expect(narrow.css).toContain('margin: 2rem');
    expect(narrow.css).toMatch(/--animus-inset_Box_[0-9a-f]+\b/);
    expect(narrow.css).toMatch(/--animus-inset_Card_[0-9a-f]+\b/);
    expect(variants).toMatch(/animus-Box-[0-9a-f]+--size-lg/);
    expect(variants).toMatch(/animus-Card-[0-9a-f]+--size-lg/);
    expect(variants).not.toMatch(/animus-Card-[0-9a-f]+--size-md/);
    expect(variants).toMatch(/animus-Box-[0-9a-f]+--tone-default/);
    expect(variants).toMatch(/animus-Box-[0-9a-f]+--size-sm/);
    expect(narrow.sheets.states).toContain('opacity: 0.9');
    expect(narrow.sheets.states).not.toContain('opacity: 0.5');

    const spread = analyze([
      {
        path: 'fixtures/unmatched-spread.tsx',
        source: `${base}
export const App = ({ Unknown, rest }: { Unknown: any; rest: Record<string, unknown> }) => (
  <>
    <Box size="sm" tone="loud" active />
    <Card size="sm" />
    <Grid display="grid" />
    <Unknown {...rest} />
  </>
);`,
      },
    ]);
    expect(spread.css).toContain('--animus-p_');
    expect(spread.css).toContain('--animus-display_');
    expect(spread.sheets.variants).toMatch(/animus-Box-[0-9a-f]+--size-md/);
    expect(spread.sheets.variants).toMatch(/animus-Card-[0-9a-f]+--size-lg/);
    expect(spread.sheets.states).toContain('opacity: 0.5');
  });

  test('Props a parent injects with cloneElement keep their slots at the conditions they can carry.', () => {
    const header = `import { Children, cloneElement, isValidElement } from 'react';
import { ds } from './setup';
const Box = ds.system({ space: true }).asElement('div');`;
    const unlisted = `${header}
const deep = (el: any, extra: any): any =>
  isValidElement(el)
    ? cloneElement(el as any, extra, Children.map((el as any).props.children, (c: any) => deep(c, extra)))
    : el;
export const Parent = ({ children, extra }: any) => <>{Children.map(children, (c: any) => deep(c, extra))}</>;`;
    const listed = `${header}
const deep = (el: any, n: any): any =>
  isValidElement(el)
    ? cloneElement(el as any, { m: { sm: n } } as any, Children.map((el as any).props.children, (c: any) => deep(c, n)))
    : el;
export const Parent = ({ children, n }: any) => <>{Children.map(children, (c: any) => deep(c, n))}</>;`;

    const injected = analyze([
      {
        path: 'fixtures/clone-unlisted.tsx',
        source: `${unlisted}
export const App = ({ n }: any) => (
  <Parent extra={{ m: { md: n } }}>
    <div>
      <Box m={{ sm: '3px' }} />
    </div>
  </Parent>
);`,
      },
    ]);
    expect(injected.css).toContain('--animus-m_-md');
    expect(injected.css).toContain('--animus-m_-sm');
    expect(injected.css).toContain('--animus-m_');

    const behindGap = analyze(
      [
        {
          path: 'fixtures/clone-listed.tsx',
          source: `${listed}
export const App = ({ n }: any) => (
  <Parent n={n}>
    <div>
      <Box m="banana" />
    </div>
  </Parent>
);`,
        },
      ],
      {
        analysisContextJson: JSON.stringify({
          skippedSources: ['fixtures/unseen.tsx'],
        }),
      }
    );
    expect(behindGap.css).toContain('--animus-m_-sm');
  });

  test('A component that only unseen code could render is kept.', () => {
    const ui = {
      path: 'fixtures/unseen-ui.tsx',
      source: `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const Grid = ds
  .styles({ gap: '7px' })
  .system({ display: true })
  .props({ inset: { property: 'width' } })
  .asElement('section');`,
    };
    const app = (imports: string) => ({
      path: 'fixtures/unseen-app.tsx',
      source: `import { Box } from './unseen-ui';
${imports}
export const App = () => <Box p={4} />;`,
    });
    const complete = analyze([ui, app('')]);
    expect(complete.css).not.toContain('gap: 7px');
    for (const manifest of [
      analyze([ui, app('')], {
        analysisContextJson: JSON.stringify({
          skippedSources: ['fixtures/unseen-page.tsx'],
        }),
      }),
      analyze([
        ui,
        app(
          "import { Page } from './missing-page';\nexport const Shell = () => <Page />;"
        ),
      ]),
    ]) {
      expect(manifest.css).toContain('gap: 7px');
      expect(manifest.css).toContain('--animus-display_');
      expect(manifest.css).toMatch(/--animus-inset_Grid_[0-9a-f]+\b/);
    }
  });

  test('A computed member read, a write to a DOM node or a ref, and a timer given a handler parameter do not change what is emitted.', () => {
    const app = {
      path: 'fixtures/clean-app.tsx',
      source: `import { ds } from './setup';
export const Box = ds
  .system({ space: true })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { gap: '1px' },
      md: { gap: '2px' },
      lg: { gap: '3px' },
    },
  })
  .states({
    active: { opacity: 0.9 },
    busy: { opacity: 0.5 },
  })
  .asElement('div');
export const App = () => <Box p={4} size="sm" active />;`,
    };
    const clean = analyze([app]);
    const withOrdinaryCode = analyze([
      app,
      {
        path: 'fixtures/ordinary-code.tsx',
        source: `import { useRef } from 'react';
export function lookup(table: Record<string, unknown>, key: string) {
  return table[key];
}
export function useOrdinary(handler: () => void, mode: string) {
  const ref = useRef<{ value: string }>({ value: '' });
  ref.current.value = mode;
  document.body.dataset.colorMode = mode;
  window.setTimeout(handler, 50);
  return lookup(document.body.dataset, mode);
}`,
      },
    ]);
    expect(withOrdinaryCode.css).toBe(clean.css);
    expect(withOrdinaryCode.dynamic_props).toEqual({});
    expect(withOrdinaryCode.sheets.variants).not.toContain('--size-lg');
    expect(withOrdinaryCode.sheets.states).not.toContain('opacity: 0.5');
  });

  test("A module-level React.lazy binding of an analysed module is matched to that module's default export.", () => {
    const lazyComponent = analyze([
      {
        path: 'fixtures/lazy-box.tsx',
        source: `import { ds } from './setup';
const LazyBox = ds
  .system({ space: true })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { gap: '1px' },
      md: { gap: '2px' },
      lg: { gap: '3px' },
    },
  })
  .asElement('div');
export default LazyBox;`,
      },
      {
        path: 'fixtures/lazy-app.tsx',
        source: `import { lazy } from 'react';
import { ds } from './setup';
const Box = lazy(() => import('./lazy-box'));
const Card = ds
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { rowGap: '1px' },
      md: { rowGap: '2px' },
      lg: { rowGap: '3px' },
    },
  })
  .asElement('section');
export const App = () => <><Box size="sm" p={4} /><Card size="lg" /></>;`,
      },
    ]);
    const lazyVariants: string = lazyComponent.sheets.variants;
    expect(lazyVariants).toMatch(/animus-LazyBox-[0-9a-f]+--size-sm/);
    expect(lazyVariants).not.toMatch(/animus-Card-[0-9a-f]+--size-sm/);
    expect(lazyComponent.css).toContain('padding: 1rem');
    expect(
      lazyComponent.diagnostics.filter(({ code }: { code?: string }) =>
        code?.startsWith('animus.usage.identity-uncertain')
      )
    ).toEqual([]);

    const lazyOrdinary = analyze([
      {
        path: 'fixtures/lazy-page.tsx',
        source: `export default function Page() { return <main />; }`,
      },
      {
        path: 'fixtures/lazy-shell.tsx',
        source: `import { lazy } from 'react';
import { ds } from './setup';
const Page = lazy(() => import('./lazy-page'));
const Card = ds
  .system({ space: true })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { gap: '1px' },
      md: { gap: '2px' },
      lg: { gap: '3px' },
    },
  })
  .asElement('div');
export const App = () => <><Card p={4} size="sm" /><Page /></>;`,
      },
    ]);
    expect(lazyOrdinary.dynamic_props).toEqual({});
    expect(lazyOrdinary.sheets.variants).toContain('--size-sm');
    expect(lazyOrdinary.sheets.variants).not.toContain('--size-md');
    expect(lazyOrdinary.sheets.variants).not.toContain('--size-lg');
  });
});
