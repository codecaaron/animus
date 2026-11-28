import { createSystem, createTheme } from '../../packages/core/src/index';
import { resolveClasses } from '../../packages/core/src/runtime/resolveClasses';
import {
  applyUnitFallback,
  assembleStylesheet,
  buildDynamicPropConfig,
  postProcessCss,
  resolveLightningTargets,
} from '../../packages/extract/pipeline/index';
import { analyzeFixture } from './analyze';

import type { FixtureCase, Probe } from './cases';

const KEYWORDS = [
  'initial',
  'inherit',
  'unset',
  'revert',
  'revert-layer',
] as const;

const SOURCE = `import { ds } from './setup';
export const Box = ds.styles({ padding: '7px' }).system({ probe: true }).asElement('div');
export const Slide = ds.styles({ transition: 'padding-left 1000s steps(4)', transitionDelay: '-500s' }).system({ probe: true }).asElement('div');
export const App = ({ n }) => <><Box p={n} /><Slide pl={n} /></>;`;

type SlotValue = string | Partial<Record<'_' | 'sm' | 'md', string>>;
type Props = Partial<Record<'p' | 'pl', SlotValue>>;

export function slotVariableCases(root: string): FixtureCase[] {
  const theme = createTheme()
    .addBreakpoints({ sm: 600, md: 800 })
    .build()
    .serialize();
  const config = createSystem()
    .addGroup('probe', {
      p: { property: 'padding' },
      pl: { property: 'paddingLeft' },
    })
    .build()
    .seal()
    .toConfig();
  const manifest = analyzeFixture({
    path: 'fixtures/slots.tsx',
    source: SOURCE,
    theme,
    config,
  });
  const css = postProcessCss(
    assembleStylesheet({
      variableCss: theme.variableCss,
      globalCss: manifest.sheets.global,
      componentCss: applyUnitFallback(manifest.css),
    }),
    { minify: true, targets: resolveLightningTargets(undefined, root) }
  );
  const dynamicPropConfig = buildDynamicPropConfig(manifest.dynamic_props);
  const resolve = (binding: string, props: Props) => {
    const { classes, dynamicStyle } = resolveClasses(
      manifest.components[`fixtures/slots.tsx::${binding}`].class_name,
      props,
      { systemPropNames: Object.keys(props) },
      manifest.system_prop_map,
      dynamicPropConfig
    );
    return {
      className: classes.join(' '),
      style: Object.entries(dynamicStyle ?? {})
        .map(([name, value]) => `${name}: ${value}`)
        .join('; '),
    };
  };
  const box = (id: string, props: Props, children = '') => {
    const { className, style } = resolve('Box', props);
    return `<div id="${id}" class="${className}" style="${style}">${children}</div>`;
  };
  const padding = (label: string, id: string, expected: string): Probe => ({
    label,
    selector: `#${id}`,
    property: 'padding-left',
    expected,
  });
  const boxClass = resolve('Box', {}).className;
  const slotClass = dynamicPropConfig.p.slotClass;

  const isolation: FixtureCase = {
    name: 'a slot variable set on an ancestor does not reach a descendant using the same slot',
    css,
    body: [
      ...KEYWORDS.map((keyword) =>
        box(
          `parent-${keyword}`,
          { p: '33px' },
          box(`child-${keyword}`, { p: keyword })
        )
      ),
      ...KEYWORDS.map((keyword) =>
        box(
          `grandparent-${keyword}`,
          { p: '22px' },
          `<div>${box(`grandchild-${keyword}`, { p: keyword })}</div>`
        )
      ),
      box(
        'responsive-parent',
        { p: { _: '1px', md: '44px' } },
        box('responsive-child', { p: { _: '5px', md: 'unset' } })
      ),
      box(
        'class-parent',
        { p: '33px' },
        `<div id="class-only" class="${boxClass} ${slotClass}"></div>`
      ),
    ].join(''),
    probes: [
      ...KEYWORDS.map((keyword) =>
        padding(
          `a child writing ${keyword} under a parent with its own value`,
          `child-${keyword}`,
          keyword === 'inherit' ? '33px' : '0px'
        )
      ),
      ...KEYWORDS.map((keyword) =>
        padding(
          `a descendant writing ${keyword} below an ancestor's value`,
          `grandchild-${keyword}`,
          '0px'
        )
      ),
      padding(
        'a breakpoint variable written unset under a parent with its own',
        'responsive-child',
        '0px'
      ),
      padding(
        'an element carrying the slot class without its own value',
        'class-only',
        '0px'
      ),
    ],
  };

  const fallbackBody = box(
    'fallback-parent',
    { p: { _: '1px', sm: '99px', md: '1px' } },
    box('fallback-child', { p: { _: '5px', md: '30px' } }) +
      box('breakpoint-only', { p: { sm: '12px' } })
  );
  const fallback = (viewport: number, child: string, only: string) => ({
    name: `an unset responsive slot variable falls back to the base value at ${viewport}px`,
    css,
    body: fallbackBody,
    viewport,
    probes: [
      padding(
        '{ _: 5px, md: 30px } under a parent writing sm',
        'fallback-child',
        child
      ),
      padding('{ sm: 12px } alone', 'breakpoint-only', only),
    ],
  });

  const slide = (props: Props) => resolve('Slide', props);
  const before = slide({ pl: { _: '0px', md: '0px' } });
  const after = slide({ pl: { _: '0px', md: '100px' } });
  const baseBefore = slide({ pl: '0px' });
  const baseAfter = slide({ pl: '100px' });
  const transition: FixtureCase = {
    name: 'a transition on a slot-driven property interpolates',
    css,
    body: `<div id="slide-base" class="${baseBefore.className}" style="${baseBefore.style}"></div><div id="slide-md" class="${before.className}" style="${before.style}"></div>`,
    act: [
      { selector: '#slide-base', ...baseAfter },
      { selector: '#slide-md', ...after },
    ],
    probes: [
      padding('the base variable, halfway', 'slide-base', '50px'),
      padding('a breakpoint variable, halfway', 'slide-md', '50px'),
    ],
  };

  return [
    isolation,
    fallback(500, '5px', '7px'),
    fallback(700, '5px', '12px'),
    fallback(900, '30px', '12px'),
    transition,
  ];
}
