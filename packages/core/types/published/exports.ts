import {
  areTransformsEqual,
  asset,
  ASSET_PLACEHOLDER_PREFIX,
  borderShorthand,
  BUILT_IN_CONDITIONS,
  BUILT_IN_SELECTORS,
  createColorModeController,
  createScale,
  createTransform,
  firstThatWorks,
  gridItem,
  gridItemRatio,
  marker,
  numericOrStringScale,
  numericScale,
  percentageOrAbsolute,
  persistColorMode,
  size,
  stringScale,
  SYSTEM_MODE,
} from '@animus-ui/core';
import {
  migrateLegacyModeKey,
  persistColorMode as subpathPersist,
  SYSTEM_MODE as subpathSystemMode,
} from '@animus-ui/core/appearance';
import { createColorModeController as subpathController } from '@animus-ui/core/appearance/controller';
import { colorModeStore } from '@animus-ui/core/appearance/svelte';
import { admittedPropNames, deepMerge } from '@animus-ui/core/binding';
import { createAppearanceBootstrap } from '@animus-ui/core/bootstrap';
import {
  createClassResolver,
  resolveClasses,
  resolveConfig,
} from '@animus-ui/core/runtime';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type {
  AssetRef,
  ColorModeController,
  ConditionAliasMap,
  ConditionKind,
  Marker,
  NamedTransform,
  SelectorAliasMap,
  TransformFn,
} from '@animus-ui/core';
import type { ColorModeStore } from '@animus-ui/core/appearance/svelte';
import type {
  ClassResolution,
  ClassResolver,
  ResolvedConfig,
} from '@animus-ui/core/runtime';

const sizes = createScale<'sm' | 'lg'>();
const upper = createTransform('upper', (value) => `${value}`.toUpperCase());
const font = asset('./font.woff2');
const fallback = firstThatWorks('100dvh', '100vh');
const peer = marker('peer');
const controller = createColorModeController({ modes: ['light', 'dark'] });
const store = colorModeStore(controller);
const merged = deepMerge({ a: 1 }, { b: 'two' });
const bootstrap = createAppearanceBootstrap({ manifest: {} });
const resolvedConfig = resolveConfig('anm-x', {});
const resolution = resolveClasses('anm-x', {}, resolvedConfig);

export type _Scales = [
  Assert<Equal<typeof sizes, readonly ('sm' | 'lg')[] & { length: 0 }>>,
  Assert<Equal<typeof numericScale, (number & {})[]>>,
  Assert<Equal<typeof stringScale, (string & {})[]>>,
  Assert<Equal<typeof numericOrStringScale, ((string & {}) | (number & {}))[]>>,
];

export type _Transforms = [
  Assert<Equal<typeof upper, NamedTransform>>,
  Assert<Equal<typeof size, NamedTransform>>,
  Assert<Equal<typeof borderShorthand, NamedTransform>>,
  Assert<Equal<typeof gridItem, NamedTransform>>,
  Assert<Equal<typeof gridItemRatio, NamedTransform>>,
  Assert<
    Equal<
      NamedTransform,
      TransformFn & { transformName: string; transformSource?: string }
    >
  >,
  Assert<Equal<ReturnType<TransformFn>, string | number>>,
  Assert<Equal<Parameters<TransformFn>[0], string | number>>,
  Assert<Equal<ReturnType<typeof percentageOrAbsolute>, string | 0>>,
  Assert<Equal<Parameters<typeof percentageOrAbsolute>, [coordinate: number]>>,
  Assert<Equal<ReturnType<typeof areTransformsEqual>, boolean>>,
];

export type _Values = [
  Assert<Equal<typeof font, AssetRef>>,
  Assert<Equal<AssetRef extends string ? true : false, true>>,
  Assert<Equal<string extends AssetRef ? true : false, false>>,
  Assert<Equal<typeof ASSET_PLACEHOLDER_PREFIX, 'animus-asset:'>>,
  Assert<Equal<typeof fallback, '100dvh' | '100vh'>>,
  Assert<Equal<typeof peer, Marker>>,
  Assert<Equal<ReturnType<Marker['ancestor']>, string>>,
  Assert<Equal<typeof BUILT_IN_SELECTORS, SelectorAliasMap>>,
  Assert<Equal<typeof BUILT_IN_CONDITIONS, ConditionAliasMap>>,
  Assert<
    Equal<
      ConditionKind,
      'media' | 'container' | 'supports' | 'scope' | 'starting-style'
    >
  >,
];

export type _Appearance = [
  Assert<Equal<typeof SYSTEM_MODE, 'system'>>,
  Assert<Equal<typeof subpathSystemMode, 'system'>>,
  Assert<Equal<typeof subpathPersist, typeof persistColorMode>>,
  Assert<Equal<typeof subpathController, typeof createColorModeController>>,
  Assert<Equal<typeof controller, ColorModeController>>,
  Assert<
    Equal<keyof ColorModeController, 'get' | 'getDefault' | 'set' | 'subscribe'>
  >,
  Assert<Equal<ReturnType<ColorModeController['get']>, string>>,
  Assert<Equal<ReturnType<ColorModeController['subscribe']>, () => void>>,
  Assert<Equal<typeof store, ColorModeStore>>,
  Assert<Equal<keyof ColorModeStore, 'subscribe' | 'set'>>,
  Assert<Equal<ReturnType<typeof migrateLegacyModeKey>, string | null>>,
  Assert<Equal<typeof bootstrap, { code: string; cspHash: string }>>,
];

export type _Runtime = [
  Assert<Equal<ReturnType<typeof createClassResolver>, ClassResolver>>,
  Assert<Equal<typeof resolvedConfig, ResolvedConfig>>,
  Assert<Equal<typeof resolution, ClassResolution>>,
  Assert<Equal<ClassResolution['classes'], string[]>>,
  Assert<Equal<ClassResolution['activeStates'], string[]>>,
  Assert<Equal<typeof merged, { a: number } & { b: string }>>,
  Assert<Equal<ReturnType<typeof admittedPropNames>, string[]>>,
];

export const accepted = [
  persistColorMode('dark', { storageKey: 'mode' }),
  createColorModeController({
    modes: ['light', 'dark'],
    initial: 'light',
    storage: { storageKey: 'mode' },
  }),
  peer.ancestor(':hover'),
  peer.descendant('[data-open]'),
  firstThatWorks('1cqi', '1vw', 16),
  createAppearanceBootstrap(
    { manifest: { modes: { light: {} } } },
    { storageKey: 'mode', legacyKeys: ['theme'] }
  ),
];

// @ts-expect-error
export const assetFromString: AssetRef = './font.woff2';
// @ts-expect-error
export const assetSpecifier = asset(42);
// @ts-expect-error
export const singleFallback = firstThatWorks('100vh');
// @ts-expect-error
export const fallbackMember = firstThatWorks('100vh', true);
// @ts-expect-error
export const markerState = peer.ancestor('hover');
// @ts-expect-error
export const markerMethod = peer.parent(':hover');
// @ts-expect-error
export const transformResult = createTransform('bad', () => true);
// @ts-expect-error
export const transformName = createTransform((value) => value);
// @ts-expect-error
export const coordinate = percentageOrAbsolute('50%');
// @ts-expect-error
export const scaleMember: (typeof sizes)[number] = 'md';
// @ts-expect-error
export const persistOption = persistColorMode('dark', { key: 'mode' });
// @ts-expect-error
export const controllerModes = createColorModeController({});
export const controllerOption = createColorModeController({
  modes: ['light'],
  // @ts-expect-error
  default: 'light',
});
// @ts-expect-error
export const controllerSet = controller.set(1);
// @ts-expect-error
export const storeController = colorModeStore({ get: () => 'light' });
// @ts-expect-error
export const bootstrapTheme = createAppearanceBootstrap({});
