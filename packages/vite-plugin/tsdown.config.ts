import { createConfig } from '../../tsdown.config.base.ts';

export default createConfig({
  platform: 'node',
  format: ['cjs'],
  entry: ['./src/index.ts'],
});
