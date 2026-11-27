/**
 * Hook-free entry: extracted components import it from server components.
 * It supplies every factory the extractor emits a call to, the class
 * resolver's among them.
 */
export {
  type ClassResolver,
  type ClassResolverAttributes,
  type ClassResolverProps,
  createClassResolver,
} from '@animus-ui/core/runtime';

export { createComponent, renderAsChild } from './runtime';
export { createComposedFamily } from './runtime/createComposedFamily';
