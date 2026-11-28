import type { ComponentProps } from 'react';

import { ds } from './kit';

import type { Assert, Equal, IsAny, IsNever, IsOpenString } from './guards';

const Box = ds
  .styles({})
  .system({ space: true, colors: true, gutter: true, inset: true })
  .asElement('div');

type Props = ComponentProps<typeof Box>;
type Single<T> = Exclude<T, object | undefined>;

type CssWide =
  | '-moz-initial'
  | 'inherit'
  | 'initial'
  | 'revert'
  | 'revert-layer'
  | 'unset';
type ContainerUnit =
  | `${number}cqw`
  | `${number}cqi`
  | `${number}cqh`
  | `${number}cqb`
  | `${number}cqmin`
  | `${number}cqmax`;

export type _NeitherAnyNorNever = [
  Assert<Equal<IsAny<Props['p']>, false>>,
  Assert<Equal<IsNever<Single<Props['p']>>, false>>,
  Assert<Equal<IsAny<Props['bg']>, false>>,
  Assert<Equal<IsAny<Props['gutter']>, false>>,
  Assert<Equal<IsAny<Props['inset']>, false>>,
];

type PropValue<V> =
  | V
  | {
      _?: V | undefined;
      xs?: V | undefined;
      sm?: V | undefined;
      md?: V | undefined;
      lg?: V | undefined;
      xl?: V | undefined;
    };

export type _StrictMapScale = Assert<
  Equal<
    Props['gutter'],
    | PropValue<
        | 'tight'
        | 'roomy'
        | 'normal'
        | 'hairline'
        | 'medium'
        | 'thick'
        | 'thin'
        | '0'
        | 0
        | CssWide
        | ContainerUnit
      >
    | undefined
  >
>;

const _styled = ds.styles({ p: 0 });
type StoredP = Single<(typeof _styled)['baseStyles']['p']>;
export type _StoredStyle = [
  Assert<Equal<IsNever<StoredP>, false>>,
  Assert<Equal<Extract<StoredP, 0 | '0'>, 0 | '0'>>,
];

export type _Openness = [
  Assert<Equal<IsOpenString<Single<Props['p']>>, false>>,
  Assert<Equal<IsOpenString<Single<Props['bg']>>, false>>,
  Assert<Equal<IsOpenString<Single<Props['gutter']>>, false>>,
  Assert<Equal<IsOpenString<Single<Props['inset']>>, true>>,
];

export type _Tokens = [
  Assert<Equal<Extract<Single<Props['bg']>, 'ink' | 'paper'>, 'ink' | 'paper'>>,
  Assert<
    Equal<
      Extract<Single<Props['bg']>, '{colors.ink}' | '{colors.paper}'>,
      '{colors.ink}' | '{colors.paper}'
    >
  >,
  Assert<
    Equal<
      Extract<Single<Props['p']>, '{space.4}' | '{space.8}'>,
      '{space.4}' | '{space.8}'
    >
  >,
];

export type _Groups = [
  Assert<
    Equal<'p' | 'mx' | 'bg' | 'color' extends keyof Props ? true : false, true>
  >,
  Assert<Equal<'fontSize' extends keyof Props ? true : false, false>>,
  Assert<Equal<'gridArea' extends keyof Props ? true : false, false>>,
];

export const accepted = (
  <>
    <Box p={4} m={-8} bg="ink" color="{colors.paper}" />
    <Box p={{ _: 4, sm: 8, xl: 16 }} gutter={{ _: 'tight', md: 'roomy' }} />
    <Box inset="3px" />
  </>
);

const Card = ds
  .styles({})
  .props({
    pad: { property: 'padding', scale: 'space', strict: false },
    bare: { property: 'padding' },
    tight: { property: 'padding', scale: { page: '24px' }, strict: true },
  })
  .asElement('div');

export const numericLengths = (
  <>
    <Card pad={13} bare={13} tight="page" />
    <Card pad={{ _: 13, md: 2.5 }} bare={{ _: 2.5 }} />
    {/* @ts-expect-error */}
    <Card tight={13} />
  </>
);

const Zeroes = ds
  .styles({})
  .props({
    m: { property: 'margin', scale: { page: '24px' } },
    p: { property: 'padding', scale: { page: '24px' } },
    gap: { property: 'gap', scale: { page: '24px' } },
    rows: { property: 'gridTemplateRows', scale: { 1: '1fr', 2: '1fr 1fr' } },
    cols: {
      property: 'gridTemplateColumns',
      scale: { 1: '1fr', 2: '1fr 1fr' },
    },
    opacity: { property: 'opacity', scale: { faint: '0.4' } },
    leading: { property: 'lineHeight', scale: { tight: '1.1' } },
    textDecoration: {
      property: 'textDecoration',
      scale: { none: 'none', underline: 'underline' },
    },
  })
  .asElement('div');

export const zeroLengths = (
  <>
    <Zeroes m={0} p={0} gap={0} rows={1} cols={2} opacity="faint" />
    <Zeroes m="0" p="0" gap={{ _: '0', md: 0 }} textDecoration="none" />
    {/* @ts-expect-error */}
    <Zeroes rows={0} />
    {/* @ts-expect-error */}
    <Zeroes rows="0" />
    {/* @ts-expect-error */}
    <Zeroes cols={{ _: 1, md: 0 }} />
    {/* @ts-expect-error */}
    <Zeroes cols="0" />
    {/* @ts-expect-error */}
    <Zeroes opacity={0} />
    {/* @ts-expect-error */}
    <Zeroes opacity="0" />
    {/* @ts-expect-error */}
    <Zeroes leading={0} />
    {/* @ts-expect-error */}
    <Zeroes textDecoration={0} />
    {/* @ts-expect-error */}
    <Zeroes textDecoration="0" />
  </>
);

export const rejected = (
  <>
    {/* @ts-expect-error */}
    <Box p="7px" />
    {/* @ts-expect-error */}
    <Box p={7} />
    {/* @ts-expect-error */}
    <Box p={-4} />
    {/* @ts-expect-error */}
    <Box gutter="huge" />
    {/* @ts-expect-error */}
    <Box bg="nope" />
    {/* @ts-expect-error */}
    <Box bg="{colors.nope}" />
    {/* @ts-expect-error */}
    <Box p={{ xxl: 4 }} />
    {/* @ts-expect-error */}
    <Box p={{ sm: 7 }} />
    {/* @ts-expect-error */}
    <Box fontSize={14} />
  </>
);
