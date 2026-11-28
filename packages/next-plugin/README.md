# @animus-ui/next-plugin

The Next.js integration that extracts Animus builder chains to static CSS, under webpack and under Turbopack. It supports Next 15 and 16.

## Install

```bash
npm install @animus-ui/next-plugin
```

## Usage

```js
// next.config.mjs
import { withAnimus } from '@animus-ui/next-plugin';

const nextConfig = {};

export default withAnimus({ system: './src/ds.ts' })(nextConfig);
```

`system` is the module that exports the theme and the sealed system. The other options are documented on `AnimusNextOptions` in the package's type declarations.

## MDX

Animus reads `.mdx` files for the components they render. A reference to the Animus builder in an `.mdx` file is reported as `SOURCE_MDX_STYLE_DECLARATION`: declare components in `.ts` or `.tsx` files and import them.

Source: https://github.com/codecaaron/animus

## License

MIT
