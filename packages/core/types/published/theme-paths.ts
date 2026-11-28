import { createTheme } from '@animus-ui/core';

import { ds } from './kit';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type { EmittedTokenPaths } from '@animus-ui/core';

const numeric = createTheme()
  .addColors({ brand: { _: '#00f', 500: '#00a', light: '#aaf' } })
  .addScale({ name: 'sizes', values: { card: { 100: '1rem', sm: '2rem' } } })
  .build();

export type _NumericNestedKeys = [
  Assert<
    Equal<keyof typeof numeric.colors, 'brand' | 'brand.500' | 'brand.light'>
  >,
  Assert<Equal<(typeof numeric.colors)['brand'], '#00f'>>,
  Assert<Equal<(typeof numeric.colors)['brand.500'], '#00a'>>,
  Assert<Equal<keyof typeof numeric.sizes, 'card.100' | 'card.sm'>>,
  Assert<Equal<(typeof numeric.sizes)['card.100'], string>>,
];

export const foldedRef = numeric.varRef('colors.brand');
export const foldedScaleRef = numeric.varRef('sizes.card.100');
// @ts-expect-error
export const unfoldedRef = numeric.varRef('colors.brand._');

export const foldedStyle = ds.styles({ color: 'brand', bg: 'brand.500' });
// @ts-expect-error
export const unfoldedStyle = ds.styles({ color: 'brand._' });

const rootDefault = createTheme()
  .addColors({ _: '#000', ink: '#111', gray: { _: '#888', 100: '#eee' } })
  .addScale({ name: 'sizes', emit: true, values: { _: '1rem', sm: '2rem' } })
  .build();

export type _RootDefaultPaths = Assert<
  Equal<
    EmittedTokenPaths<typeof rootDefault>,
    | 'colors._'
    | 'colors.ink'
    | 'colors.gray'
    | 'colors.gray.100'
    | 'sizes._'
    | 'sizes.sm'
  >
>;
