import type { ReactElement } from 'react';

import { withAnimus } from '@animus-ui/next-plugin';
import {
  AnimusFontPreloadLinks,
  AnimusFontPreloads,
} from '@animus-ui/next-plugin/font-preloads';

import type {
  Assert,
  Equal,
  IsAny,
  RequiredKeys,
} from '../../../react/types/published/guards';
import type {
  AnimusNextOptions,
  TurbopackNextConfig,
  WebpackNextConfig,
} from '@animus-ui/next-plugin';

interface AppConfig {
  reactStrictMode?: boolean;
}
declare const appConfig: AppConfig;

const wrap = withAnimus({ system: './src/ds.ts' });
const wrapped = wrap(appConfig);

export type _Options = [
  Assert<Equal<IsAny<AnimusNextOptions>, false>>,
  Assert<Equal<RequiredKeys<AnimusNextOptions>, 'system'>>,
  Assert<
    Equal<
      keyof AnimusNextOptions,
      | 'system'
      | 'systemExport'
      | 'root'
      | 'exclude'
      | 'extensions'
      | 'strict'
      | 'diagnostics'
      | 'cssImportTarget'
      | 'verbose'
      | 'prefix'
      | 'prefixContextualVars'
      | 'staticCss'
      | 'targets'
      | 'keepDirSelector'
      | 'shortClassNames'
      | 'propOrderFile'
      | 'minify'
      | 'mode'
      | 'turbopack'
      | 'phase'
      | 'unstable_turbopack'
      | 'layers'
      | 'runtimeImport'
      | 'closedDynamicImports'
      | 'fontPreloads'
      | 'quarantine'
    >
  >,
  Assert<
    Equal<
      NonNullable<AnimusNextOptions['turbopack']>,
      { mode?: 'auto' | 'on' | 'off' }
    >
  >,
  Assert<
    Equal<NonNullable<AnimusNextOptions['mode']>, 'development' | 'production'>
  >,
  Assert<Equal<NonNullable<AnimusNextOptions['verbose']>, boolean | 'trace'>>,
  Assert<Equal<Parameters<typeof withAnimus>, [options: AnimusNextOptions]>>,
  Assert<Equal<IsAny<typeof wrapped>, false>>,
  Assert<
    Equal<
      typeof wrapped,
      WebpackNextConfig<AppConfig> | TurbopackNextConfig<AppConfig>
    >
  >,
  Assert<Equal<ReturnType<typeof AnimusFontPreloads>, null>>,
  Assert<Equal<ReturnType<typeof AnimusFontPreloadLinks>, ReactElement>>,
  Assert<Equal<Parameters<typeof AnimusFontPreloadLinks>, []>>,
];

export const accepted: AnimusNextOptions = {
  system: './src/ds.ts',
  root: '.',
  cssImportTarget: './src/app/layout.tsx',
  turbopack: { mode: 'auto' },
  verbose: 'trace',
  mode: 'development',
  diagnostics: { 'animus.vocabulary.collision': 'warn' },
  quarantine: { dependencies: ['normalize.css'] },
};

// @ts-expect-error
export const missingSystem: AnimusNextOptions = {};
// @ts-expect-error
export const noOptions = withAnimus();
// @ts-expect-error
export const unknownKey = withAnimus({ system: './ds.ts', sistem: './x' });
// @ts-expect-error
export const viteOnlyKey = withAnimus({ system: './ds.ts', verify: true });
// @ts-expect-error
export const badMode = withAnimus({ system: './ds.ts', mode: 'test' });
export const badTurbopackMode = withAnimus({
  system: './ds.ts',
  // @ts-expect-error
  turbopack: { mode: 'always' },
});
export const badTurbopackKey = withAnimus({
  system: './ds.ts',
  // @ts-expect-error
  turbopack: { enabled: true },
});
export const badLevel = withAnimus({
  system: './ds.ts',
  // @ts-expect-error
  diagnostics: { 'animus.vocabulary.collision': 'fatal' },
});
// @ts-expect-error
export const configFunction = wrap(() => appConfig);
// @ts-expect-error
export const linksProps = AnimusFontPreloadLinks({ nonce: 'x' });
