# @animus-ui/core — Framework-Neutral Builder

The system builder, the theme builder, the cascade chain and class resolution. It imports no UI framework: `@animus-ui/react` and `@animus-ui/effect-ui` are bindings over it. Every builder chain is statically analyzable by the Rust crate.

## Dependencies

One internal dependency: `@animus-ui/properties` (static CSS property data). Nothing here may import `react` or a binding package; the package declares no such dependency, so an import of one fails to resolve.

## Builder Chain

```
ds.styles() → .variant() → .compound() → .states() → .system() → .props() → .asClass()
```

This maps to `@layer base, variants, compounds, states, system, custom`.

- **Runtime:** one class, `AnimusChain` in `src/AnimusCore.ts`. Every step returns a new instance of `this.constructor`, so a binding's subclass keeps its terminals through the chain. Order is enforced by the types only.
- **Types:** one ladder in `src/AnimusCore.ts` (`ChainRoot`, `ChainWithBase`, … `ChainWithAll`), generic over a binding key. Each stage is the binding's terminals intersected with the steps still allowed. A binding registers its terminal interface on `ChainTerminals` by module augmentation (`declare module '@animus-ui/core'`) and names its root `ChainRoot<'key', PR, GR>`. `core` itself registers `core`, whose only terminal is `.asClass()`.
- **System builder:** `CoreSystemBuilder` in `src/SystemBuilder.ts` mints chain roots through an overridable `defaultMintRoot`; a binding subclasses it to mint its own root.

## Dev flag

`src/runtime/is-dev.ts` is imported only by modules under `src/runtime` (a test pins this). A binding keeps its own copy in its own runtime chunk rather than importing it across packages.

## Declaration Props

A declaration scale (`ThemeBuilder.addDeclarationScale`) maps finite keys to complete records of CSS declarations. A prop binds one with `{ kind: 'declarations', scale, members }` — through `addProps`/`addGroup` for a system prop, or `.props()` for a component prop. Extraction emits key-independent consuming rules (`var(--member, revert-layer)`) and variable-only binding classes; runtime-selected keys write the same member variables inline. Component member variables carry the declaring component's identity hash, inherited through `.extend()` until redeclaration. Within a layer and condition, declaration rules precede atomic rules; the custom layer still outranks the system layer.

## Serialization Contract

Two serialize methods produce the inputs the extraction pipeline needs:

**`ds.serialize()`** returns `SerializedConfig`:

- `propConfig` — JSON map of prop name → `{ property, scale, transform, strict }`, or `{ kind: 'declarations', scale, members }` for a declaration prop
- `groupRegistry` — JSON map of group name → prop name array
- `transforms` — live JS transform functions (not serializable, used by subprocess)

**`tokens.serialize()`** returns `SerializedTheme`:

- `scalesJson` — flattened theme: `"scale.key" → "value"`
- `variableMapJson` — token path → CSS variable name: `"colors.primary" → "--color-primary"`
- `variableCss` — `:root { --color-primary: ... }` declarations
- `contextualVarsJson` — per-scale contextual variable names
- `declarationScalesJson` — present only when the theme has declaration scales (`addDeclarationScale`): `{ scale: { kind: 'declarations', members, values: { key: record } } }` with token references resolved. Declaration records never enter `scalesJson`.

## Type System

Key type utilities:

- `ThemedCSSProps` — CSS properties narrowed by theme scales (nested selectors carry full constraints)
- `EmittedScales<T>` / `EmittedTokenPaths<T>` — derive valid `{scale.key}` token ref paths from theme

Type tests run via `verify:types` (tsc --noEmit against `tsconfig.test-d.json`). Self-guarding pattern: unused `@ts-expect-error` triggers TS2578, making regressions self-detecting. For verification commands see root `CLAUDE.md` § Verification Tiers.

## Relationship to Other Packages

| Package          | Relationship                                                            |
| ---------------- | ----------------------------------------------------------------------- |
| properties       | Static CSS property data. The only runtime `@animus-ui/*` dependency.   |
| react, effect-ui | Bindings: each adds terminals to the chain. core imports neither.       |
| extract          | Processes the output of serialize(). core describes, extract processes. |
| vite-plugin      | Hosts extraction. Loads the system via NAPI, calls serialize().         |
| next-plugin      | Next.js equivalent of vite-plugin.                                      |

## Exports

- `@animus-ui/core` — the authoring API: builder, theme, class resolver, types. A binding re-exports it, so keep binding plumbing out of it.
- `@animus-ui/core/runtime` — what a binding's component runtime imports: class resolution and its dev reports, with none of the builder. A runtime module that imports the root instead puts the builder in every server bundle that renders.
- `@animus-ui/core/binding` — what a binding's chain and system builder are built on: `AnimusChain`, config helpers, brand and helper types
- `@animus-ui/core/groups` — pre-built prop groups
- `@animus-ui/core/class-resolver` — `createClassResolver` alone
- `@animus-ui/core/appearance`, `/appearance/controller`, `/appearance/svelte` — color-mode record, controller, Svelte store
- `@animus-ui/core/bootstrap` — build-time appearance bootstrap
