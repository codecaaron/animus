/**
 * Framework-neutral Animus, as an author writes it: themes, the system
 * builder, the cascade chain ending in `.asClass()`, scales, transforms,
 * conditions, selectors and the appearance controller. A binding package
 * (`@animus-ui/react`, `@animus-ui/effect-ui`) adds its terminals on top and
 * re-exports this entry; what a binding builds on beyond it ships from
 * `./binding` and `./runtime`. This package imports no framework.
 */
// The chain stages are exported by name so a declaration file a consumer
// emits for a builder held mid-chain can name its type.
export {
  AnimusCore,
  type AnimusCoreWithAll,
  type ChainBinding,
  type ChainRoot,
  type ChainTerminals,
  type ChainWithAll,
  type ChainWithBase,
  type ChainWithCompounds,
  type ChainWithStates,
  type ChainWithSystem,
  type ChainWithVariants,
} from './AnimusCore.js';
export type { SelectorsOf } from './conditions.js';
export type { PropertyTypes } from './types/properties.js';
export {
  type ColorModeController,
  type ColorModeControllerOptions,
  createColorModeController,
} from './appearance/controller.js';
export {
  type AppearanceStorageOptions,
  persistColorMode,
  SYSTEM_MODE,
} from './appearance/index.js';
export { asset, ASSET_PLACEHOLDER_PREFIX, type AssetRef } from './asset.js';
export {
  type AtRuleValue,
  BUILT_IN_CONDITIONS,
  type ConditionAlias,
  type ConditionAliasMap,
  type ConditionKind,
  type Conditions,
  type ConditionsOf,
  type NarrowedAliases,
  type RawAtRuleKey,
  type RegistryBrand,
  type ReservedByConditionRegistry,
  type ReservedBySelectorRegistry,
  type UnknownAtRule,
  type UnknownConditionAlias,
} from './conditions.js';
export { firstThatWorks } from './firstThatWorks.js';
export type { KeyframeFrameMap, KeyframeRef, Keyframes } from './keyframes.js';
export { marker, type Marker } from './marker.js';
export type {
  PositionTries,
  PositionTryDescriptor,
  PositionTryDescriptors,
  PositionTryRef,
} from './positionTry.js';
export {
  type ClassResolver,
  type ClassResolverAttributes,
  type ClassResolverProps,
  createClassResolver,
} from './runtime/createClassResolver.js';
export {
  createScale,
  numericOrStringScale,
  numericScale,
  stringScale,
} from './scales/createScale.js';
export {
  BUILT_IN_SELECTORS,
  type SelectorAlias,
  type SelectorAliasMap,
  type Selectors,
} from './selectors.js';
export {
  CoreSystemBuilder,
  type CoreSystemBundle,
  type CoreSystemInstance,
  createCoreSystem,
  createCoreSystem as createSystem,
  type CreateKeyframesFactory,
  type CreatePositionTryFactory,
  type CreateViewTransitionsFactory,
  type ExtendSource,
  type FontFace,
  type FontFaceLocalSrc,
  type FontFaceSrc,
  type FontFaceUrlSrc,
  type GlobalStyleBlock,
  type GlobalStyleMap,
  type GlobalStylesFactory,
  type KeyframesFrameData,
  type LibraryBundle,
  type LibraryBundleFor,
  type PositionTryData,
  type PropGroup,
  type RegisterableGlobalStyles,
  type RegisterableKeyframes,
  type RegisterablePositionTries,
  type RegisterableViewTransitions,
  type RegistrySnapshot,
  type SealedCoreSystemInstance,
  type SerializedConfig,
  type SystemBuilderStage,
  type ViewTransitionData,
  type VocabularyCollisionEntry,
  type VocabularyGlobalStyleEntry,
  type VocabularyKeyframesEntry,
  type VocabularyLegacyVerbEntry,
  type VocabularyNameCollision,
  type VocabularyOf,
  type VocabularyPositionTryEntry,
  type VocabularyRecord,
  type VocabularyViewTransitionEntry,
} from './SystemBuilder.js';
export type {
  AnimusClassProps,
  BuilderClassProps,
} from './types/class-props.js';
export {
  type Assign,
  type AssignValueIfUnmergable,
  type ColorModeConfig,
  createTheme,
  type FindPath,
  type Flatten,
  type KeyAsVariable,
  type LiteralPaths,
  type Mergable,
  type Merge,
  type MergeTheme,
  type Path,
  type PathToLiteral,
  type PathValue,
  type PrivateThemeKeys,
  type SanitizeKey,
  ThemeBuilder,
  type ThemeBuilderStage,
} from './theme/index.js';
export { borderShorthand } from './transforms/border.js';
export {
  areTransformsEqual,
  createTransform,
  type NamedTransform,
  type TransformFn,
} from './transforms/createTransform.js';
export { gridItem, gridItemRatio } from './transforms/grid.js';
export { percentageOrAbsolute, size } from './transforms/size.js';
export type {
  AbstractParser,
  BuiltInConditionAlias,
  BuiltInSelectorAlias,
  CompoundEntry,
  CSSPropMap,
  CSSProps,
  CustomPropConfig,
  DeclarationKey,
  DeclarationProp,
  Parser,
  ParserProps,
  Prop,
  PropertyValues,
  Scale,
  ScaleValue,
  SelectorAliasProps,
  SystemProp,
  SystemProps,
  ThemedCSSInputPropMap,
  ThemedCSSInputProps,
  ThemedCSSPropMap,
  ThemedCSSProps,
  ThemedPropValue,
  ThemedScale,
  ThemedScaleValue,
  ThemedVariantModel,
  ThemedVariantOptions,
  VariantConfig,
  VariantKeyOf,
} from './types/config.js';
export type {
  AbstractProps,
  MediaQueryMap,
  ResponsiveProp,
  ThemeProps,
} from './types/props.js';
export type { ArrayScale, MapScale } from './types/scales.js';
export type { CSSObject } from './types/shared.js';
export type {
  AbstractTheme,
  BaseTheme,
  BrowserColorSchemeConfig,
  ColorModeOptions,
  ColorTokenRef,
  ContextualVarRegistration,
  CSSColorValue,
  EmittedScales,
  EmittedTokenPaths,
  ScaleTokenRef,
  SerializedTheme,
  SystemPreferenceConfig,
  Theme,
  ThemeManifest,
  ThemeStructuralKey,
  TokenScales,
} from './types/theme.js';
export type {
  ViewTransitionRef,
  ViewTransitions,
  ViewTransitionSlot,
  ViewTransitionSlots,
} from './viewTransition.js';
