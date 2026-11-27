# Animus

Type-driven CSS-in-JS with static extraction. Zero runtime.

## What It Is

A design system builder where the TypeScript types ARE the product. Define components with a builder chain that enforces cascade ordering — the types guarantee that every legal component produces valid, extractable CSS at build time.

No Emotion. No styled-components. No runtime style injection. The builder chain compiles to static CSS via `@layer`, extracted by a Rust pipeline.

```tsx
import { ds } from './ds';

const Card = ds
  .styles({
    p: 'md',
    borderRadius: '8px',
    bg: 'bg',
  })
  .variant({
    prop: 'elevation',
    variants: {
      flat: { boxShadow: 'none' },
      raised: { boxShadow: '{shadows.sm}' },
      floating: { boxShadow: '{shadows.lg}' },
    },
  })
  .states({
    disabled: { opacity: 0.5, pointerEvents: 'none' },
  })
  .system({ surface: true, space: true })
  .asElement('div');

// Fully typed — elevation, disabled, plus every surface and space prop
<Card elevation="raised" p="lg" bg="primary" disabled />;
```

## Install

```bash
# The design system builder, for React
npm install @animus-ui/react @animus-ui/core

# Pick your bundler plugin
npm install @animus-ui/vite-plugin   # Vite
npm install @animus-ui/next-plugin   # Next.js
npm install @animus-ui/unplugin      # rollup, esbuild, rspack, webpack

# No plugin for your build system, or a CI gate? The standalone CLI:
npm install @animus-ui/cli           # animus build / animus watch
```

Not on Vite or Next? The transform host (`@animus-ui/unplugin`) and the
`animus` CLI are documented in the
[standalone extraction contract](docs/standalone-extraction.md) — module
resolution, the artifact set, exit codes, and a copy-pasteable rollup
quickstart.

## Setup

Two files define your design system.

**`theme.ts`** — define your theme:

```tsx
import { createTheme } from '@animus-ui/react';

export const theme = createTheme()
  .addBreakpoints({ sm: 480, md: 768, lg: 1024 })
  .addColors({
    gray: { 50: '#fafafa', 500: '#555', 900: '#080808' },
    blue: { 400: '#3d94ff', 700: '#003d99' },
  })
  .addColorModes('dark', {
    dark: { primary: 'blue.400', bg: 'gray.900', text: 'gray.50' },
    light: { primary: 'blue.700', bg: 'gray.50', text: 'gray.900' },
  })
  .addScale({
    name: 'space',
    values: { sm: '0.5rem', md: '1rem', lg: '1.5rem' },
  })
  .addScale({
    name: 'shadows',
    values: {
      sm: '0 1px 2px rgba(0, 0, 0, 0.2)',
      lg: '0 8px 24px rgba(0, 0, 0, 0.3)',
    },
  })
  .build();

// Type augmentation — token names autocomplete everywhere
type AppTheme = typeof theme;

declare module '@animus-ui/react' {
  interface Theme extends AppTheme {}
}
```

**`ds.ts`** — configure your system:

```tsx
import {
  background,
  border,
  color,
  flex,
  layout,
  shadows,
  space,
  typography,
} from '@animus-ui/core/groups';
import { createSystem } from '@animus-ui/react';

// Pre-built groups compose into your own semantic groups
const bundle = createSystem()
  .addGroup('surface', { ...color, ...border, ...shadows, ...background })
  .addGroup('space', space)
  .addGroup('text', typography)
  .addGroup('arrange', { ...flex, ...layout })
  .build();

export const { createGlobalStyles, createKeyframes } = bundle;

// Keyframes and global-style blocks are registered under their export
// names before the system is sealed; the extractor resolves references
// by those names.
export const motion = createKeyframes({
  pulse: { '0%, 100%': { opacity: 1 }, '50%': { opacity: 0.6 } },
});

export const ds = bundle.registerKeyframes({ motion }).seal();
```

Consuming a published design-system kit? `.extend()` (available on both
builders, first in the chain) merges the kit's registries and tokens into
yours — its props type-check, extract, and resolve through your single merged
config, and your local definitions win on conflict:

```tsx
import { system as kitSystem, theme as kitTheme } from '@acme/kit';

export const theme = createTheme().extend(kitTheme).build();
const bundle = createSystem().extend(kitSystem).build();
```

**`vite.config.ts`**:

```tsx
import { animusExtract } from '@animus-ui/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), animusExtract({ system: './src/ds.ts' })],
});
```

Using Svelte 5? Components expose `.attrs()` for element spreads; see
[e2e/svelte-app](e2e/svelte-app/src/App.svelte) for the working consumer.

## The Builder Chain

Each method maps to a CSS `@layer`. The type system enforces the ordering.

```
ds.styles()    → @layer anm-base       always-on styles
  .variant()   → @layer anm-variants   prop-driven variations
  .compound()  → @layer anm-compounds  variant combinations
  .states()    → @layer anm-states     boolean interaction states
  .system()    → @layer anm-system     opt into prop groups (space, color, etc.)
  .props()     → @layer anm-custom     component-scoped dynamic props
  .asElement() →                       seal as typed React component
```

## Working examples

Every system in this repo is compiled, extracted, and asserted on each
verify run: `packages/test-ds/src/system.ts` (a kit), the `e2e/*/src/ds.ts`
apps, and `packages/showcase/src/ds.ts` with its live Examples pages.

## Packages

| Package                                          | Purpose                                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| [`@animus-ui/react`](packages/react)             | React binding: components, slot composition, the component runtime                                   |
| [`@animus-ui/core`](packages/core)               | Framework-neutral builder chain, theme, prop groups, class resolver                                  |
| [`@animus-ui/effect-ui`](packages/effect-ui)     | Effect UI binding                                                                                    |
| [`@animus-ui/vite-plugin`](packages/vite-plugin) | Static CSS extraction for Vite                                                                       |
| [`@animus-ui/next-plugin`](packages/next-plugin) | Static CSS extraction for Next.js                                                                    |
| [`@animus-ui/unplugin`](packages/unplugin)       | Transform host for rollup, esbuild, rspack, webpack                                                  |
| [`@animus-ui/cli`](packages/cli)                 | `animus` — standalone extraction CLI (CI gates, non-JS orchestrators)                                |
| [`@animus-ui/extract`](packages/extract)         | Rust/NAPI extraction engine + the shared extraction session every driver (plugins, host, CLI) drives |
| [`@animus-ui/properties`](packages/properties)   | CSS property data (transitive dep of core)                                                           |

## Key Ideas

- **Compiler completeness**: If the types accept it, the pipeline extracts it. No silent failures for well-typed code.
- **Token refs**: `'{colors.primary}'` resolves to `var(--color-primary)` at build time. Color modes shift the value automatically.
- **Pre-built groups**: Import `space`, `color`, `typography`, etc. from `@animus-ui/core/groups` and compose them into your own semantic groups.
- **Slot composition**: `compose()` wires components into families with shared variant propagation via React context.
- **Terminals**: `.asElement('div')` for HTML elements, `.asComponent(Existing)` for wrapping React components, `.asClass()` for a headless class resolver with no React component. All three produce typed, extractable output.
- **Forwarding to an `asComponent` target**: variants and states become classes, so a target never receives them unless the terminal forwards them: `.asComponent(Input, { forward: ['size', 'error'] })`, or `{ forward: true }` for all of them. A forwarded variant arrives as its resolved value (the written one, else its `defaultVariant`), a state as written, and the classes are unchanged. Each forwarded name must be a prop the target accepts with that value, or `forward` is a type error naming it. It is the static, extractable counterpart of Emotion's `shouldForwardProp`: in place of a predicate the runtime asks for every prop, a list the extractor reads at build time.

## Earlier package names

`@animus-ui/system` was split into `@animus-ui/core` and `@animus-ui/react` in 0.2.0: React imports move from `@animus-ui/system` to `@animus-ui/react`, and `@animus-ui/system/groups` becomes `@animus-ui/core/groups`. Versions of `@animus-ui/core` below 0.2.0 and all of `@animus-ui/theming` are the original Emotion-based packages, which are no longer developed.

## License

MIT
