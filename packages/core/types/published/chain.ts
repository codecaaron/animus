import { createClassResolver, createCoreSystem } from '@animus-ui/core';
import { createClassResolver as subpathResolver } from '@animus-ui/core/class-resolver';

import { bundle, ds } from './kit';

import type {
  Assert,
  Equal,
  IsAny,
} from '../../../react/types/published/guards';
import type {
  BuilderClassProps,
  ClassResolver,
  ClassResolverAttributes,
  ClassResolverProps,
  ConditionsOf,
  SealedCoreSystemInstance,
  SelectorsOf,
  SerializedConfig,
  VocabularyOf,
  VocabularyRecord,
} from '@animus-ui/core';

const chain = ds
  .styles({
    display: 'flex',
    color: 'ink',
    _hover: { color: 'paper' },
    _wide: { p: 8 },
    _peerHover: { p: 4 },
    '&:focus-visible': { outlineWidth: '2px' },
  })
  .variant({
    prop: 'size',
    defaultVariant: 'sm',
    variants: { sm: { p: 4 }, lg: { p: 8 } },
  })
  .compound({ size: 'lg' }, { gutter: 'tight' })
  .states({ busy: { cursor: 'wait' } })
  .system({ space: true, gutter: true })
  .props({ rounding: { property: 'borderRadius' } });

const button = chain.asClass();
type ButtonProps = NonNullable<Parameters<typeof button>[0]>;

export type _Resolver = [
  Assert<Equal<IsAny<ButtonProps>, false>>,
  Assert<Equal<typeof button, ClassResolver<BuilderClassProps<typeof chain>>>>,
  Assert<Equal<ButtonProps['size'], 'sm' | 'lg' | undefined>>,
  Assert<Equal<ButtonProps['busy'], boolean | undefined>>,
  Assert<
    Equal<'p' | 'mx' | 'gutter' extends keyof ButtonProps ? true : false, true>
  >,
  Assert<Equal<'color' extends keyof ButtonProps ? true : false, false>>,
  Assert<Equal<ReturnType<typeof button>, string>>,
  Assert<Equal<ReturnType<typeof button.attrs>, ClassResolverAttributes>>,
  Assert<Equal<ReturnType<typeof button.props>, ClassResolverProps>>,
  Assert<Equal<ClassResolverAttributes, { class: string; style?: string }>>,
  Assert<
    Equal<
      ClassResolverProps,
      { className: string; style?: Record<string, string | number | undefined> }
    >
  >,
];

export const resolved = [
  button({ size: 'lg', busy: true, p: 4, gutter: 'tight', rounding: '4px' }),
  button.attrs({ p: { _: 4, lg: 8 } }).class,
  button.props({ className: 'extra', style: { top: 0 } }).className,
];

// @ts-expect-error
export const badVariant = button({ size: 'xl' });
// @ts-expect-error
export const badState = button({ busy: 'yes' });
// @ts-expect-error
export const badToken = button({ p: 7 });
// @ts-expect-error
export const badBreakpoint = button({ p: { xl: 4 } });
// @ts-expect-error
export const badProp = button({ color: 'ink' });
// @ts-expect-error
export const badClassName = button({ className: 'extra' });

// @ts-expect-error
export const stylesKey = ds.styles({ colr: 'red' });
// @ts-expect-error
export const stylesToken = ds.styles({ color: '{colors.missing}' });
// @ts-expect-error
export const stylesAlias = ds.styles({ _hovre: { color: 'ink' } });
// @ts-expect-error
export const stylesNestedKey = ds.styles({ _wide: { colr: 'red' } });
// @ts-expect-error
export const statesKey = ds.styles({}).states({ busy: { colr: 'red' } });
export const variantKey = ds.styles({}).variant({
  // @ts-expect-error
  variants: { sm: { colr: 'red' } },
});
export const compoundKey = ds
  .styles({})
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  // @ts-expect-error
  .compound({ size: 'sm' }, { colr: 'red' });
// @ts-expect-error
export const outOfOrder = ds.styles({}).states({}).variant({ variants: {} });
// @ts-expect-error
export const noReactTerminal = ds.styles({}).asElement;

// @ts-expect-error
export const globalKey = bundle.createGlobalStyles({ body: { colr: 'red' } });

const config = ds.toConfig();
const record = ds.getVocabularyRecord();
type Sealed = SealedCoreSystemInstance<
  typeof ds.propRegistry,
  typeof ds.groupRegistry,
  '_wide',
  '_peerHover'
>;

export const sealed: Sealed = ds;

export type _System = [
  Assert<Equal<typeof config, SerializedConfig>>,
  Assert<
    Equal<
      keyof SerializedConfig,
      | 'propConfig'
      | 'groupRegistry'
      | 'transforms'
      | 'transformSources'
      | 'selectorAliases'
      | 'conditionAliases'
    >
  >,
  Assert<Equal<SerializedConfig['propConfig'], string>>,
  Assert<Equal<typeof record, VocabularyRecord>>,
  Assert<Equal<ConditionsOf<typeof ds>, '_wide'>>,
  Assert<Equal<SelectorsOf<typeof ds>, '_peerHover'>>,
  Assert<Equal<VocabularyOf<typeof ds>, never>>,
  Assert<Equal<keyof typeof ds.groupRegistry, 'space' | 'colors' | 'layout'>>,
  Assert<
    Equal<
      typeof createCoreSystem,
      typeof import('@animus-ui/core').createSystem
    >
  >,
];

// @ts-expect-error
export const optionalOnUnsealed = bundle.system.getVocabularyRecord();
export const groupNamedAsProp = createCoreSystem()
  .addProps({ inset: { property: 'padding' } })
  // @ts-expect-error
  .addGroup('inset', {});
export const propNamedAsGroup = createCoreSystem()
  .addGroup('inset', {})
  // @ts-expect-error
  .addProps({ inset: { property: 'padding' } });
export const reservedSelector = createCoreSystem().addSelectors({
  // @ts-expect-error
  _print: '&:hover',
});
export const unprefixedSelector = createCoreSystem().addSelectors({
  _peerFocus: '.peer:focus ~ &',
  // @ts-expect-error
  peerHover: '.peer:hover ~ &',
});
export const unprefixedCondition = createCoreSystem().addConditions({
  _tall: '@media (min-height: 60rem)',
  // @ts-expect-error
  tall: '@media (min-height: 60rem)',
});
export const conditionValue = createCoreSystem().addConditions({
  // @ts-expect-error
  _wide: '(min-width: 80rem)',
});

const bare = createClassResolver('anm-x', { states: ['busy'] });
export type _Runtime = [
  Assert<Equal<typeof bare, ClassResolver>>,
  Assert<Equal<typeof subpathResolver, typeof createClassResolver>>,
];
// @ts-expect-error
export const badConfig = createClassResolver('anm-x', { states: 'busy' });
