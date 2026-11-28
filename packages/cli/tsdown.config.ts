import { createConfig } from '../../tsdown.config.base.ts';

export default createConfig({
  entry: { index: './src/index.ts' },
  platform: 'node',
  format: ['esm', 'cjs'],
  deps: {
    neverBundle: ['@animus-ui/extract'],
  },
});
