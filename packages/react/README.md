# @animus-ui/react

The React binding for Animus: builder chains that end in React components, with their styles extracted to static CSS at build time.

## Install

```bash
npm install @animus-ui/react @animus-ui/core
npm install --save-dev @animus-ui/vite-plugin
```

`@animus-ui/next-plugin`, `@animus-ui/unplugin` and `@animus-ui/cli` are the other extraction drivers.

## Usage

The system module exports the theme and the sealed system:

```ts
// src/ds.ts
import { space } from '@animus-ui/core/groups';
import { createSystem, createTheme } from '@animus-ui/react';

export const theme = createTheme()
  .addScale({ name: 'space', values: { sm: '0.5rem', md: '1rem' } })
  .build();

export const ds = createSystem().addGroup('space', space).build().seal();
```

Components are built from it:

```tsx
// src/Button.tsx
import { ds } from './ds';

export const Button = ds
  .styles({ display: 'inline-flex', alignItems: 'center' })
  .variant({
    prop: 'size',
    variants: {
      sm: { fontSize: '12px' },
      lg: { fontSize: '16px' },
    },
  })
  .states({ disabled: { opacity: 0.5 } })
  .system({ space: true })
  .asElement('button');

<Button size="sm" disabled p="sm">
  Save
</Button>;
```

```ts
// vite.config.ts
import { animusExtract } from '@animus-ui/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), animusExtract({ system: './src/ds.ts' })],
});
```

Source: https://github.com/codecaaron/animus

## License

MIT
