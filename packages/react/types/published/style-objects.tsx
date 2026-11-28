import { bundle, ds } from './kit';

export const accepted = ds
  .styles({
    color: 'ink',
    p: 4,
    '--local': '2px',
    _hover: { color: 'paper' },
    _childHover: { p: 8 },
    _motionReduce: { transition: 'none' },
    '&:focus-visible': { outlineWidth: '2px' },
    '@media (min-width: 40rem)': { display: 'grid' },
  })
  .variant({
    prop: 'tone',
    base: { borderStyle: 'solid' },
    variants: { calm: { color: 'ink' }, loud: { color: 'paper' } },
  })
  .compound({ tone: 'calm' }, { opacity: 0.5 })
  .states({ busy: { cursor: 'wait' } });

// @ts-expect-error
export const stylesKey = ds.styles({ colr: 'red' });

// @ts-expect-error
export const stylesNestedKey = ds.styles({ _hover: { colr: 'red' } });

export const stylesRawSelectorKey = ds.styles({
  // @ts-expect-error
  '&:hover': { colr: 'red' },
});

export const stylesAtRuleKey = ds.styles({
  // @ts-expect-error
  '@media (min-width: 40rem)': { colr: 'red' },
});

// @ts-expect-error
export const stylesNestedToken = ds.styles({ _hover: { color: 'nope' } });

export const stylesRawSelectorToken = ds.styles({
  // @ts-expect-error
  '&:hover': { p: 7 },
});

// @ts-expect-error
export const stylesUnknownAtRule = ds.styles({ '@layer base': { p: 4 } });

export const variantKey = ds.styles({}).variant({
  prop: 'tone',
  // @ts-expect-error
  variants: { calm: { colr: 'red' } },
});

export const variantToken = ds.styles({}).variant({
  prop: 'tone',
  // @ts-expect-error
  variants: { calm: { color: 'nope' } },
});

export const variantBaseKey = ds.styles({}).variant({
  prop: 'tone',
  // @ts-expect-error
  base: { colr: 'red' },
  variants: { calm: {} },
});

export const variantOptionKey = ds.styles({}).variant({
  prop: 'tone',
  variants: { calm: {} },
  // @ts-expect-error
  defaultVariants: 'calm',
});

// @ts-expect-error
export const statesKey = ds.styles({}).states({ busy: { colr: 'red' } });

// @ts-expect-error
export const statesToken = ds.styles({}).states({ busy: { p: 7 } });

export const compoundKey = ds
  .styles({})
  .variant({ prop: 'tone', variants: { calm: {}, loud: {} } })
  // @ts-expect-error
  .compound({ tone: 'calm' }, { colr: 'red' });

export const compoundAxis = ds
  .styles({})
  .variant({ prop: 'tone', variants: { calm: {}, loud: {} } })
  // @ts-expect-error
  .compound({ shade: 'calm' }, { p: 4 });

export const globals = bundle.createGlobalStyles({
  body: { margin: 0, color: 'ink' },
  'h1, h2': { fontWeight: 700 },
});

// @ts-expect-error
export const globalKey = bundle.createGlobalStyles({ body: { colr: 'red' } });

// @ts-expect-error
export const globalToken = bundle.createGlobalStyles({ a: { color: 'nope' } });

export const globalOption = bundle.createGlobalStyles(
  { body: { margin: 0 } },
  // @ts-expect-error
  { layered: false }
);

export const frameKey = bundle.createKeyframes({
  // @ts-expect-error
  fade: { from: { opacty: 0 }, to: { opacity: 1 } },
});

export const propsKey = ds.styles({}).props({
  // @ts-expect-error
  pad: { property: 'paddin' },
});
