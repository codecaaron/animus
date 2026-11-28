# @animus-ui/unplugin

Animus extraction for rollup, esbuild, rspack and webpack. It transforms builder chains and emits the extracted stylesheet as an `animus.css` asset.

## Install

```bash
npm install --save-dev @animus-ui/unplugin
```

## Usage

```js
// rollup.config.mjs
import { animusRollup } from '@animus-ui/unplugin/rollup';
import esbuild from 'rollup-plugin-esbuild';

export default {
  input: 'src/main.tsx',
  plugins: [
    animusRollup({ system: './src/ds.ts' }),
    esbuild({ jsx: 'automatic' }),
  ],
  output: { dir: 'dist', format: 'esm' },
};
```

List the Animus plugin before any plugin that compiles TypeScript or JSX: it reads the source as written. Transformed modules import `.animus/styles.css`, which the plugin resolves.

The other bundlers use `animusEsbuild` from `@animus-ui/unplugin/esbuild`, `animusRspack` from `@animus-ui/unplugin/rspack` and `animusWebpack` from `@animus-ui/unplugin/webpack`. A CommonJS config reads the plugin from `.default`, as in `require('@animus-ui/unplugin/rollup').default`. Vite and Next.js projects use `@animus-ui/vite-plugin` and `@animus-ui/next-plugin`.

The options are documented on `AnimusUnpluginOptions` in the package's type declarations. [Standalone extraction](https://github.com/codecaaron/animus/blob/main/docs/standalone-extraction.md) describes what the plugin emits.

Source: https://github.com/codecaaron/animus

## License

MIT
