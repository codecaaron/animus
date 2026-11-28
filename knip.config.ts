import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  ignore: ['legacy/**'],
  ignoreFiles: [
    'packages/_integration/fixtures/**',
    'packages/extract/tests/fixtures/**',
    'packages/_parity/corpus/**',
    'e2e/rollup-app/fixtures/**',
    'e2e/rollup-app/src/**',
    'packages/core/types/published/**',
    'packages/react/types/published/**',
    'packages/effect-ui/types/published/**',
    'packages/test-ds/types/published/**',
    'e2e/packed-app/src/published-types.ts',
    'packages/test-ds/src/dev-types.ts',
  ],
  ignoreExportsUsedInFile: true,
  workspaces: {
    '.': {
      entry: [
        'scripts/assert-showcase-build.ts',
        'scripts/verify/attw-def5.ts',
        'scripts/verify/clear-consumer-output.ts',
        'scripts/verify/napi-target.ts',
        'scripts/verify/packed-graph.ts',
        'scripts/verify/read-worker-name.ts',
        'scripts/verify/rust-policy.ts',
        'scripts/verify/v8-to-lcov.mjs',
        'scripts/verify/workspace-graph.ts',
      ],
    },
    'packages/_parity': {
      entry: ['src/engine-run.ts', 'tools/seam-battery.ts'],
    },
    'packages/showcase': {
      entry: ['src/ds.ts'],
    },
    'e2e/effect-ui-app': {
      entry: ['src/ssr.ts', 'scripts/assert-build.ts'],
    },
    'e2e/next-app': {
      entry: ['src/ds.ts', 'scripts/assert-build.ts'],
    },
    'e2e/next16-app': {
      entry: ['scripts/assert-build.ts'],
    },
    'e2e/react-router-app': {
      entry: ['scripts/assert-build.ts'],
    },
    'e2e/rollup-app': {
      entry: ['src/ds.ts'],
    },
    'e2e/svelte-app': {
      entry: ['src/ssr.ts', 'scripts/assert-build.ts'],
    },
    'e2e/vinext-app': {
      entry: ['scripts/assert-build.ts'],
      next: true,
    },
    'e2e/vite-app': {
      entry: ['src/ds.ts', 'scripts/assert-build.ts'],
    },
    'e2e/packed-app': {
      entry: ['src/main.tsx', 'scripts/assert-build.ts'],
      ignoreDependencies: [/.*/],
      ignoreBinaries: [/.*/],
      vite: false,
    },
  },
};

export default config;
