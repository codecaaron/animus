import animusExtract, {
  animusExtract as named,
  discoverFiles,
} from '@animus-ui/vite-plugin';

import type {
  Assert,
  Equal,
  IsAny,
  RequiredKeys,
} from '../../../react/types/published/guards';
import type {
  AnimusExtractOptions,
  AnimusQuarantineOptions,
  FontPreload,
  StylesheetDelivery,
} from '@animus-ui/vite-plugin';

const plugin = animusExtract({ system: './src/ds.ts' });

export type _Options = [
  Assert<Equal<IsAny<AnimusExtractOptions>, false>>,
  Assert<Equal<RequiredKeys<AnimusExtractOptions>, 'system'>>,
  Assert<
    Equal<
      keyof AnimusExtractOptions,
      | 'system'
      | 'systemExport'
      | 'runtimeImport'
      | 'closedDynamicImports'
      | 'fontPreloads'
      | 'stylesheets'
      | 'removeUnbundledComponents'
      | 'exclude'
      | 'extensions'
      | 'strict'
      | 'diagnostics'
      | 'verify'
      | 'verbose'
      | 'targets'
      | 'keepDirSelector'
      | 'shortClassNames'
      | 'propOrderFile'
      | 'minify'
      | 'mode'
      | 'prefix'
      | 'prefixContextualVars'
      | 'staticCss'
      | 'layers'
      | 'appearanceBootstrap'
      | 'quarantine'
    >
  >,
  Assert<Equal<AnimusExtractOptions['system'], string>>,
  Assert<
    Equal<NonNullable<AnimusExtractOptions['verbose']>, boolean | 'trace'>
  >,
  Assert<
    Equal<
      NonNullable<AnimusExtractOptions['mode']>,
      'development' | 'production'
    >
  >,
  Assert<
    Equal<NonNullable<AnimusExtractOptions['targets']>, string | string[]>
  >,
  Assert<
    Equal<NonNullable<AnimusExtractOptions['stylesheets']>, StylesheetDelivery>
  >,
  Assert<Equal<StylesheetDelivery, 'single' | 'split'>>,
  Assert<
    Equal<
      NonNullable<AnimusExtractOptions['shortClassNames']>,
      { prefix: string }
    >
  >,
  Assert<
    Equal<
      NonNullable<AnimusExtractOptions['appearanceBootstrap']>,
      { code: string; cspHash: string }
    >
  >,
  Assert<
    Equal<
      NonNullable<AnimusExtractOptions['diagnostics']>,
      Readonly<Record<string, 'off' | 'info' | 'warn' | 'error'>>
    >
  >,
  Assert<
    Equal<
      NonNullable<AnimusExtractOptions['quarantine']>,
      AnimusQuarantineOptions
    >
  >,
  Assert<
    Equal<keyof AnimusQuarantineOptions, 'sheets' | 'dependencies' | 'optOut'>
  >,
  Assert<
    Equal<
      NonNullable<AnimusQuarantineOptions['dependencies']>,
      boolean | string[]
    >
  >,
  Assert<
    Equal<Parameters<typeof animusExtract>, [options: AnimusExtractOptions]>
  >,
  Assert<Equal<typeof named, typeof animusExtract>>,
  Assert<Equal<IsAny<typeof plugin>, false>>,
  Assert<Equal<typeof plugin.name, string>>,
  Assert<Equal<ReturnType<typeof discoverFiles>, string[]>>,
  Assert<Equal<keyof FontPreload, 'href' | 'type' | 'faces' | 'fetchpriority'>>,
];

export const accepted: AnimusExtractOptions = {
  system: './src/ds.ts',
  systemExport: 'ds',
  stylesheets: 'split',
  verbose: 'trace',
  mode: 'production',
  targets: ['chrome 120'],
  diagnostics: { 'animus.vocabulary.collision': 'error' },
  shortClassNames: { prefix: 'a' },
  fontPreloads: ['Inter', { family: 'Inter', weight: 400 }],
  closedDynamicImports: [
    { importer: './a.ts', enclosingFunction: 'load', targets: 'build-chunks' },
  ],
  staticCss: {
    components: { Button: { variants: '*', states: ['busy'] } },
    systemProps: { p: [4, { _: 4, md: 8 }] },
  },
  quarantine: { sheets: ['./vendor.css'], dependencies: true },
};

// @ts-expect-error
export const missingSystem: AnimusExtractOptions = {};
// @ts-expect-error
export const noOptions = animusExtract();
// @ts-expect-error
export const unknownKey = animusExtract({ system: './ds.ts', sistem: './x' });
// @ts-expect-error
export const nextOnlyKey = animusExtract({ system: './ds.ts', root: '.' });
// @ts-expect-error
export const badMode = animusExtract({ system: './ds.ts', mode: 'test' });
export const badVerbose = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  verbose: 'debug',
});
export const badDelivery = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  stylesheets: 'many',
});
export const badLevel = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  diagnostics: { 'animus.vocabulary.collision': 'fatal' },
});
export const badShortClassNames = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  shortClassNames: true,
});
export const badQuarantineKey = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  quarantine: { sheet: ['./vendor.css'] },
});
export const badClosedImport = animusExtract({
  system: './ds.ts',
  closedDynamicImports: [
    // @ts-expect-error
    { importer: './a.ts', enclosingFunction: 'load', targets: 'all' },
  ],
});
export const badFontPreload = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  fontPreloads: [{ weight: 400 }],
});
export const badStaticCss = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  staticCss: { components: { Button: { variant: '*' } } },
});
export const badBootstrap = animusExtract({
  system: './ds.ts',
  // @ts-expect-error
  appearanceBootstrap: { code: '' },
});
