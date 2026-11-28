# @animus-ui/react — React Binding

React terminals, slot composition and the component runtime over `@animus-ui/core`. The root entry re-exports core's root entry, so a React project imports the authoring API, and augments `Theme`, from here; `createSystem` and `SystemBuilder` here are the React ones. Core's subpaths, such as `@animus-ui/core/groups`, are imported from core.

## What lives here

- `src/Animus.ts` — `ReactAnimusRuntime extends AnimusChain` adds `contract`, `asElement`, `asComponent` and bound `extend`; the file registers `react` on core's `ChainTerminals` and exports `Animus = ChainRoot<'react', …>`.
- `src/AnimusExtended.ts` — the `.extend()` chain of a built component.
- `src/SystemBuilder.ts` — subclass of core's `CoreSystemBuilder` that mints React roots.
- `src/runtime/` — `createComponent`, `createComposedFamily`, and this package's own `is-dev.ts` (kept in the runtime chunk; never imported from core). Runtime modules import core only through `@animus-ui/core/runtime`.
- `src/runtime-entry.ts` — `@animus-ui/react/runtime`: every factory the extractor emits a call to, `createClassResolver` included.
- `src/compose.ts`, `src/composeWithContext.ts` — slot families.

## Terminals

- `.asElement(tag)` — HTML element component, ref type narrows to tag
- `.asComponent(Component)` — wraps an existing React component
- `.asClass()` — inherited from core
- `.extend()` — on asElement/asComponent output; composed output is sealed

## compose()

```typescript
compose({ Root, Child }, { shared: { size: true } });
```

`shared` is validated against Root's variant keys at the type level. Root distributes shared props; children can override them.

## Exports

- `@animus-ui/react` — the React API and core's root entry
- `@animus-ui/react/runtime` — what extracted code imports
- `@animus-ui/react/compose`, `/compose-with-context` — slot families
- `@animus-ui/react/appearance` — `useColorMode`
- `@animus-ui/react/view-transition` — `ViewTransition`, React 19.3's `<ViewTransition>` taking view-transition refs in its class props

## Tests

Unit tests in `__tests__/` resolve `@animus-ui/core` through its built `dist`: rebuild core (`vp run build:ts`) after editing it. Type tests live in `types/`: `types/source/` checks the source, and `types/published/**` are consumer fixtures checked against the built declarations. `vp run verify:types` runs both.
