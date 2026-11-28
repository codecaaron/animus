import { createConfigWithDeclarations } from '../../tsdown.config.base.ts';

export default createConfigWithDeclarations({
  outputOptions: {
    minifyInternalExports: false,
  },
  entry: [
    './src/index.ts',
    './src/groups/index.ts',
    './src/bootstrap/index.ts',
    './src/appearance/index.ts',
    './src/appearance/controller.ts',
    './src/appearance/svelte.ts',
    './src/class-resolver.ts',
    './src/runtime-entry.ts',
    './src/binding.ts',
    './src/dtcg/index.ts',
  ],
});
