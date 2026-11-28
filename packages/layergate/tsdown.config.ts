import { createConfigWithDeclarations } from '../../tsdown.config.base.ts';

export default createConfigWithDeclarations({
  entry: [
    './src/index.ts',
    './src/vite.ts',
    './src/webpack.ts',
    './src/webpack-loader.ts',
  ],
  format: ['esm', 'cjs'],
  platform: 'node',
});
