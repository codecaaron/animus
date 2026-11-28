# @animus-ui/layergate

A Vite and webpack plugin that loads third-party stylesheets into a cascade layer, one file at a time, with their `@import`s inlined and their relative `url()`s rewritten to keep resolving. It has no Animus dependency; `@animus-ui/vite-plugin` and `@animus-ui/next-plugin` use it for their `quarantine` option.

## Install

```bash
npm install --save-dev @animus-ui/layergate
```

## Usage

```ts
// vite.config.ts
import { layergate } from '@animus-ui/layergate/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    layergate({
      layer: 'vendor',
      order: ['vendor', 'app'],
      sheets: ['react-grid-layout/css/styles.css'],
    }),
  ],
});
```

```ts
// the entry module, before other CSS
import 'virtual:layergate';
```

The webpack plugin is `LayergatePlugin` from `@animus-ui/layergate/webpack`. The options are documented on `LayergateOptions` in the package's type declarations.

Source: https://github.com/codecaaron/animus

## License

MIT
