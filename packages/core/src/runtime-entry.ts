/**
 * What a binding's component runtime imports: class resolution and its dev
 * reports, and nothing of the builder. An extracted component reaches this
 * entry through its binding's runtime, so the system and theme builders stay
 * out of any module graph that only renders.
 */
export { assertRootSlot } from './runtime/assert-root-slot.js';
export {
  type ClassResolver,
  type ClassResolverAttributes,
  type ClassResolverProps,
  createClassResolver,
} from './runtime/createClassResolver.js';
export {
  type ClassResolution,
  type ClassResolverConfig,
  type DynamicPropConfig,
  type ResolvedConfig,
  resolveClasses,
  resolveConfig,
  type SystemPropMap,
} from './runtime/resolveClasses.js';
export {
  reportUncompiledRender,
  type UncompiledDefinition,
} from './runtime/uncompiled.js';
