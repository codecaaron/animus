# @animus-ui/core

The framework-neutral part of Animus: themes, systems, the style chain and class resolution, with no UI framework dependency. React projects use [`@animus-ui/react`](https://github.com/codecaaron/animus/tree/main/packages/react), which builds on this package.

## Install

```bash
npm install @animus-ui/core
npm install --save-dev @animus-ui/vite-plugin
```

## Usage

The system module exports the theme and the sealed system:

```ts
// src/ds.ts
import { createSystem, createTheme } from '@animus-ui/core';

export const theme = createTheme().build();

export const ds = createSystem().build().seal();
```

`.asClass()` ends a chain in a class resolver, which returns the class names for a set of props:

```ts
// src/notice.ts
import { ds } from './ds';

export const notice = ds
  .styles({ display: 'block' })
  .variant({
    prop: 'tone',
    defaultVariant: 'quiet',
    variants: {
      quiet: { borderStyle: 'solid' },
      loud: { borderStyle: 'double' },
    },
  })
  .asClass();

const className = notice({ tone: 'loud' });
```

Without `@animus-ui/react` installed, point the extracted code at this package's resolver:

```ts
// vite.config.ts
import { animusExtract } from '@animus-ui/vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    animusExtract({
      system: './src/ds.ts',
      runtimeImport: '@animus-ui/core/class-resolver',
    }),
  ],
});
```

Source: https://github.com/codecaaron/animus

## License

MIT
