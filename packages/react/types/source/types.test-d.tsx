import type { ComponentPropsWithRef, RefObject } from 'react';
import { Component, forwardRef, useRef } from 'react';

import {
  compose,
  createSystem,
  createTheme,
  createTransform,
  firstThatWorks,
} from '../../src';
import { composeWithContext } from '../../src/composeWithContext';
import { createGlobalStyles, createKeyframes, ds, tokens } from './test-system';
import sharedQuarter, {
  sharedBoolean,
  sharedDouble as importedDouble,
  sharedHalf,
  sharedNamed,
} from './transform-callbacks';

import type {
  KeyframeRef,
  LibraryBundle,
  VariantKeyOf,
  VocabularyOf,
} from '../../src';
import type {
  AnyBrandedComponent,
  SharedConfig,
  VariantPropsOf,
} from '../../src/types/component';
import type { CustomPropConfig, Prop, ThemedCSSProps } from '@animus-ui/core';
import type {
  EmittedScales,
  EmittedTokenPaths,
  TokenScales,
} from '@animus-ui/core';

type Assert<T extends true> = T;
type IsExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

const _testTransform = createTransform('testTransform', (v) => `${v}px`);

ds.styles({ inlineSize: 50 });
ds.styles({ cornerShape: 'squircle' });
ds.styles({ visibility: 'hidden!', boxSizing: 'border-box !important' });

ds.styles({ position: firstThatWorks('sticky', '-webkit-sticky', 'fixed') });
ds.styles({ position: { _: 'static', sm: firstThatWorks('sticky', 'fixed') } });
// @ts-expect-error
ds.styles({ position: firstThatWorks('sticky', 'stickyy') });
// @ts-expect-error
firstThatWorks('sticky');

const artifacts = createSystem().build();
// @ts-expect-error
artifacts.createPositionTry({ bad: { width: '100px', color: 'red' } });
artifacts.createViewTransitions({
  // @ts-expect-error
  bad: { group: { opacity: 0 }, wrongSlot: { opacity: 1 } },
});

const handWritten: KeyframeRef<'pulse'> = {
  __brand: 'KeyframeRef',
  __name: 'pulse',
  toString: () => 'pulse',
  valueOf: () => 'pulse',
};
ds.styles({ animationName: handWritten });

const DivBox = ds.styles({ display: 'flex' }).asElement('div');
const BtnBox = ds.styles({ display: 'flex' }).asElement('button');
const InputBox = ds.styles({ display: 'flex' }).asElement('input');

const VariantBtn = ds
  .styles({ display: 'flex' })
  .variant({
    prop: 'size',
    variants: {
      sm: { p: 4 },
      lg: { p: 16 },
    },
  })
  .asElement('button');

const sizeClass = ds
  .styles({ display: 'flex' })
  .variant({ prop: 'size', variants: { sm: { p: 4 }, lg: { p: 16 } } })
  .asClass();

// @ts-expect-error
sizeClass({ size: 'xl' });

const StatefulBox = ds
  .styles({ display: 'flex' })
  .states({
    loading: { opacity: '0.5' },
    disabled: { opacity: '0.3' },
  })
  .asElement('div');

const SpaceOnly = ds
  .styles({ display: 'flex' })
  .system({ space: true })
  .asElement('div');

ds.styles({ display: 'flex' })
  .variant({ prop: 'p', variants: { tight: { display: 'grid' } } })
  // @ts-expect-error
  .system({ space: true });

const TextOnly = ds
  .styles({ display: 'flex' })
  .system({ text: true })
  .asElement('div');

const Leaf = (props: { className?: string }) => <span {...props} />;

type DivBoxProps = ComponentPropsWithRef<typeof DivBox>;
type BtnBoxProps = ComponentPropsWithRef<typeof BtnBox>;
type InputBoxProps = ComponentPropsWithRef<typeof InputBox>;

type _RefDivOk = Assert<
  RefObject<HTMLDivElement> extends NonNullable<DivBoxProps['ref']>
    ? true
    : false
>;
type _RefBtnOk = Assert<
  RefObject<HTMLButtonElement> extends NonNullable<BtnBoxProps['ref']>
    ? true
    : false
>;
type _RefInputOk = Assert<
  RefObject<HTMLInputElement> extends NonNullable<InputBoxProps['ref']>
    ? true
    : false
>;

type VariantBtnProps = ComponentPropsWithRef<typeof VariantBtn>;
type _VariantSize = Assert<
  IsExact<VariantBtnProps['size'], 'sm' | 'lg' | undefined>
>;

function TypeTests() {
  const divRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  <DivBox ref={divRef} />;
  <BtnBox ref={btnRef} />;
  <InputBox ref={inputRef} />;

  // @ts-expect-error
  <DivBox ref={btnRef} />;
  // @ts-expect-error
  <BtnBox ref={divRef} />;
  // @ts-expect-error
  <InputBox ref={divRef} />;

  <VariantBtn size="sm" />;
  <VariantBtn size="lg" />;
  <VariantBtn />;

  // @ts-expect-error
  <VariantBtn size="xl" />;
  // @ts-expect-error
  <VariantBtn size={42} />;

  <StatefulBox loading />;
  <StatefulBox disabled={false} />;
  <StatefulBox loading disabled />;

  // @ts-expect-error
  <StatefulBox active />;

  <SpaceOnly p={8} />;
  <SpaceOnly m={16} />;
  <TextOnly fontSize={16} />;
  <TextOnly fontSize="0" />;

  <DivBox className="extra">children here</DivBox>;
  <DivBox className="x">click</DivBox>;
  <StatefulBox>content</StatefulBox>;

  <DivBox>
    <span />
  </DivBox>;
  <DivBox>
    text {42} <span />
    {['a', 'b'].map((item) => (
      <span key={item}>{item}</span>
    ))}
    {[[<span key="nested" />], null, undefined, false]}
    <>
      <span />
      fragment
    </>
  </DivBox>;
  <DivBox as="a" href="/">
    <span />
    {[<span key="one" />, 'two']}
  </DivBox>;
  // @ts-expect-error
  <DivBox>{{ label: 'x' }}</DivBox>;
  // @ts-expect-error
  <DivBox as="a">{{ label: 'x' }}</DivBox>;

  type TestProps = { display: string; '&:hover': { color: string } };
  type TestConfig = Record<string, Prop>;
  type ResolvedNested = ThemedCSSProps<TestProps, TestConfig>;
  type _NestedNotUnknown = Assert<
    unknown extends ResolvedNested['&:hover'] ? false : true
  >;

  const _nestedChain = ds.styles({
    display: 'flex' as const,
    '&:hover': {
      color: 'red',
      p: 4,
    },
  });
  type InferredBase = (typeof _nestedChain)['baseStyles'];
  type InferredNested = InferredBase['&:hover'];
  type _ChainNestedNotUnknown = Assert<
    unknown extends InferredNested ? false : true
  >;

  // @ts-expect-error
  ds.styles({ '&:hover': { p: true } });
  // @ts-expect-error
  ds.styles({ '&:hover': { display: true } });
  // @ts-expect-error
  ds.styles({ '&:hover': { p: 199 } });

  ds.styles({
    display: 'flex',
    '&:hover': {
      color: 'red',
      opacity: '0.8',
    },
    '&[data-state="open"]': {
      p: 4,
      display: 'block',
    },
  });

  ds.styles({
    '[aria-sort="ascending"] &': { color: 'red' },
    '[aria-sort="descending"] &:hover': { opacity: '0.8' },
    '.group:hover &': { p: 4 },
    '& + &': { p: 8 },
    '&:focus-visible, .group:hover &': { outline: '2px solid' },
  });
  // @ts-expect-error
  ds.styles({ '.group:hover &': { p: true } });
  // @ts-expect-error
  ds.styles({ '[data-active="true"] &': { p: 199 } });

  ds.styles({ display: 'flex' }).variant({
    prop: 'mode',
    base: {
      '&:focus-visible': {
        outline: '2px solid blue',
      },
    },
    variants: {
      open: {
        '&[aria-expanded="true"]': {
          opacity: '1',
          p: 8,
        },
      },
      closed: {
        '&[aria-expanded="false"]': {
          opacity: '0',
        },
      },
    },
  });

  ds.styles({ display: 'flex' }).states({
    loading: {
      '&::after': {
        content: '""',
        display: 'block',
      },
    },
  });

  const CompoundBtn = ds
    .styles({ display: 'flex' })
    .variant({
      prop: 'size',
      variants: {
        sm: { p: 4 },
        lg: { p: 16 },
      },
    })
    .variant({
      variants: {
        fill: { opacity: '1' },
        ghost: { opacity: '0.8' },
      },
    })
    .compound({ size: 'sm', variant: 'ghost' }, { p: 0 })
    .compound({ size: 'lg' }, { p: 8 })
    .asElement('button');

  <CompoundBtn size="sm" variant="fill" />;
  <CompoundBtn size="lg" />;
  <CompoundBtn />;

  ds.styles({ display: 'flex' })
    .variant({ prop: 'size', variants: { sm: { p: 4 }, lg: { p: 16 } } })
    .compound({ size: 'sm' }, { p: 0 })
    .states({ loading: { opacity: '0.5' } })
    .asElement('div');

  ds.styles({ display: 'flex' })
    .variant({ prop: 'size', variants: { sm: { p: 4 } } })
    .states({ loading: { opacity: '0.5' } })
    .asElement('div');

  const _compoundsInstance = ds
    .styles({ display: 'flex' })
    .variant({ prop: 'size', variants: { sm: { p: 4 } } })
    .compound({ size: 'sm' }, { p: 0 });
  // @ts-expect-error
  _compoundsInstance.variant({ variants: { fill: { p: 0 } } });

  ds.styles({ display: 'flex' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .variant({
      variants: {
        fill: { opacity: '1' },
        ghost: { opacity: '0.8' },
        subtle: { opacity: '0.6' },
      },
    })
    .compound({ variant: ['ghost', 'subtle'], size: 'sm' }, { p: 0 })
    .asElement('button');

  ds.styles({ display: 'flex' })
    .variant({ prop: 'size', variants: { sm: { p: 4 }, lg: { p: 16 } } })
    .variant({
      variants: { fill: { opacity: '1' }, ghost: { opacity: '0.8' } },
    })
    .compound({ variant: ['fill', 'ghost'], size: 'sm' }, { p: 0 })
    .compound({ size: 'lg' }, { p: 8 })
    .asElement('button');

  <SpaceOnly m={-4} />;
  <SpaceOnly m={-8} />;
  <SpaceOnly m={-16} />;

  <SpaceOnly mt={-4} />;
  <SpaceOnly mb={-8} />;
  <SpaceOnly mx={-16} />;

  // @ts-expect-error
  <SpaceOnly m={-99} />;

  // @ts-expect-error
  <SpaceOnly p={-4} />;

  <BtnBox type="submit" />;
  <BtnBox onClick={() => {}} />;
  <InputBox placeholder="type here" />;
  <DivBox role="banner" />;

  // @ts-expect-error
  <DivBox type="submit" />;

  // @ts-expect-error
  <BtnBox as="a" disabled />;

  const SizedInput = ds
    .styles({ display: 'block' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .asElement('input');

  <SizedInput size="sm" />;
  <SizedInput size="lg" />;
  // @ts-expect-error
  <SizedInput size={20} />;

  <SizedInput size="sm" placeholder="type here" />;

  const strictGroup = {
    p: { property: 'padding', scale: 'space' },
  } as const;

  const looseGroup = {
    gap: { property: 'gap', scale: 'space', strict: false },
    m: { property: 'margin', scale: 'space', negative: true, strict: false },
  } as const;

  const { system: strictLooseDs } = createSystem()
    .addGroup('strict', strictGroup)
    .addGroup('loose', looseGroup)
    .build();

  const StrictLooseBox = strictLooseDs
    .styles({ display: 'flex' })
    .system({ strict: true, loose: true })
    .asElement('div');

  <StrictLooseBox p={4} />;
  <StrictLooseBox p={16} />;

  // @ts-expect-error
  <StrictLooseBox p="2.5rem" />;

  // @ts-expect-error
  <StrictLooseBox p={13} />;
  <StrictLooseBox p="inherit" />;
  <SpaceOnly m="auto" />;

  const SatisfiesScale = ds
    .props({
      size: { property: 'width', scale: 'space' } satisfies CustomPropConfig,
    })
    .asElement('div');
  const PropertyConstScale = ds
    .props({ size: { property: 'width', scale: 'space' as const } })
    .asElement('div');
  const ConstScale = ds
    .props({ size: { property: 'width', scale: 'space' } } as const)
    .asElement('div');
  const LooseScale = ds
    .props({
      size: { property: 'width', scale: 'space', strict: false },
    } as const)
    .asElement('div');

  <SatisfiesScale size={13} />;
  <PropertyConstScale size={4} />;
  // @ts-expect-error
  <PropertyConstScale size={13} />;
  <ConstScale size={4} />;
  // @ts-expect-error
  <ConstScale size={13} />;
  <LooseScale size={13} />;
  <LooseScale size="2.5rem" />;

  <StrictLooseBox gap={4} />;
  <StrictLooseBox gap={16} />;

  <StrictLooseBox gap="2.5rem" />;
  <StrictLooseBox gap="clamp(1rem, 2vw, 3rem)" />;

  <StrictLooseBox m={-4} />;
  <StrictLooseBox m={-16} />;

  <StrictLooseBox m="-2.5rem" />;

  <StrictLooseBox gap={{ xs: '1rem', sm: 8, md: '2.5rem' }} />;

  const SlotRoot = ds
    .styles({ display: 'flex' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .variant({
      prop: 'tone',
      variants: { muted: { opacity: '0.6' }, bold: { opacity: '1' } },
    })
    .asElement('div');

  const SlotControl = ds
    .styles({ display: 'block' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .variant({
      prop: 'toggled',
      variants: { on: { opacity: '1' }, off: { opacity: '0.5' } },
    })
    .asElement('input');

  const SlotLabel = ds
    .styles({ display: 'inline' })
    .variant({
      prop: 'size',
      variants: { sm: { fontSize: 14 }, lg: { fontSize: 16 } },
    })
    .asElement('span');

  type RootVariants = VariantPropsOf<typeof SlotRoot>;
  type _RootHasSize = Assert<'size' extends keyof RootVariants ? true : false>;
  type _RootHasTone = Assert<'tone' extends keyof RootVariants ? true : false>;
  type _RootSizeValues = Assert<
    IsExact<RootVariants['size'], 'sm' | 'lg' | undefined>
  >;

  type PrintedVariants = VariantPropsOf<{
    extend: () => {
      variants: { tone: { prop?: number; variants: { a: {}; b: {} } } };
    };
  }>;
  type _PrintedToneValues = Assert<
    IsExact<PrintedVariants['tone'], 'a' | 'b' | undefined>
  >;

  type ControlVariants = VariantPropsOf<typeof SlotControl>;
  type _ControlHasSize = Assert<
    'size' extends keyof ControlVariants ? true : false
  >;
  type _ControlHasToggled = Assert<
    'toggled' extends keyof ControlVariants ? true : false
  >;

  type TestSlots = {
    Root: typeof SlotRoot;
    Control: typeof SlotControl;
    Label: typeof SlotLabel;
  };

  type Config = SharedConfig<TestSlots>;
  type _ConfigHasSize = Assert<'size' extends keyof Config ? true : false>;
  type _ConfigHasTone = Assert<'tone' extends keyof Config ? true : false>;

  const Composed = compose(
    { Root: SlotRoot, Control: SlotControl, Label: SlotLabel },
    { shared: { size: true } }
  );

  <Composed.Root size="sm">children</Composed.Root>;
  <Composed.Root size="lg" tone="bold">
    children
  </Composed.Root>;

  <Composed.Control className="extra" />;
  <Composed.Label>label text</Composed.Label>;

  <Composed.Control toggled="on" />;

  <Composed.Control size="lg" />;
  <Composed.Label size="lg">text</Composed.Label>;

  // @ts-expect-error
  Composed.Root.extend;
  // @ts-expect-error
  Composed.Control.extend;
  // @ts-expect-error
  Composed.Label.extend;

  compose(
    { Root: SlotRoot, Control: SlotControl, Label: SlotLabel },
    { shared: { tone: true } }
  );

  compose(
    { Root: SlotRoot, Control: SlotControl, Label: SlotLabel },
    { shared: { size: true, tone: true } }
  );

  compose(
    { Root: SlotRoot, Control: SlotControl, Label: SlotLabel },
    // @ts-expect-error
    { shared: { toggled: true } }
  );

  const Grouped = compose(
    { Root: SlotRoot, Control: SlotControl },
    { shared: {} }
  );
  <Grouped.Root size="sm" tone="bold">
    children
  </Grouped.Root>;
  <Grouped.Control toggled="on" />;

  compose({ Root: SlotRoot, Control: SlotControl }, { shared: { size: true } });

  compose(
    { Root: SlotRoot, Control: SlotControl },
    // @ts-expect-error
    { shared: { size: true }, context: true }
  );

  <SlotRoot asChild>
    <span>child</span>
  </SlotRoot>;

  <SlotRoot asChild={false}>children</SlotRoot>;

  // @ts-expect-error
  <SlotRoot asChild="yes">children</SlotRoot>;

  const WrappedRoot = ds
    .styles({ display: 'flex' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .variant({
      prop: 'tone',
      variants: { muted: { opacity: '0.6' }, bold: { opacity: '1' } },
    })
    .asComponent(Leaf);

  const WrappedControl = ds
    .styles({ display: 'block' })
    .variant({
      prop: 'size',
      variants: { sm: { p: 4 }, lg: { p: 16 } },
    })
    .asComponent(Leaf);

  type _WrappedIsBranded = Assert<
    typeof WrappedRoot extends AnyBrandedComponent ? true : false
  >;

  type WrappedConfig = SharedConfig<{
    Root: typeof WrappedRoot;
    Control: typeof WrappedControl;
  }>;
  type _WrappedConfigHasSize = Assert<
    'size' extends keyof WrappedConfig ? true : false
  >;
  type _WrappedConfigHasTone = Assert<
    'tone' extends keyof WrappedConfig ? true : false
  >;

  const WrappedComposed = compose(
    { Root: WrappedRoot, Control: WrappedControl },
    { shared: { size: true } }
  );
  <WrappedComposed.Root size="sm">children</WrappedComposed.Root>;
  <WrappedComposed.Control size="lg" />;

  compose(
    { Root: WrappedRoot, Control: WrappedControl },
    // @ts-expect-error
    { shared: { toggled: true } }
  );

  compose(
    { Root: SlotRoot, Control: WrappedControl, Label: SlotLabel },
    { shared: { size: true } }
  );

  // @ts-expect-error
  compose({ Control: SlotControl, Label: SlotLabel }, { shared: {} });
  // @ts-expect-error
  compose({ root: SlotRoot, Control: SlotControl }, { shared: {} });
  // @ts-expect-error
  composeWithContext({ Control: SlotControl }, { shared: {} });

  const Kept = compose(
    { Root: SlotRoot, Control: SlotControl, Label: SlotLabel },
    { shared: { size: true } }
  );
  type _KeptSlotKeys = Assert<
    IsExact<keyof typeof Kept, 'Root' | 'Control' | 'Label'>
  >;

  const _scaleBuilder1 = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addScale({
      name: 'space',
      values: { 0: '0', 4: '0.25rem', 8: '0.5rem' },
    });

  const _scaleBuilder2 = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addScale({
      name: 'sizes',
      emit: true,
      values: { navHeight: '48px' },
    });

  type Builder1Theme = ReturnType<(typeof _scaleBuilder1)['build']>;
  type _HasSpace = Assert<
    'space' extends keyof TokenScales<Builder1Theme> ? true : false
  >;

  const _scaleBuilder3 = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addScale({ name: 'space', values: { 0: '0', 8: '0.5rem' } })
    .addScale({ name: 'fontSizes', values: { 14: '0.875rem', 16: '1rem' } });

  type Builder3Theme = ReturnType<(typeof _scaleBuilder3)['build']>;
  type _HasBothScales = Assert<
    'space' extends keyof TokenScales<Builder3Theme>
      ? 'fontSizes' extends keyof TokenScales<Builder3Theme>
        ? true
        : false
      : false
  >;

  type _StructuralKeysAreNotScales = Assert<
    Extract<
      | 'systemPreference'
      | 'browserColorScheme'
      | 'modeBases'
      | 'manifest'
      | 'serialize'
      | 'varRef'
      | '__emitted',
      keyof TokenScales<Builder3Theme>
    > extends never
      ? true
      : false
  >;

  createTheme()
    // @ts-expect-error
    .addScale({ name: 'manifest', values: { entry: 'x' } });
  createTheme()
    // @ts-expect-error
    .extendScale('breakpoints', () => ({ wide: 1440 }));
  createTheme()
    // @ts-expect-error
    .declareContextualVars({ breakpoints: ['wide'] });

  type Builder2Theme = ReturnType<(typeof _scaleBuilder2)['build']>;
  type SizesType = Builder2Theme['sizes'];
  type _EmittedIsRaw = Assert<
    SizesType['navHeight'] extends string ? true : false
  >;

  type SpaceType = Builder1Theme['space'];
  type _RawIsString = Assert<SpaceType[0] extends string ? true : false>;

  type TestEmitted = EmittedScales<Builder2Theme>;
  type _EmittedHasSizes = Assert<'sizes' extends TestEmitted ? true : false>;

  type TestEmitted1 = EmittedScales<Builder1Theme>;
  type _SpaceNotEmitted = Assert<'space' extends TestEmitted1 ? false : true>;

  type TestTheme = typeof tokens;
  type TestColorsEmitted = EmittedScales<TestTheme>;
  type _ColorsEmitted = Assert<
    'colors' extends TestColorsEmitted ? true : false
  >;

  const _chainBuilder = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addScale({ name: 'space', values: { 8: '0.5rem' } })
    .addColors({ red: '#f00' })
    .addScale({ name: 'sizes', emit: true, values: { nav: '48px' } });

  type ChainTheme = ReturnType<(typeof _chainBuilder)['build']>;
  type ChainEmitted = EmittedScales<ChainTheme>;
  type _ChainHasColors = Assert<'colors' extends ChainEmitted ? true : false>;
  type _ChainHasSizes = Assert<'sizes' extends ChainEmitted ? true : false>;
  type _ChainNoSpace = Assert<'space' extends ChainEmitted ? false : true>;

  type ChainPaths = EmittedTokenPaths<ChainTheme>;
  type _HasColorsRed = Assert<'colors.red' extends ChainPaths ? true : false>;
  type _HasSizesNav = Assert<'sizes.nav' extends ChainPaths ? true : false>;
  type _NoSpacePath = Assert<'space.8' extends ChainPaths ? false : true>;

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ ember: '#ff2800' })
    .addColorModes('dark', {
      dark: { text: 'ember' },
      light: { text: 'ember' },
    })
    .addScale({
      name: 'shadows',
      values: { glow: '0 0 12px {colors.text}' },
    });

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addScale({ name: 'sizes', emit: true, values: { navHeight: '48px' } })
    .addScale({
      name: 'layout',
      values: { stickyTop: 'calc({sizes.navHeight} + 16px)' },
    });

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ ember: '#ff2800' })
    .addColorModes('dark', {
      dark: { text: 'ember', glow: 'ember' },
      light: { text: 'ember', glow: 'ember' },
    })
    .addScale({
      name: 'elevation',
      values: { glow: '0 0 8px {colors.glow/40}' },
    });

  type TestTokenScales = TokenScales<TestTheme>;
  type TestColors = TestTokenScales['colors'];
  type _ContextualBgInColors = Assert<
    'current-bg' extends keyof TestColors ? true : false
  >;

  type _PrimaryStillInColors = Assert<
    'primary' extends keyof TestColors ? true : false
  >;

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ red: '#f00' })
    // @ts-expect-error
    .declareContextualVars({ bogus: ['x'] });

  ds.styles({ bg: 'current-bg' }).asElement('div');
  ds.styles({ borderColor: 'current-bg' }).asElement('div');
  ds.styles({ color: 'current-bg' }).asElement('div');
  ds.styles({ fill: 'current-bg' }).asElement('div');

  // @ts-expect-error
  ds.styles({ fontSize: 'current-bg' }).asElement('div');
  // @ts-expect-error
  ds.styles({ p: 'current-bg' }).asElement('div');

  const _ctxBuilder = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ red: '#f00' })
    .declareContextualVars({
      colors: ['current-bg', 'current-border'],
    });

  type CtxTheme = ReturnType<(typeof _ctxBuilder)['build']>;
  type CtxColors = TokenScales<CtxTheme>['colors'];
  type _CtxHasBg = Assert<'current-bg' extends keyof CtxColors ? true : false>;
  type _CtxHasBorder = Assert<
    'current-border' extends keyof CtxColors ? true : false
  >;

  const _ctxRegistered = createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ red: '#f00' })
    .declareContextualVars(
      { colors: ['current-bg'] },
      {
        'current-bg': {
          syntax: '<color>',
          inherits: true,
          initialValue: 'transparent',
        },
      }
    );
  type CtxRegTheme = ReturnType<(typeof _ctxRegistered)['build']>;
  type CtxRegColors = TokenScales<CtxRegTheme>['colors'];
  type _CtxRegHasBg = Assert<
    'current-bg' extends keyof CtxRegColors ? true : false
  >;

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ red: '#f00' })
    .declareContextualVars(
      { colors: ['current-accent'] },
      { 'current-accent': { syntax: '*', inherits: false } }
    );

  createTheme()
    .addBreakpoints({ xs: 480, sm: 768, md: 1024, lg: 1200, xl: 1440 })
    .addColors({ red: '#f00' })
    .declareContextualVars(
      { colors: ['current-bg'] },
      // @ts-expect-error
      { 'not-declared': { syntax: '<color>', inherits: true } }
    );

  ds.styles({ containerType: 'inline-size' }).asElement('div');
  ds.styles({ containerName: 'card' }).asElement('div');
  ds.styles({ container: 'card / inline-size' }).asElement('div');
  ds.styles({ containerType: 'inline-size', containerName: 'card' }).asElement(
    'section'
  );

  ds.styles({ display: 'flex' }).system({ space: true }).asElement('div');
  ds.styles({ display: 'flex' })
    .system({ surface: true, text: true })
    .asElement('div');

  ds.styles({ display: 'flex' }).system({ p: true }).asElement('div');
  ds.styles({ display: 'flex' }).system({ bg: true }).asElement('div');
  ds.styles({ display: 'flex' }).system({ fontSize: true }).asElement('div');

  ds.styles({ display: 'flex' }).system({ ratio: true }).asElement('div');

  ds.styles({ display: 'flex' })
    .system({ space: true, ratio: true })
    .asElement('div');
  ds.styles({ display: 'flex' })
    .system({ surface: true, p: true, ratio: true })
    .asElement('div');

  // @ts-expect-error
  ds.styles({ display: 'flex' }).system({ bogus: true }).asElement('div');
  // @ts-expect-error
  ds.styles({ display: 'flex' }).system({ nonexistent: true }).asElement('div');

  // @ts-expect-error
  ds.styles({ display: 'flex' }).system({ layout: true }).asElement('div');

  const { system: overlapDs } = createSystem()
    .addGroup('flex', {
      gap: { property: 'gap', scale: 'space' } as const,
      flexDirection: { property: 'flexDirection' } as const,
    })
    .addGroup('grid', {
      gap: { property: 'gap', scale: 'space' } as const,
      gridTemplateColumns: { property: 'gridTemplateColumns' } as const,
    })
    .build();

  overlapDs.styles({ display: 'flex' }).system({ flex: true }).asElement('div');
  overlapDs.styles({ display: 'grid' }).system({ grid: true }).asElement('div');

  overlapDs
    .styles({ display: 'flex' })
    .system({ flex: true, gridTemplateColumns: true })
    .asElement('div');

  // @ts-expect-error
  overlapDs.styles({}).system({ nope: true }).asElement('div');

  const { system: ungroupedDs } = createSystem()
    .addGroup('space', {
      p: { property: 'padding', scale: 'space' } as const,
    })
    .addProps({
      customRatio: { property: 'aspectRatio' } as const,
    })
    .build();

  ungroupedDs
    .styles({ display: 'flex' })
    .system({ customRatio: true })
    .asElement('div');

  ungroupedDs
    .styles({ display: 'flex' })
    .system({ space: true, customRatio: true })
    .asElement('div');

  // @ts-expect-error
  ungroupedDs.styles({}).system({ fake: true }).asElement('div');

  const SinglePropBox = ds
    .styles({ display: 'flex' })
    .system({ p: true })
    .asElement('div');

  <SinglePropBox p={4} />;
  <SinglePropBox p={16} />;
  <SinglePropBox p={{ _: 4, md: 16 }} />;

  // @ts-expect-error
  <SinglePropBox p={{ _: 4, xxl: 16 }} />;
  // @ts-expect-error
  <SinglePropBox p={{ _: 4, mobile: 8 }} />;

  const GroupBox = ds
    .styles({ display: 'flex' })
    .system({ text: true })
    .asElement('div');

  <GroupBox fontSize={14} />;
  <GroupBox fontWeight={500} />;
  <GroupBox letterSpacing="-0.01em" />;

  const MixedBox = ds
    .styles({ display: 'flex' })
    .system({ space: true, ratio: true })
    .asElement('div');

  <MixedBox p={4} m={8} />;
  <MixedBox ratio="16:9" />;
  <MixedBox p={4} ratio="4:3" />;

  createSystem()
    .addProps({ gap: { property: 'gap' } as const })
    // @ts-expect-error
    .addGroup('gap', { spacing: { property: 'gap' } as const });

  createSystem()
    .addGroup('space', { p: { property: 'padding' } as const })
    // @ts-expect-error
    .addProps({ space: { property: 'padding' } as const });

  const BaseCard = ds
    .styles({ display: 'flex', flexDirection: 'column' })
    .variant({
      prop: 'size',
      defaultVariant: 'md',
      variants: {
        sm: { p: 4, fontSize: 14 },
        md: { p: 8, fontSize: 16 },
        lg: { p: 16, fontSize: 16 },
      },
    })
    .variant({
      prop: 'intent',
      variants: {
        primary: { bg: 'primary' },
        secondary: { bg: 'bg' },
      },
    })
    .asElement('div');

  const LinkCard = BaseCard.extend()
    .styles({ textDecoration: 'none' })
    .asElement('a');

  <LinkCard href="/home" size="lg" intent="primary" />;
  <LinkCard href="/about" target="_blank" />;

  const SectionCard = BaseCard.extend().asElement('section');
  <SectionCard size="sm" intent="secondary" />;

  <LinkCard size="sm" />;
  <LinkCard size="lg" intent="secondary" />;

  const BigCard = BaseCard.extend()
    .variant({
      prop: 'size',
      variants: { xl: { p: 16, fontSize: 16 } },
    })
    .asElement('div');

  <BigCard size="xl" />;
  <BigCard size="sm" intent="primary" />;

  BaseCard.extend().variant({
    prop: 'size',
    defaultVariant: 'sm',
    variants: { xl: { p: 16, fontSize: 16 } },
  });

  const ElevatedCard = BaseCard.extend()
    .variant({
      prop: 'elevation',
      variants: {
        flat: { boxShadow: 'none' },
        raised: { boxShadow: '0 2px 4px rgba(0,0,0,0.2)' },
      },
    })
    .asElement('div');

  <ElevatedCard size="md" intent="primary" elevation="raised" />;

  const StatefulCard = ds
    .styles({ display: 'block' })
    .states({ highlighted: { opacity: '1' } })
    .asElement('div');

  const ActiveCard = StatefulCard.extend()
    .states({ active: { bg: 'primary' } })
    .asElement('div');

  <ActiveCard active />;

  <StatefulCard highlighted />;

  const LayoutCard = BaseCard.extend().system({ space: true }).asElement('div');

  <LayoutCard p={8} m={4} size="sm" />;

  const CompoundCard = BaseCard.extend()
    .compound({ size: 'lg', intent: 'primary' }, { boxShadow: 'none' })
    .asElement('div');

  <CompoundCard size="lg" intent="primary" />;

  const Level1 = ds
    .styles({ display: 'block' })
    .variant({ prop: 'tone', variants: { muted: { opacity: '0.5' } } })
    .asElement('div');

  const Level2 = Level1.extend()
    .variant({ prop: 'density', variants: { tight: { p: 4 } } })
    .asElement('section');

  const Level3 = Level2.extend()
    .variant({
      prop: 'elevation',
      variants: { low: { boxShadow: 'none' } },
    })
    .asElement('article');

  type Level3Props = ComponentPropsWithRef<typeof Level3>;
  type _L3HasTone = Assert<'tone' extends keyof Level3Props ? true : false>;
  type _L3HasDensity = Assert<
    'density' extends keyof Level3Props ? true : false
  >;
  type _L3HasElevation = Assert<
    'elevation' extends keyof Level3Props ? true : false
  >;

  <Level3 tone="muted" density="tight" elevation="low" />;

  // @ts-expect-error
  ds.styles({ display: 'flex' }).extend();

  ds.styles({ display: 'flex' })
    .variant({ prop: 'tone', variants: { muted: { opacity: '0.5' } } })
    // @ts-expect-error
    .extend();

  // @ts-expect-error
  ds.styles({ display: 'flex' }).system({ space: true }).extend();

  BaseCard.extend()
    .styles({ display: 'grid' })
    // @ts-expect-error
    .extend();

  const ReExtendedLevel3 = Level3.extend()
    .styles({ display: 'flex' })
    .asElement('div');
  <ReExtendedLevel3 tone="muted" density="tight" elevation="low" />;

  return null;
}

ds.styles({}).props({
  sizing: {
    property: 'width',
    transform: (val: string | number) =>
      typeof val === 'number' ? `${val}px` : val,
  },
});

ds.styles({}).props({
  sizing: {
    property: 'width',
    // @ts-expect-error
    transform: (val: string | number) => ({ width: `${val}px` }),
  },
});

const localDouble = (val: string | number) => `${Number(val) * 2}px`;
const localTwice = localDouble;
function localHalf(val: string | number) {
  return `${Number(val) / 2}px`;
}
const localNamed = createTransform('double', (val) => `${Number(val) * 3}px`);
const LocalRefs = ds
  .styles({})
  .props({
    wide: { property: 'width', transform: localDouble },
    tall: { property: 'height', transform: localTwice },
    thin: { property: 'maxWidth', transform: localHalf },
    ring: { property: 'marginLeft', transform: localNamed },
    tone: {
      property: 'minWidth',
      scale: { sm: '1px' },
      transform: localDouble,
    },
  })
  .asElement('div');
void (<LocalRefs wide={13} tall="2rem" thin={{ _: 4 }} ring="4px" tone="sm" />);
// @ts-expect-error
void (<LocalRefs wide={true} />);
// @ts-expect-error
void (<LocalRefs tone="banana" />);
// @ts-expect-error
void (<LocalRefs widee={13} />);
const localBoolean = (val: boolean) => String(val);
ds.styles({}).props({
  // @ts-expect-error
  bad: { property: 'width', transform: localBoolean },
});

const ImportedRefs = ds
  .styles({})
  .props({
    wide: { property: 'width', transform: importedDouble },
    thin: { property: 'maxWidth', transform: sharedHalf },
    fourth: { property: 'marginRight', transform: sharedQuarter },
    ring: { property: 'marginLeft', transform: sharedNamed },
    tone: {
      property: 'minWidth',
      scale: { sm: '1px' },
      transform: importedDouble,
    },
  })
  .asElement('div');
void (
  <ImportedRefs wide={13} thin={{ _: 4 }} fourth="1rem" ring="4px" tone="sm" />
);
// @ts-expect-error
void (<ImportedRefs wide={true} />);
// @ts-expect-error
void (<ImportedRefs tone="banana" />);
// @ts-expect-error
void (<ImportedRefs widee={13} />);
ds.styles({}).props({
  // @ts-expect-error
  bad: { property: 'width', transform: sharedBoolean },
});

const InheritBase = ds
  .styles({})
  .props({
    wide: { property: 'width', transform: localDouble },
    tone: { property: 'minWidth', scale: { sm: '1px' } },
  })
  .asElement('div');
const InheritChild = InheritBase.extend()
  .styles({ display: 'block' })
  .asElement('div');
const InheritGrand = InheritChild.extend().asElement('section');
const InheritOverride = InheritBase.extend()
  .props({
    tone: { property: 'minWidth', scale: { lg: '2px' } },
    extra: { property: 'height', transform: importedDouble },
  })
  .asElement('div');
const InheritOverrideChild = InheritOverride.extend().asElement('div');
void (<InheritChild wide={13} tone="sm" />);
void (<InheritGrand wide={{ _: 4 }} tone="sm" />);
void (<InheritOverride wide={13} tone="lg" extra={2} />);
void (<InheritOverrideChild wide="2rem" tone="lg" extra={{ _: 1 }} />);
void (<InheritBase tone="sm" />);
// @ts-expect-error
void (<InheritChild tone="banana" />);
// @ts-expect-error
void (<InheritGrand wide={true} />);
// @ts-expect-error
void (<InheritChild widee={13} />);
// @ts-expect-error
void (<InheritOverride tone="sm" />);
// @ts-expect-error
void (<InheritOverrideChild tone="sm" />);
// @ts-expect-error
void (<InheritBase extra={2} />);

const AliasBox = ds
  .styles({ display: 'flex' })
  .system({ space: true, surface: true })
  .asElement('div');

void (<AliasBox _hover={{ p: 8 }} />);
void (<AliasBox _hover={{ bg: 'primary' }} />);
void (<AliasBox _disabled={{ p: 16 }} />);
void (<AliasBox _before={{ p: 8 }} />);
void (<AliasBox _active={{ bg: 'red' }} />);
void (<AliasBox _focusVisible={{ p: 8, bg: 'primary' }} />);

void (<AliasBox p={8} bg="primary" _hover={{ bg: 'red' }} />);

// @ts-expect-error
void (<AliasBox _groupHover={{ p: 8 }} />);

const ExtendedAlias = AliasBox.extend()
  .styles({ display: 'grid' })
  .asElement('section');
void (<ExtendedAlias _hover={{ p: 8 }} />);
void (<ExtendedAlias _disabled={{ bg: 'red' }} />);
void (<ExtendedAlias _enabled={{ p: 8 }} />);
ds.styles({ _enabled: { _hover: { opacity: '0.8' } } });

import type { ConditionsOf, SelectorsOf } from '../../src';

type _CondsPublished = Assert<
  IsExact<
    ConditionsOf<typeof ds>,
    '_motionReduce' | '_cardSm' | '_supportsGrid'
  >
>;
type _SelsPublished = Assert<IsExact<SelectorsOf<typeof ds>, '_hoverChild'>>;

ds.styles({ _motionReduce: { transition: 'none' } });
ds.styles({ display: 'flex' }).variant({
  prop: 'size',
  base: { _cardSm: { p: 8 } },
  variants: {
    sm: { _motionReduce: { transition: 'none' } },
    lg: { _supportsGrid: { display: 'grid' } },
  },
});
ds.styles({ display: 'flex' })
  .variant({ prop: 'size', variants: { sm: { p: 4 }, lg: { p: 16 } } })
  .compound({ size: 'sm' }, { _supportsGrid: { display: 'grid' } });
ds.styles({ display: 'flex' }).states({
  loading: { _motionReduce: { transition: 'none' } },
});

// @ts-expect-error
ds.styles({ _motionReduc: { transition: 'none' } });
// @ts-expect-error
ds.styles({ _bogusAlias: { p: 4 } });
// @ts-expect-error
ds.styles({ '@containr card (min-width: 400px)': { p: 8 } });
// @ts-expect-error
ds.styles({ '@medai (min-width: 400px)': { p: 8 } });

ds.styles({ _motionReduce: { p: 8 } });
// @ts-expect-error
ds.styles({ _motionReduce: { p: 199 } });
ds.styles({ _hover: { _cardSm: { p: 4 } } });
// @ts-expect-error
ds.styles({ _hover: { _cardSm: { p: 199 } } });

ds.styles({
  _hover: {
    _cardSm: {
      '&:focus-visible': {
        _supportsGrid: {
          _motionReduce: {
            '&::after': {
              _hoverChild: {
                p: 4,
              },
            },
          },
        },
      },
    },
  },
});
ds.styles({
  _hover: {
    _cardSm: {
      '&:focus-visible': {
        _supportsGrid: {
          _motionReduce: {
            '&::after': {
              _hoverChild: {
                // @ts-expect-error
                p: 199,
              },
            },
          },
        },
      },
    },
  },
});

ds.styles({
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
});
ds.styles({ '@media print': { display: 'none' } });
ds.styles({ '@media (400px <= width < 800px)': { p: 8 } });
ds.styles({ '@supports (display: grid)': { display: 'grid' } });
ds.styles({ '@container card (min-width: 400px)': { p: 8 } });
ds.styles({ '@container (min-width: 400px)': { p: 8 } });
ds.styles({ '&[data-state="open"]': { p: 4, display: 'block' } });
// @ts-expect-error
ds.styles({ '@supprts (display: grid)': { display: 'grid' } });

ds.styles({ _hoverChild: { p: 4, bg: 'primary' } });
void (<AliasBox _hoverChild={{ p: 8 }} />);
void (<AliasBox _hoverChild={{ bg: 'primary' }} />);
// @ts-expect-error
ds.styles({ _hoverChil: { p: 4 } });
// @ts-expect-error
void (<AliasBox _hoverChil={{ p: 8 }} />);

ds.styles({ outlineWidth: { _: '1px', sm: '2px' } });
ds.styles({ outlineWidth: '1px' });
ds.styles({ outlineColor: { _: 'red', sm: 'blue' } });
// @ts-expect-error
ds.styles({ outlineWidth: { _: '1px', xxl: '2px' } });
// @ts-expect-error
ds.styles({ outlineWidth: { _: '1px', sm: true } });

// @ts-expect-error
void createSystem().addConditions({ _open: '&[data-state="open"]' });
// @ts-expect-error
void createSystem().addConditions({ _spin: '@keyframes spin' });
void createSystem().addConditions({
  _fineHover: '@media (hover: hover) and (pointer: fine)',
});

{
  const CondBox = ds.styles({ display: 'flex' }).asElement('div');
  // @ts-expect-error
  void (<CondBox _motionReduce={{ p: 4 }} />);
}

ds.styles({ p: '2cqi' });
ds.styles({ p: '50cqw' });
ds.styles({ m: '2cqi' });
ds.styles({ p: { _: 8, sm: '2cqi' } });
// @ts-expect-error
ds.styles({ p: '2vw' });
// @ts-expect-error
ds.styles({ p: 'cqi' });

ds.styles({ '@container card (min-width: 400px)': { p: '2cqi' } });
ds.styles({ _motionReduce: { p: '50cqw' } });
// @ts-expect-error
ds.styles({ '@container card (min-width: 400px)': { p: '2vw' } });
ds.styles({ '&:hover': { outlineWidth: { _: '1px', sm: '2px' } } });
ds.styles({
  '@supports (display: grid)': { outlineWidth: { _: '1px', sm: '2px' } },
});
// @ts-expect-error
ds.styles({ '&:hover': { outlineWidth: { _: '1px', xxl: '2px' } } });

ds.styles({ _motionReduce: { transition: 'none' } });
ds.styles({ _motionSafe: { transition: 'none' } });
ds.styles({ _print: { display: 'none' } });
ds.styles({ _portrait: { display: 'block' } });
ds.styles({ _landscape: { display: 'flex' } });
ds.styles({ _moreContrast: { outline: '2px solid' } });
ds.styles({ _lessContrast: { outline: 'none' } });
ds.styles({ _osDark: { colorScheme: 'dark' } });
ds.styles({ _osLight: { colorScheme: 'light' } });

ds.styles({ _osDark: { p: 8 } });
// @ts-expect-error
ds.styles({ _osDark: { p: 199 } });
ds.styles({ _hover: { _print: { p: 4 } } });

// @ts-expect-error
ds.styles({ _osDrak: { display: 'none' } });

void createSystem().addConditions({
  _print: '@media print and (min-resolution: 300dpi)',
});
void createSystem().addConditions({
  _osDark: '@media (prefers-color-scheme: dark)',
});

{
  // @ts-expect-error
  void createSystem().addConditions({ _expanded: '@media (min-width: 40em)' });
  // @ts-expect-error
  void createSystem().addSelectors({ _print: '&[data-print]' });

  const userSels = createSystem().addSelectors({ _open: '&[data-open]' });
  // @ts-expect-error
  void userSels.addConditions({ _open: '@media (hover: hover)' });

  const userConds = createSystem().addConditions({ _paper: '@media print' });
  // @ts-expect-error
  void userConds.addSelectors({ _paper: '&[data-paper]' });

  void createSystem().addSelectors({
    _disabled: '&:disabled, &[data-state="disabled"]',
  });

  const kitSys = createSystem()
    .addConditions({ _kitCond: '@media print' })
    .addSelectors({ _kitSel: '&[data-kit]' })
    .build().system;
  const kitConsumer = createSystem().extend(kitSys);
  // @ts-expect-error
  void kitConsumer.addSelectors({ _kitCond: '&[data-x]' });
  // @ts-expect-error
  void kitConsumer.addConditions({ _kitSel: '@media print' });

  const widenedConds: Record<`_${string}`, `@media${string}`> = {
    _dyn: '@media (min-width: 30em)',
  };
  const widened = createSystem().addConditions(widenedConds);
  void widened.addSelectors({ _hoverChild: '&:hover > *' });
  // @ts-expect-error
  void widened.addSelectors({ _print: '&[data-print]' });

  const widenedBuilt = widened
    .addConditions({ _dense: '@media print' })
    .build();
  type _WidenedContributesNothing = Assert<
    IsExact<ConditionsOf<typeof widenedBuilt.system>, '_dense'>
  >;
  // @ts-expect-error
  ds.styles({ _madeUpAlias: { p: 4 } });

  const liveGate = createSystem()
    .addSelectors({ _pane: '&[data-pane]' })
    .addConditions({ _dense: '@media print' })
    .build();
  type _CondsInferenceSurvives = Assert<
    IsExact<ConditionsOf<typeof liveGate.system>, '_dense'>
  >;
}

void createKeyframes({
  pulse: {
    '0%': { bg: 'primary' },
    '100%': { bg: 'bg' },
  },
});

void createKeyframes({
  fade: {
    '0%': { p: 8 },
    '100%': { p: 16 },
  },
});

// @ts-expect-error
void createKeyframes({ broken: { '0%': { bg: 'nonexistent' } } });

void createGlobalStyles({
  'html, body': { bg: 'bg', color: 'primary' },
  body: { p: 16 },
});

void createGlobalStyles(
  { body: { p: 16 } },
  {
    fontFaces: [
      {
        family: 'Inter',
        src: [{ url: '/fonts/inter.woff2', format: 'woff2' }],
        weight: '100 900',
        display: 'swap',
      },
    ],
  }
);

void createGlobalStyles(
  { body: { p: 16 } },
  {
    fontFaces: [
      // @ts-expect-error
      { family: 'Inter', src: [{ url: '/f.woff2' }], variant: 'small-caps' },
    ],
  }
);

// @ts-expect-error
void createGlobalStyles({ body: { bg: 'nonexistent' } });

void createGlobalStyles([
  { family: 'Inter', src: [{ url: '/fonts/inter.woff2', format: 'woff2' }] },
]);

void createGlobalStyles([
  // @ts-expect-error
  { family: 'Inter', src: [{ url: '/f.woff2' }], variant: 'small-caps' },
]);

interface BadgeProps {
  label: string;
  className?: string;
}

function Badge({ label, className }: BadgeProps) {
  return <span className={className}>{label}</span>;
}

const ForwardedBadge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ label, className }, ref) => (
    <span className={className} ref={ref}>
      {label}
    </span>
  )
);

class ClassBadge extends Component<BadgeProps> {
  render() {
    return <span className={this.props.className}>{this.props.label}</span>;
  }
}

const StyledBadge = ds
  .styles({ display: 'inline-flex' })
  .variant({
    prop: 'tone',
    variants: { calm: { opacity: '1' }, loud: { opacity: '0.5' } },
  })
  .asComponent(Badge);

const _StyledForwardedBadge = ds
  .styles({ display: 'inline-flex' })
  .asComponent(ForwardedBadge);

const _StyledClassBadge = ds
  .styles({ display: 'inline-flex' })
  .asComponent(ClassBadge);

void (<StyledBadge label="hi" className="extra" tone="calm" />);

// @ts-expect-error
void (<StyledBadge tone="calm" />);

// @ts-expect-error
void (<StyledBadge label="hi" notAProp={1} />);

const ExtendedBadge = StyledBadge.extend()
  .styles({ display: 'flex' })
  .asComponent(Badge);
void (<ExtendedBadge label="hi" />);

{
  const kitBuild = createSystem()
    .addGroup('kitSurface', {
      kitGlow: { property: 'boxShadow' },
    })
    .build();
  const kitDs = kitBuild.system;
  const kitBundle = {
    system: kitDs,
    tokens: { colors: { externalAccent: '#f0f' } },
  };

  void createSystem()
    .from(kitDs)
    .from(kitDs)
    .addGroup('space', { m: { property: 'margin' } })
    .build();

  const { system: fromBundle } = createSystem().from(kitBundle).build();
  void fromBundle.styles({ kitGlow: '0 0 4px' }).system({ kitSurface: true });

  const { system: fromThemeBundle } = createSystem()
    .from({ system: kitDs, theme: { colors: { accent: '#f0f' } } })
    .build();
  void fromThemeBundle
    .styles({ kitGlow: '0 0 4px' })
    .system({ kitSurface: true });

  const { system: consumer } = createSystem()
    .from(kitDs)
    .addGroup('space', { m: { property: 'margin', scale: 'space' } })
    .build();
  void consumer.styles({}).system({ kitSurface: true, space: true });

  // @ts-expect-error
  void createSystem()
    .addGroup('space', { m: { property: 'margin' } })
    .from(kitDs);

  const { system: aliased } = createSystem({ includes: [kitDs] })
    .addGroup('space', { m: { property: 'margin' } })
    .build();
  // @ts-expect-error
  void aliased.styles({}).system({ kitSurface: true, space: true });

  // @ts-expect-error
  void createSystem().from({ notASystem: true });

  const publishedBundle: LibraryBundle = kitBundle;
  const { system: fromPublished } = createSystem()
    .from(publishedBundle)
    .addGroup('space', { m: { property: 'margin' } })
    .build();
  void fromPublished.styles({}).system({ space: true });
  // @ts-expect-error
  void fromPublished.styles({}).system({ kitSurface: true });
  void createTheme().from(publishedBundle).addColors({ ink: '#111' }).build();
}

{
  const kitBuild = createSystem()
    .addGroup('kitSurface', {
      kitGlow: { property: 'boxShadow' },
    })
    .build();
  const kitDs = kitBuild.system;
  const kitBundle = {
    system: kitDs,
    theme: { colors: { externalAccent: '#f0f' } },
  };

  void createSystem()
    .extend(kitDs)
    .extend(kitDs)
    .addGroup('space', { m: { property: 'margin' } })
    .build();

  const { system: extendBundle } = createSystem().extend(kitBundle).build();
  void extendBundle.styles({ kitGlow: '0 0 4px' }).system({ kitSurface: true });

  const { system: consumer } = createSystem()
    .extend(kitDs)
    .addGroup('space', { m: { property: 'margin', scale: 'space' } })
    .build();
  void consumer.styles({}).system({ kitSurface: true, space: true });

  // @ts-expect-error
  void createSystem()
    .addProps({ m: { property: 'margin' } })
    .extend(kitDs);

  // @ts-expect-error
  void createSystem().extend({ notASystem: true });

  const publishedBundle: LibraryBundle = kitBundle;
  const { system: extendPublished } = createSystem()
    .extend(publishedBundle)
    .addGroup('space', { m: { property: 'margin' } })
    .build();
  void extendPublished.styles({}).system({ space: true });
  // @ts-expect-error
  void extendPublished.styles({}).system({ kitSurface: true });
}

{
  const kitTheme = createTheme()
    .addBreakpoints({ sm: 768 })
    .addColors({ ember: '#ff2800' })
    .addScale({ name: 'kitSpace', values: { 4: '0.25rem' } })
    .build();
  const kitDs = createSystem()
    .addGroup('kitSurface', { kitGlow: { property: 'boxShadow' } })
    .build().system;

  void createTheme()
    .extend(kitTheme)
    .extendScale('kitSpace', () => ({ 8: '0.5rem' }))
    .build();

  const extendedKitTheme = createTheme().extend(kitTheme).build();
  type _ExtendedThemeKeepsEmittedColors = Assert<
    'colors' extends EmittedScales<typeof extendedKitTheme> ? true : false
  >;

  void createTheme()
    .extend(kitTheme)
    .extend(kitTheme)
    .addColors({ ink: '#111111' })
    .build();

  void createTheme()
    .extend({ system: kitDs, theme: kitTheme })
    .extendScale('kitSpace', () => ({ 8: '0.5rem' }))
    .build();

  void createTheme()
    .extend({ system: kitDs, tokens: kitTheme })
    .extendScale('kitSpace', () => ({ 8: '0.5rem' }))
    .build();

  // @ts-expect-error
  void createTheme().addColors({ ink: '#111111' }).extend(kitTheme);

  void createTheme().addColors({ ink: '#111111' }).from(kitTheme).build();
  void createTheme().extend(kitTheme).from(kitTheme).build();

  const publishedBundle: LibraryBundle = {
    system: kitDs,
    theme: kitTheme,
  };
  void createTheme()
    .extend(publishedBundle)
    .addColors({ ink: '#111111' })
    .build();

  class ThemeWithMethod {
    spacing = { sm: '4px' };
    ghostMethod() {}
  }
  const extendedClassTheme = createTheme()
    .extend(new ThemeWithMethod())
    .build();
  void extendedClassTheme.spacing.sm;
  // @ts-expect-error
  extendedClassTheme.ghostMethod();

  const maybeCallable: { slot: string | (() => string) } = {
    slot: () => 'runtime skips this value',
  };
  const extendedMaybeCallable = createTheme().extend(maybeCallable).build();
  // @ts-expect-error
  extendedMaybeCallable.slot;
}

{
  const kitBuild = createSystem()
    .addGroup('kitSurface', { kitGlow: { property: 'boxShadow' } })
    .build();
  const kitMotion = kitBuild.createKeyframes({
    pulse: { '0%': { opacity: 0 }, '100%': { opacity: 1 } },
  });
  const sealedKit = kitBuild.registerKeyframes({ kitMotion }).seal();

  void sealedKit.styles({}).system({ kitSurface: true });
  void sealedKit.toConfig();
  void sealedKit.getVocabularyRecord();

  type _KitVocab = Assert<IsExact<VocabularyOf<typeof sealedKit>, 'kitMotion'>>;

  const plainSealed = createSystem().build().seal();
  type _EmptyVocab = Assert<IsExact<VocabularyOf<typeof plainSealed>, never>>;
  const hostOfEmpty = createSystem().extend(plainSealed).build();
  type _HostOfEmptyVocab = Assert<
    IsExact<VocabularyOf<ReturnType<typeof hostOfEmpty.seal>>, never>
  >;

  const dupBundle = createSystem().build();
  const motion = dupBundle.createKeyframes({ spin: { '0%': { opacity: 0 } } });
  void dupBundle
    .registerKeyframes({ motion })
    // @ts-expect-error
    .registerKeyframes({ motion });

  // @ts-expect-error
  void sealedKit.registerKeyframes;

  void createSystem()
    .build()
    // @ts-expect-error
    .registerKeyframes({ bogus: { frames: {} } });

  const consumerBundle = createSystem().extend(sealedKit).build();
  const consumerMotion = consumerBundle.createKeyframes({
    blink: { '0%': { opacity: 1 } },
  });
  // @ts-expect-error
  void consumerBundle.registerKeyframes({ kitMotion: consumerMotion });
  const consumerSealed = consumerBundle
    .registerKeyframes({ appMotion: consumerMotion })
    .seal();
  type _MergedVocab = Assert<
    IsExact<VocabularyOf<typeof consumerSealed>, 'kitMotion' | 'appMotion'>
  >;

  const viaLiteral = createSystem().extend({ system: sealedKit }).build();
  // @ts-expect-error
  void viaLiteral.registerKeyframes({ kitMotion: consumerMotion });

  const publishedVocabBundle: LibraryBundle<'kitMotion'> = {
    system: sealedKit,
  };
  const viaAnnotated = createSystem().extend(publishedVocabBundle).build();
  // @ts-expect-error
  void viaAnnotated.registerKeyframes({ kitMotion: consumerMotion });

  const publishedErased: LibraryBundle = { system: sealedKit };
  const viaErased = createSystem().extend(publishedErased).build();
  const erasedSealed = viaErased
    .registerKeyframes({ kitMotion: consumerMotion })
    .seal();
  type _ErasedVocab = Assert<
    IsExact<VocabularyOf<typeof erasedSealed>, 'kitMotion'>
  >;

  const unsealedKit = createSystem()
    .addGroup('kitSurface', { kitGlow: { property: 'boxShadow' } })
    .build().system;
  void createSystem().extend(unsealedKit).build();
  void createSystem()
    .extend(unsealedKit)
    .addConditions({ _cardSm: '@container card (min-width: 200px)' })
    .build();

  const widened: Record<string, typeof kitMotion> = { anything: kitMotion };
  // @ts-expect-error
  void createSystem().build().registerKeyframes(widened);

  const gsBundle = createSystem().build();
  const gsMotion = gsBundle.createKeyframes({
    spin: { '0%': { opacity: 0 } },
  });
  const gsReset = gsBundle.createGlobalStyles({ body: { margin: 0 } });
  void gsBundle
    .registerKeyframes({ motion: gsMotion })
    // @ts-expect-error
    .registerGlobalStyles({ motion: gsReset });
  const gsSealed = gsBundle
    .registerKeyframes({ motion: gsMotion })
    .registerGlobalStyles({ gsReset })
    .seal();
  type _MixedVocab = Assert<
    IsExact<VocabularyOf<typeof gsSealed>, 'motion' | 'gsReset'>
  >;
}

void TypeTests;

import type { ThemeBuilder } from '../../src';

function EmittedScaleNames() {
  type _Union = ThemeBuilder<{}, 'colors'>;
  type _UnionOfTwo = ThemeBuilder<{}, 'colors' | 'space'>;

  const emittedTheme = createTheme()
    .addScale({ name: 'space', values: { 1: '4px' }, emit: true })
    .addColors({ ink: '#000' })
    .build();
  type _EmittedSet = Assert<
    IsExact<typeof emittedTheme.__emitted, { space: true; colors: true }>
  >;
  // @ts-expect-error
  type _EmittedTuple = (typeof emittedTheme.__emitted)[0];
}

void EmittedScaleNames;

function InterfaceScales() {
  interface Elements {
    headerHeight: string;
    railWidth: number;
  }
  interface Tones {
    primary: { _: string; hover: string };
  }
  interface NotAScale {
    headerHeight: boolean;
  }
  createTheme().addScale({ name: 'elements', values: {} as Elements });
  createTheme().addScale({ name: 'tones', values: {} as Tones });
  // @ts-expect-error
  createTheme().addScale({ name: 'bad', values: {} as NotAScale });
  // @ts-expect-error
  createTheme().addScale({ name: 'bad', values: {} as { a: { _: boolean } } });
  createTheme().addScale({
    name: 'conditional',
    values: { x: {} as { _?: string; hover?: string } },
  });
  // @ts-expect-error
  createTheme().addScale({ name: 'bad', values: { x: () => 42 } });
}

void InterfaceScales;

const FitColumn = ds
  .styles({})
  .variant({
    prop: 'fit',
    defaultVariant: true,
    variants: { true: { width: 'fit-content' }, false: {} },
  })
  .asElement('div');
const SizedBox = ds
  .styles({})
  .variant({ prop: 'size', variants: { small: {}, large: {} } })
  .asElement('div');

function BooleanVariants() {
  void (<FitColumn fit />);
  void (<FitColumn fit={false} />);
  void (<FitColumn fit="true" />);
  // @ts-expect-error
  void (<SizedBox size />);
  // @ts-expect-error
  void (<FitColumn fit="yes" />);
  ds.styles({}).variant({
    prop: 'size',
    // @ts-expect-error
    defaultVariant: true,
    variants: { small: {} },
  });
}

void BooleanVariants;

function optionKey<K extends string>(key: K): VariantKeyOf<K> {
  return key;
}

void optionKey;

const CalcBox = ds
  .styles({ mt: 'calc({space.4} * -1)', mb: 'calc(100% - {fontSizes.16})' })
  .variant({
    prop: 'tone',
    variants: { tight: { mt: 'calc({space.8} * -1)' } },
  })
  .states({ raised: { mb: { _: 4, md: 'calc({space.16} + 2px)' } } })
  .system({ space: true })
  .asElement('div');
type CalcBoxPadding = ComponentPropsWithRef<typeof CalcBox>['p'];

function CalcTokenValues() {
  // @ts-expect-error
  const _runtime: CalcBoxPadding = 'calc({space.4} + 2px)';
  // @ts-expect-error
  void (<CalcBox mt="calc({space.8} * -1)" />);
  // @ts-expect-error
  ds.styles({ mt: 'calc(1px * 2)' });
  // @ts-expect-error
  ds.styles({ mt: 'calc({spaces.4} * -1)' });
  // @ts-expect-error
  ds.styles({ mt: '{space.4} * 2' });
}

void CalcTokenValues;

import type { AnimusProps } from '../../src';

const PublicText = ds
  .styles({})
  .variant({ prop: 'tone', variants: { muted: {}, loud: {} } })
  .states({ strong: { fontWeight: 700 } })
  .system({ space: true })
  .asElement('p');
type PublicTextProps = AnimusProps<typeof PublicText>;
const ActionTarget = forwardRef<HTMLButtonElement, { label: string }>(
  ({ label }, ref) => <button ref={ref}>{label}</button>
);
const PublicAction = ds
  .styles({})
  .system({ space: true })
  .asComponent(ActionTarget);
type PublicActionProps = AnimusProps<typeof PublicAction>;
const WrappedText = (props: PublicTextProps) => <PublicText {...props} />;

function PublicProps() {
  const text: PublicTextProps = {
    mt: 4,
    tone: 'muted',
    strong: true,
    children: 'x',
  };
  const action: PublicActionProps = { label: 'go', p: 8 };
  void [text, action, WrappedText, PublicText.extend()];
  void (<PublicText _hover={{ mt: 4 }} />);
  // @ts-expect-error
  const _alias: PublicTextProps = { _hover: { mt: 4 } };
  // @ts-expect-error
  const _offScale: PublicTextProps = { mt: 17 };
  // @ts-expect-error
  const _missing: PublicActionProps = { p: 8 };
}

void PublicProps;

interface ForwardTargetProps {
  size?: 'small' | 'large';
  error?: boolean;
  label?: string;
}
const ForwardTarget = forwardRef<HTMLInputElement, ForwardTargetProps>(
  ({ label }, ref) => <input ref={ref} aria-label={label} />
);
const NarrowTarget = forwardRef<HTMLInputElement, { size?: 'small' }>(
  (_, ref) => <input ref={ref} aria-label="narrow" />
);
const LabelTarget = forwardRef<HTMLInputElement, { label?: string }>(
  ({ label }, ref) => <input ref={ref} aria-label={label} />
);
const RequiringTarget = forwardRef<
  HTMLInputElement,
  { size: 'small' | 'large'; error: boolean }
>(({ size }, ref) => <input ref={ref} aria-label={size} />);
const forwardBase = ds
  .styles({})
  .variant({
    prop: 'size',
    defaultVariant: 'small',
    variants: { small: {}, large: {} },
  })
  .states({ error: {} });
const undefaultedBase = ds
  .styles({})
  .variant({ prop: 'size', variants: { small: {}, large: {} } })
  .states({ error: {} });

function AsComponentForward() {
  const Listed = forwardBase.asComponent(ForwardTarget, {
    forward: ['size', 'error'],
  });
  const All = forwardBase.asComponent(ForwardTarget, { forward: true });
  void (<Listed size="large" error label="x" />);
  void (<All />);
  const Defaulted = forwardBase.asComponent(RequiringTarget, { forward: true });
  void (<Defaulted />);
  const Undefaulted = undefaultedBase.asComponent(RequiringTarget, {
    forward: true,
  });
  void (<Undefaulted size="large" />);
  // @ts-expect-error
  void (<Undefaulted />);
  // @ts-expect-error
  forwardBase.asComponent(NarrowTarget, { forward: ['size'] });
  // @ts-expect-error
  forwardBase.asComponent(LabelTarget, { forward: true });
  // @ts-expect-error
  forwardBase.asComponent(ForwardTarget, { forward: ['label'] });
}

void AsComponentForward;

const varRefColor = tokens.varRef('colors.red');
type _VarRefNullable = Assert<IsExact<typeof varRefColor, string | undefined>>;
void tokens.varRef('space.8');
void tokens.varRef('colors.primary');
// @ts-expect-error
void tokens.varRef('colors.rde');
// @ts-expect-error
void tokens.varRef('sizes.8');
// @ts-expect-error
void tokens.varRef('breakpoints.sm');
declare const varRefPath: string;
declare const varRefTone: string;
const varRefRuntime = tokens.varRef(varRefPath);
const varRefTemplate = tokens.varRef(`colors.${varRefTone}`);
type _VarRefRuntime = Assert<IsExact<typeof varRefRuntime, string | undefined>>;
type _VarRefTemplate = Assert<
  IsExact<typeof varRefTemplate, string | undefined>
>;
const varRefNested = createTheme()
  .addColors({ gray: { _: '#888', 500: '#555' } })
  .build();
void varRefNested.varRef('colors.gray');
// @ts-expect-error
void varRefNested.varRef('colors.gray._');
void varRefNested.varRef('colors.gray.500');
const varRefRaw = createTheme()
  .addScale({ name: 'space', values: { inset: { _: '1px', lg: '2px' } } })
  .build();
// @ts-expect-error
void varRefRaw.varRef('space.inset._');
void varRefRaw.varRef('space.inset');
const varRefLibrary = createTheme()
  .addScale({ name: 'space', values: { 8: '0.5rem' } })
  .addColors({ red: '#f00' })
  .build();
const varRefApp = createTheme().extend(varRefLibrary).build();
type VarRefLibraryTheme = typeof varRefLibrary;
type VarRefAppTheme = typeof varRefApp;
interface VarRefBoth extends VarRefLibraryTheme, VarRefAppTheme {}
declare const varRefBoth: VarRefBoth;
void varRefBoth.varRef('space.8');
void varRefBoth.varRef('colors.red');
// @ts-expect-error
void varRefBoth.varRef('colors.rde');
const varRefMerged = createTheme()
  .extend(createTheme().addColors({ red: '#f00' }).build())
  .extend(createTheme().addColors({ blue: '#00f' }).build())
  .build();
void varRefMerged.varRef('colors.red');
void varRefMerged.varRef('colors.blue');
interface VarRefSpace {
  sm: string;
  lg: number;
}
declare const varRefSpace: VarRefSpace;
void createTheme().extend({ space: varRefSpace }).build().varRef('space.sm');
void createTheme()
  .addScale({ name: 'space', values: varRefSpace })
  .build()
  .varRef('space.sm');
