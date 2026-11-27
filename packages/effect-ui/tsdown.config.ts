import { createConfigWithDeclarations } from '../../tsdown.config.base.ts';

export default createConfigWithDeclarations({
  entry: [
    './src/index.ts',
    './src/runtime.ts',
    './src/appearance.ts',
    './src/kit.ts',
  ],
});
