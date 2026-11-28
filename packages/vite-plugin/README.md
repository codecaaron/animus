# @animus-ui/vite-plugin

The Vite plugin that extracts Animus builder chains to static CSS, in development and in builds.

## Install

```bash
npm install --save-dev @animus-ui/vite-plugin
```

## Usage

```ts
// vite.config.ts
import { animusExtract } from '@animus-ui/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), animusExtract({ system: './src/ds.ts' })],
});
```

`system` is the module that exports the theme and the sealed system. The other options are documented on `AnimusExtractOptions` in the package's type declarations.

## MDX

Animus reads `.mdx` files for the components they render. A reference to the Animus builder in an `.mdx` file is reported as `SOURCE_MDX_STYLE_DECLARATION`: declare components in `.ts` or `.tsx` files and import them.

Source: https://github.com/codecaaron/animus

## License

MIT
