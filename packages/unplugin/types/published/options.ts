import animusUnplugin, {
  animusUnplugin as named,
  FONT_PRELOADS_ASSET_NAME,
  renderFontPreloads,
  unpluginFactory,
} from '@animus-ui/unplugin';
import animusEsbuild from '@animus-ui/unplugin/esbuild';
import animusRollup from '@animus-ui/unplugin/rollup';
import animusRspack from '@animus-ui/unplugin/rspack';
import animusWebpack from '@animus-ui/unplugin/webpack';

import type {
  Assert,
  Equal,
  IsAny,
  RequiredKeys,
} from '../../../react/types/published/guards';
import type { AnimusUnpluginOptions, FontPreload } from '@animus-ui/unplugin';
import type { AnimusUnpluginOptions as RollupOptions } from '@animus-ui/unplugin/rollup';

export type _Options = [
  Assert<Equal<IsAny<AnimusUnpluginOptions>, false>>,
  Assert<Equal<RequiredKeys<AnimusUnpluginOptions>, 'system'>>,
  Assert<
    Equal<
      keyof AnimusUnpluginOptions,
      | 'system'
      | 'systemExport'
      | 'exclude'
      | 'analyzeIgnored'
      | 'extensions'
      | 'strict'
      | 'diagnostics'
      | 'verbose'
      | 'prefix'
      | 'prefixContextualVars'
      | 'targets'
      | 'keepDirSelector'
      | 'shortClassNames'
      | 'lintFiles'
      | 'minify'
      | 'staticCss'
      | 'layers'
      | 'runtimeImport'
      | 'closedDynamicImports'
      | 'mode'
      | 'fontPreloads'
      | 'stylesheets'
      | 'root'
      | 'watch'
      | 'sourcemap'
    >
  >,
  Assert<Equal<NonNullable<AnimusUnpluginOptions['watch']>, boolean>>,
  Assert<Equal<NonNullable<AnimusUnpluginOptions['sourcemap']>, boolean>>,
  Assert<
    Equal<
      NonNullable<AnimusUnpluginOptions['mode']>,
      'development' | 'production'
    >
  >,
  Assert<
    Equal<NonNullable<AnimusUnpluginOptions['stylesheets']>, 'single' | 'split'>
  >,
  Assert<Equal<RollupOptions, AnimusUnpluginOptions>>,
  Assert<Equal<typeof named, typeof animusUnplugin>>,
  Assert<Equal<IsAny<typeof animusUnplugin>, false>>,
  Assert<
    Equal<Parameters<typeof animusRollup>, [options: AnimusUnpluginOptions]>
  >,
  Assert<
    Equal<Parameters<typeof animusRollup>, Parameters<typeof animusWebpack>>
  >,
  Assert<
    Equal<Parameters<typeof animusRollup>, Parameters<typeof animusEsbuild>>
  >,
  Assert<
    Equal<Parameters<typeof animusRollup>, Parameters<typeof animusRspack>>
  >,
  Assert<
    Equal<
      Parameters<typeof animusUnplugin.vite>,
      Parameters<typeof animusRollup>
    >
  >,
  Assert<Equal<Parameters<typeof unpluginFactory>[0], AnimusUnpluginOptions>>,
  Assert<Equal<typeof FONT_PRELOADS_ASSET_NAME, 'animus-font-preloads.json'>>,
  Assert<Equal<ReturnType<typeof renderFontPreloads>, string>>,
  Assert<Equal<keyof FontPreload, 'href' | 'type' | 'faces' | 'fetchpriority'>>,
];

export const accepted = [
  animusRollup({ system: './src/ds.ts', root: '.', watch: false }),
  animusWebpack({ system: './src/ds.ts', stylesheets: 'split' }),
  animusEsbuild({ system: './src/ds.ts', analyzeIgnored: ['generated/**'] }),
  animusRspack({ system: './src/ds.ts', mode: 'production' }),
  animusUnplugin.vite({ system: './src/ds.ts', verbose: 'trace' }),
];

// @ts-expect-error
export const missingSystem: AnimusUnpluginOptions = { watch: true };
// @ts-expect-error
export const noOptions = animusRollup();
// @ts-expect-error
export const unknownKey = animusRollup({ system: './ds.ts', sistem: './x' });
// @ts-expect-error
export const viteOnlyKey = animusRollup({ system: './ds.ts', verify: true });
// @ts-expect-error
export const nextOnlyKey = animusWebpack({ system: './ds.ts', turbopack: {} });
// @ts-expect-error
export const badWatch = animusEsbuild({ system: './ds.ts', watch: 'always' });
// @ts-expect-error
export const badMode = animusRspack({ system: './ds.ts', mode: 'test' });
export const badDelivery = animusUnplugin.vite({
  system: './ds.ts',
  // @ts-expect-error
  stylesheets: 3,
});
