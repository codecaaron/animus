# @animus-ui/core — Framework-Neutral Builder

The system builder, the theme builder, the cascade chain and class resolution. It imports no UI framework: `@animus-ui/react` and `@animus-ui/effect-ui` are bindings over it. Every builder chain is statically analyzable by the Rust crate.

## Dependencies

One internal dependency: `@animus-ui/properties` (static CSS property data). Nothing here may import `react` or a binding package; the package declares no such dependency, so an import of one fails to resolve.

## Builder Chain

```
ds.styles() → .variant() → .compound() → .states() → .system() → .props() → .asClass()
```

The steps emit into the cascade layers `anm-base`, `anm-variants`, `anm-compounds`, `anm-states`, `anm-system` and `anm-custom`, after `anm-global`; `ANIMUS_LAYERS` in `packages/extract/pipeline/assemble-stylesheet.ts` is the one definition of that order.

- **Runtime:** one class, `AnimusChain` in `src/AnimusCore.ts`. Every step returns a new instance of `this.constructor`, so a binding's subclass keeps its terminals through the chain. Order is enforced by the types only.
- **Types:** one ladder in `src/AnimusCore.ts` (`ChainRoot`, `ChainWithBase`, … `ChainWithAll`), generic over a binding key. Each stage is the binding's terminals intersected with the steps still allowed. A binding registers its terminal interface on `ChainTerminals` by module augmentation (`declare module '@animus-ui/core'`) and names its root `ChainRoot<'key', PR, GR>`. `core` itself registers `core`, whose only terminal is `.asClass()`.
- **System builder:** `CoreSystemBuilder` in `src/SystemBuilder.ts` mints chain roots through an overridable `defaultMintRoot`; a binding subclasses it to mint its own root.

## Dev flag

`src/runtime/is-dev.ts` is imported only by modules under `src/runtime`. A binding keeps its own copy in its own runtime chunk rather than importing it across packages.

## Declaration Props

A declaration scale (`addDeclarationScale` on the theme builder) maps finite keys to complete records of CSS declarations. A prop binds one with `{ kind: 'declarations', scale, members }` — through `addProps`/`addGroup` for a system prop, or `.props()` for a component prop. Extraction emits key-independent consuming rules (`var(--member, revert-layer)`) and variable-only binding classes; runtime-selected keys write the same member variables inline. Component member variables carry the declaring component's identity hash, inherited through `.extend()` until redeclaration. Within a layer and condition, declaration rules precede atomic rules; the custom layer still outranks the system layer.

## Extraction Inputs

The extractor consumes two serialized forms: a built system's `toConfig()` returns `SerializedConfig` (`src/SystemBuilder.ts`), and a built theme's `serialize()` returns `SerializedTheme` (`src/types/theme.ts`). Declaration records travel only in `SerializedTheme.declarationScalesJson`, which is absent when the theme has no declaration scales; they never enter `scalesJson`.

## Type Tests

Type tests live in `types/`: `types/source/` checks the source through `tsconfig.test-d.json`, and `types/published/` compiles consumer fixtures against the built declarations. `vp run verify:types` runs both. An unused `@ts-expect-error` is itself an error (TS2578), so a negative assertion that stops failing is reported.
