/**
 * What a binding package builds its definition chain and system builder on,
 * beyond the authoring API of the root entry: the chain's runtime class, the
 * helpers it merges and checks configs with, and the types its own stages and
 * instances are written in. Application code imports none of this.
 */
export { AnimusChain } from './AnimusCore.js';
export type { CONDS_BRAND, SELS_BRAND } from './conditions.js';
export { uncompiledDefinition } from './runtime/uncompiled.js';
export type {
  CreateSystemConfig,
  LiteralKeyMap,
  RootFactory,
  STAGE_BRAND,
  VOCABULARY_BRAND,
} from './SystemBuilder.js';
export type {
  ActiveGroupPropNames,
  CustomPropValues,
  ResolvedGroupProps,
  StateProps,
  StripIndex,
  VariantProps,
} from './types/class-props.js';
export type {
  AdmittedNames,
  StylingNames,
  SystemPicks,
  UnadmittedName,
  UnadmittedStates,
} from './types/styling-names.js';
export { admittedPropNames } from './utils/admittedPropNames.js';
export { deepMerge, withDefaultKey } from './utils/deepMerge.js';
export { assertDisjointStylingNames } from './utils/stylingNameCollisions.js';
