import { defineConfig, type UserConfig } from 'tsdown';

export const createConfig = (overrides?: Partial<UserConfig>) =>
  defineConfig({
    entry: ['./src/index.ts'],
    format: ['esm'],
    dts: false,
    clean: true,
    outDir: 'dist',
    target: 'es2022',
    platform: 'neutral',
    sourcemap: process.env.ANIMUS_BUILD_SOURCEMAP === '1',
    ...overrides,
  });

export const createConfigWithDeclarations = (
  overrides?: Partial<UserConfig>
) => [
  createConfig(overrides),
  createConfig({
    ...overrides,
    clean: false,
    dts: { emitDtsOnly: true, tsconfig: 'tsconfig.build.json' },
  }),
];
