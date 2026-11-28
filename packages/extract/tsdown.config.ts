import { createConfig } from '../../tsdown.config.base.ts';

export default createConfig({
  entry: {
    index: './pipeline/index.ts',
    session: './session/index.ts',
    oxlint: './oxlint/index.ts',
  },
  platform: 'node',
  format: ['esm', 'cjs'],
  deps: {
    neverBundle: ['@animus-ui/extract'],
  },
});
