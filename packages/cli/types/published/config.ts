import { defineConfig } from '@animus-ui/cli';

import type {
  Assert,
  Equal,
  IsAny,
} from '../../../react/types/published/guards';
import type { AnimusCliConfig } from '@animus-ui/cli';

export const accepted = defineConfig({
  system: './src/ds.ts',
  systemExport: 'ds',
  root: '.',
  mode: 'production',
  exclude: ['fixtures/**'],
  targets: ['chrome 120'],
  stylesheets: 'split',
  cli: { outDir: '.animus', conditions: ['development'] },
});

const frozenExclude = ['fixtures/**'] as const;

export const readonlyArrays = defineConfig({
  system: './src/ds.ts',
  exclude: frozenExclude,
  targets: ['chrome 120'] as const,
  layers: ['reset', 'base'] as const,
  cli: { conditions: ['development'] as const },
});

export const driverNamespaces = defineConfig({
  system: './src/ds.ts',
  vite: { verify: true },
  next: { quarantine: false },
});

export const misspelled = defineConfig({
  system: './src/ds.ts',
  // @ts-expect-error
  sytemExport: 'ds',
});

export const invalidMode = defineConfig({
  system: './src/ds.ts',
  // @ts-expect-error
  mode: 'staging',
});

export const misspelledCliKey = defineConfig({
  // @ts-expect-error
  cli: { outdir: '.animus' },
});

export type _Config = [
  Assert<Equal<IsAny<AnimusCliConfig>, false>>,
  Assert<Equal<ReturnType<typeof defineConfig>, AnimusCliConfig>>,
  Assert<Equal<AnimusCliConfig['system'], string | undefined>>,
  Assert<
    Equal<
      NonNullable<AnimusCliConfig['cli']>,
      { readonly outDir?: string; readonly conditions?: readonly string[] }
    >
  >,
];
