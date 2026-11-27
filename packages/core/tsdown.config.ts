import { createConfigWithDeclarations } from '../../tsdown.config.base.ts';

export default createConfigWithDeclarations({
  outputOptions: {
    // Keeps the builder export names (`createSystem`, `CoreSystemBuilder`,
    // `createTheme`, `ThemeBuilder`) in shared chunks, where the plugins'
    // builder-in-bundle diagnostic reads them from `renderedExports`.
    minifyInternalExports: false,
  },
  entry: [
    './src/index.ts',
    './src/groups/index.ts',
    // A separate entry: its storage-access code must not reach app bundles.
    './src/bootstrap/index.ts',
    // Ships in application bundles, so it must import nothing from
    // ./bootstrap, which reaches node:crypto.
    './src/appearance/index.ts',
    // The light/dark kit: opt-in subpaths over the appearance core.
    './src/appearance/controller.ts',
    './src/appearance/svelte.ts',
    './src/class-resolver.ts',
    // What binding packages import: their runtimes, then their builders.
    './src/runtime-entry.ts',
    './src/binding.ts',
  ],
});
