import { animusRollup as animus } from '@animus-ui/unplugin/rollup';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'rollup-plugin-esbuild';

const lane = dirname(fileURLToPath(import.meta.url));

export default {
  input: resolve(lane, 'src/entry.tsx'),
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  plugins: [
    animus({
      root: lane,
      system: './src/ds.ts',
      strict: true,
      mode: 'production',
      exclude: ['fixtures/**'],
    }),
    esbuild({ jsx: 'automatic', target: 'es2022' }),
    nodeResolve({ extensions: ['.mjs', '.js', '.ts', '.tsx'] }),
    commonjs(),
  ],
  output: {
    dir: resolve(lane, 'dist'),
    entryFileNames: 'bundle.mjs',
    format: 'esm',
  },
  onwarn(warning, warn) {
    if (warning.code === 'CIRCULAR_DEPENDENCY') return;
    warn(warning);
  },
};
