import { createConfigWithDeclarations } from '../../tsdown.config.base.ts';

export default createConfigWithDeclarations({
  entry: [
    './src/index.ts',
    './src/runtime-entry.ts',
    './src/compose.ts',
    './src/composeWithContext.ts',
    './src/appearance.ts',
    './src/viewTransition.ts',
  ],
});
