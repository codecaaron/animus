/**
 * React binding of Animus. Core's root entry is re-exported, so a React
 * project imports its authoring API, and augments `Theme`, from here;
 * `createSystem` and `SystemBuilder` here are the React ones. Core's subpath
 * entries, such as `@animus-ui/core/groups`, are imported from core.
 */
export * from '@animus-ui/core';
export { Animus, AnimusWithAll } from './Animus';
export { AnimusExtended, AnimusExtendedWithAll } from './AnimusExtended';
// `composeWithContext` stays out of this barrel: it is client-only and ships
// from '@animus-ui/react/compose-with-context'.
export { compose } from './compose';
export { createComponent, renderAsChild } from './runtime';
export { createComposedFamily } from './runtime/createComposedFamily';
export type {
  SealedSystemInstance,
  SystemBuilderConstructor,
  SystemBundle,
  SystemInstance,
} from './SystemBuilder';
export { createSystem, SystemBuilder } from './SystemBuilder';
export type { GroupsOf, PropsOf, SealedBundle } from './kit-vocabulary';
// Re-exported so consumer declaration emit stays portable (TS2742).
export type {
  AnimusComponent,
  AnimusProps,
  AnimusWrappedComponent,
  AnyBrandedComponent,
  ComposedFamily,
  SharedConfig,
  VariantPropsOf,
} from './types/component';
