import type {
  AbstractParser,
  AbstractProps,
  AtRuleValue,
  ChainRoot,
  CreateKeyframesFactory,
  CreatePositionTryFactory,
  CreateViewTransitionsFactory,
  ClassResolver,
  CompoundEntry,
  CSSPropMap,
  CSSProps,
  CustomPropConfig,
  DeclarationProp,
  GlobalStylesFactory,
  RegisterableGlobalStyles,
  RegisterableKeyframes,
  RegisterablePositionTries,
  RegisterableViewTransitions,
  RegistryBrand,
  ResponsiveProp,
  SystemProp,
  SystemProps,
  ThemedCSSInputPropMap,
  ThemedCSSInputProps,
  ThemedCSSPropMap,
  ThemedPropValue,
  ThemedVariantOptions,
  VariantConfig,
  VariantKeyOf,
} from '@animus-ui/core';
import type {
  StylingNames,
  SystemPicks,
  UnadmittedName,
  UnadmittedStates,
} from '@animus-ui/core/binding';
import type { ClassResolverConfig } from '@animus-ui/core/runtime';

/**
 * Structural contract matching Effect UI's `View.ElementBuilder`,
 * `Html.VoidElement`, and `Html.Element` without importing `@effect/ui`.
 *
 * Uses Effect UI's own `ReturnType<B['attr']>` and `"~Tag"` conventions so
 * callable root builders (`View.Shorthand<Html.Element<...>>`) unwrap to the
 * exact nominal chain class without losing `Msg`, `R`, `Events`, `Node`, or `Tag`.
 */
export interface EffectUiBuilderLike {
  readonly tag: string;
  readonly elementAttrs: Readonly<Record<string, string>>;
  readonly '~Tag'?: string | undefined;
  attr(name: string, value: string | undefined): EffectUiBuilderLike;
  forward(place: (node: EffectUiBuilderLike) => never): EffectUiBuilderLike;
}

/**
 * Structural constraint for `.asPart(tags?)`: accepts any builder when
 * `AllowedTag` is `string`, or only builders whose `"~Tag"` matches
 * `AllowedTag` (e.g. `'button' | 'a'` or `'h1' | 'h2' | 'h3'`).
 */
export type EffectUiPartTarget<AllowedTag extends string = string> =
  string extends AllowedTag
    ? EffectUiBuilderLike
    : EffectUiBuilderLike & { readonly '~Tag'?: AllowedTag | undefined };

/**
 * Unwraps Effect UI's `View.Shorthand<B>` (callable root tag on `h`, e.g.
 * `h.h2`) back to the underlying `Html.Element` / `Html.VoidElement` builder
 * using Effect UI's own `ReturnType<B['attr']>` pattern without importing
 * `@effect/ui`.
 */
export type UnwrapEffectUiBuilder<B extends EffectUiBuilderLike> =
  ReturnType<B['attr']> extends EffectUiBuilderLike ? ReturnType<B['attr']> : B;

/** Extracts the literal HTML tag from an Effect UI builder's `"~Tag"` brand. */
export type TagOfBuilder<B extends EffectUiBuilderLike> = B extends {
  readonly '~Tag'?: infer Tag;
}
  ? [Extract<Tag, string>] extends [never]
    ? string
    : Extract<Tag, string>
  : string;

/**
 * An Effect UI view helper supplying a tag builder (such as `h` in
 * `Html.component`'s `view: (h, model) => ...`).
 */
export type EffectUiTagHost<
  Tag extends string,
  El extends EffectUiBuilderLike,
> = {
  readonly [K in Tag]: El;
};

/**
 * Valid runtime value for a single Animus styling prop passed through the
 * fluent cascade builder (variant option, state boolean, scalar/token value,
 * or responsive object).
 */
export type EffectUiStyleValue =
  | string
  | number
  | boolean
  | undefined
  | Readonly<Record<string, string | number | boolean | undefined>>;

type StripIndex<T> = {
  [
    K in keyof T as string extends K ? never : number extends K ? never : K
  ]: T[K];
};

type HasDefaultVariant<Entry> = Entry extends {
  defaultVariant?: infer Default;
}
  ? [Exclude<Default, undefined>] extends [never]
    ? false
    : true
  : false;

type DefaultVariantValue<Entry> = Entry extends {
  defaultVariant?: infer Default extends string;
}
  ? Exclude<Default, undefined>
  : never;

/** Variant axes declared without a `defaultVariant`: required before rendering. */
export type RequiredVariantKeys<V> = Extract<
  {
    [K in keyof StripIndex<V>]: HasDefaultVariant<StripIndex<V>[K]> extends true
      ? never
      : K;
  }[keyof StripIndex<V>],
  string
>;

export type VariantOptionMap<V> = {
  [K in keyof StripIndex<V>]: StripIndex<V>[K] extends {
    variants: infer Options;
  }
    ? VariantKeyOf<keyof Options>
    : never;
};

type InitialVariantState<V> = {
  [K in keyof StripIndex<V>]: DefaultVariantValue<StripIndex<V>[K]>;
};

type StateKeyOf<S> = Extract<keyof StripIndex<S>, string>;

type ActiveGroupPropNames<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  AG,
> =
  | GR[Extract<keyof StripIndex<AG>, keyof GR>][number]
  | Extract<keyof StripIndex<AG>, keyof PR>;

type SystemValueMap<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  AG,
> = {
  [
    K in ActiveGroupPropNames<PR, GR, AG> as K extends string ? K : never
  ]: ThemedPropValue<PR[K & keyof PR]>;
};

type CustomValueMap<CP extends Record<string, SystemProp>> = {
  [K in keyof StripIndex<CP> & string]: ThemedPropValue<
    StripIndex<CP>[K & keyof StripIndex<CP>]
  >;
};

// ── Variant-, intent-, and tag-bound contract rules ──────────────────

export interface ContractRequirement {
  /** Every listed attribute must be set via `.attr(name, value)` before unlocking `El`. */
  readonly attrs?: readonly string[];
  /** At least one of the listed attributes must be set (e.g. `['aria-label', 'aria-labelledby']`). */
  readonly anyAttr?: readonly string[];
}

/**
 * Runtime + compile-time semantic contract attached via `.contract(...)`.
 *
 * - `when` / `whenTag` scope the rule to specific variant values or bound HTML tags.
 * - `attrs` are deterministic default attributes applied automatically in `.forward(...)`
 *   (caller `.attr(...)` overrides them).
 * - `require` gates the builder typestate until the caller discharges each required
 *   attribute via `.attr(name, value)` or a state listed in `dischargedByState`.
 */
export interface ContractRule<
  VMap = Readonly<Record<string, string>>,
  StateKeys extends string = string,
> {
  readonly when?: {
    readonly [K in keyof VMap & string]?: VMap[K] | readonly VMap[K][];
  };
  readonly whenTag?: string | readonly string[];
  readonly attrs?: Readonly<Record<string, string>>;
  readonly require?: ContractRequirement;
  readonly dischargedByState?: readonly StateKeys[];
}

export interface ContractRuleEntry {
  readonly when?: Readonly<
    Record<string, string | readonly string[] | undefined>
  >;
  readonly whenTag?: string | readonly string[];
  readonly attrs?: Readonly<Record<string, string>>;
  readonly require?: ContractRequirement;
  readonly dischargedByState?: readonly string[];
}

interface ObligationUnit {
  readonly attrs: string;
  readonly states: string;
}

type ToUnion<T> = T extends readonly (infer Item extends string)[]
  ? Item
  : T extends string
    ? T
    : never;

type TagMatches<BoundTag extends string, WhenTag> = [WhenTag] extends [
  undefined,
]
  ? true
  : string extends BoundTag
    ? true
    : [Extract<BoundTag, ToUnion<WhenTag>>] extends [never]
      ? false
      : true;

type WhenEntriesMatch<CurrentV, When> = {
  [K in keyof When & string]: K extends keyof CurrentV
    ? [Extract<CurrentV[K], ToUnion<When[K]>>] extends [never]
      ? false
      : true
    : false;
}[keyof When & string];

type VariantMatches<CurrentV, When> = [When] extends [undefined]
  ? true
  : false extends WhenEntriesMatch<CurrentV, When>
    ? false
    : true;

type DischargingStatesOf<Rule extends ContractRuleEntry> = Rule extends {
  readonly dischargedByState: readonly (infer S extends string)[];
}
  ? S
  : never;

type RuleObligations<Rule extends ContractRuleEntry> = Rule extends {
  readonly require: infer Req extends ContractRequirement;
}
  ?
      | (Req extends { readonly attrs: readonly (infer A extends string)[] }
          ? A extends string
            ? { readonly attrs: A; readonly states: DischargingStatesOf<Rule> }
            : never
          : never)
      | (Req extends { readonly anyAttr: readonly (infer G extends string)[] }
          ? [G] extends [never]
            ? never
            : { readonly attrs: G; readonly states: DischargingStatesOf<Rule> }
          : never)
  : never;

type RuleWhenTag<Rule> = Rule extends { readonly whenTag: infer WT }
  ? WT
  : undefined;

type RuleWhen<Rule> = Rule extends { readonly when: infer W } ? W : undefined;

type ActiveObligations<
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
> = C extends readonly []
  ? never
  : C[number] extends infer Rule
    ? Rule extends ContractRuleEntry
      ? TagMatches<BoundTag, RuleWhenTag<Rule>> extends true
        ? VariantMatches<CurrentV, RuleWhen<Rule>> extends true
          ? RuleObligations<Rule>
          : never
        : never
      : never
    : never;

type FilterObligations<
  Obligations,
  DischargedA extends string,
  DischargedS extends string,
> = Obligations extends ObligationUnit
  ? [Extract<DischargedA, Obligations['attrs']>] extends [never]
    ? [Extract<DischargedS, Obligations['states']>] extends [never]
      ? Obligations
      : never
    : never
  : never;

export type RemainingObligations<
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = FilterObligations<
  ActiveObligations<C, BoundTag, CurrentV>,
  DischargedA,
  DischargedS
>;

type MissingAttrNames<Obligations> = Obligations extends ObligationUnit
  ? Obligations['attrs']
  : never;

type UpdateVariantState<CurrentV, K extends string, Val> = Omit<CurrentV, K> &
  Record<K, Val>;

// ── Cascade-ordered call-site stages ─────────────────────────────────

type OmitUsed<El extends EffectUiBuilderLike, Used extends string> = [
  Extract<keyof El, Used>,
] extends [never]
  ? El
  : Omit<El, Extract<keyof El, Used>>;

type CustomMethods<
  El extends EffectUiBuilderLike,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  readonly [K in keyof CustMap & string]: (
    value: CustMap[K] | undefined
  ) => CascadeCustomStage<
    El,
    CustMap,
    C,
    BoundTag,
    CurrentV,
    DischargedA,
    DischargedS
  >;
};

type ContractAttrUnlockCustom<
  El extends EffectUiBuilderLike,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  attr<const Name extends string>(
    name: Name,
    value: string
  ): CascadeCustomStage<
    El,
    CustMap,
    C,
    BoundTag,
    CurrentV,
    DischargedA | Name,
    DischargedS
  >;
  readonly '~MissingAttributes'?: MissingAttrNames<
    RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>
  >;
};

/**
 * Stage 4 (`@layer anm-custom`): custom props plus the underlying Effect UI
 * element builder (unlocked once all contract obligations are discharged).
 */
export type CascadeCustomStage<
  El extends EffectUiBuilderLike,
  CustMap,
  C extends readonly ContractRuleEntry[] = readonly [],
  BoundTag extends string = string,
  CurrentV = {},
  DischargedA extends string = never,
  DischargedS extends string = never,
> = [
  RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>,
] extends [never]
  ? CustomMethods<
      El,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      OmitUsed<El, keyof CustMap & string>
  : CustomMethods<
      El,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      ContractAttrUnlockCustom<
        El,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      >;

type SystemMethods<
  El extends EffectUiBuilderLike,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  readonly [K in keyof SysMap & string]: (
    value: SysMap[K] | undefined
  ) => CascadeSystemStage<
    El,
    SysMap,
    CustMap,
    C,
    BoundTag,
    CurrentV,
    DischargedA,
    DischargedS
  >;
};

type ContractAttrUnlockSystem<
  El extends EffectUiBuilderLike,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  attr<const Name extends string>(
    name: Name,
    value: string
  ): CascadeSystemStage<
    El,
    SysMap,
    CustMap,
    C,
    BoundTag,
    CurrentV,
    DischargedA | Name,
    DischargedS
  >;
  readonly '~MissingAttributes'?: MissingAttrNames<
    RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>
  >;
};

/**
 * Stage 3 (`@layer anm-system`): system props, plus transition into custom
 * props or the underlying Effect UI element builder.
 */
export type CascadeSystemStage<
  El extends EffectUiBuilderLike,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[] = readonly [],
  BoundTag extends string = string,
  CurrentV = {},
  DischargedA extends string = never,
  DischargedS extends string = never,
> = [
  RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>,
] extends [never]
  ? SystemMethods<
      El,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      CustomMethods<
        El,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      OmitUsed<El, (keyof SysMap | keyof CustMap) & string>
  : SystemMethods<
      El,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      CustomMethods<
        El,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      ContractAttrUnlockSystem<
        El,
        SysMap,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      >;

type StateMethods<
  El extends EffectUiBuilderLike,
  StateKeys extends string,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  readonly [K in StateKeys]: {
    (
      active?: true
    ): CascadeStatesStage<
      El,
      StateKeys,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS | K
    >;
    (
      active: boolean | undefined
    ): CascadeStatesStage<
      El,
      StateKeys,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    >;
  };
};

type ContractAttrUnlockStates<
  El extends EffectUiBuilderLike,
  StateKeys extends string,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  attr<const Name extends string>(
    name: Name,
    value: string
  ): CascadeStatesStage<
    El,
    StateKeys,
    SysMap,
    CustMap,
    C,
    BoundTag,
    CurrentV,
    DischargedA | Name,
    DischargedS
  >;
  readonly '~MissingAttributes'?: MissingAttrNames<
    RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>
  >;
};

/**
 * Stage 2 (`@layer anm-states`): boolean states, plus transition into system
 * props, custom props, or the underlying Effect UI element builder.
 */
export type CascadeStatesStage<
  El extends EffectUiBuilderLike,
  StateKeys extends string,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[] = readonly [],
  BoundTag extends string = string,
  CurrentV = {},
  DischargedA extends string = never,
  DischargedS extends string = never,
> = [
  RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>,
] extends [never]
  ? StateMethods<
      El,
      StateKeys,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      SystemMethods<
        El,
        SysMap,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      CustomMethods<
        El,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      OmitUsed<El, StateKeys | ((keyof SysMap | keyof CustMap) & string)>
  : StateMethods<
      El,
      StateKeys,
      SysMap,
      CustMap,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    > &
      SystemMethods<
        El,
        SysMap,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      CustomMethods<
        El,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
      ContractAttrUnlockStates<
        El,
        StateKeys,
        SysMap,
        CustMap,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      >;

type VariantMethods<
  El extends EffectUiBuilderLike,
  VMap,
  StateKeys extends string,
  SysMap,
  CustMap,
  Missing extends string,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  readonly [K in keyof VMap & string]: <const Val extends VMap[K]>(
    value: Val
  ) => CascadeVariantsStage<
    El,
    VMap,
    StateKeys,
    SysMap,
    CustMap,
    Exclude<Missing, K>,
    C,
    BoundTag,
    UpdateVariantState<CurrentV, K, Val>,
    DischargedA,
    DischargedS
  >;
};

type ContractAttrUnlockVariants<
  El extends EffectUiBuilderLike,
  VMap,
  StateKeys extends string,
  SysMap,
  CustMap,
  C extends readonly ContractRuleEntry[],
  BoundTag extends string,
  CurrentV,
  DischargedA extends string,
  DischargedS extends string,
> = {
  attr<const Name extends string>(
    name: Name,
    value: string
  ): CascadeVariantsStage<
    El,
    VMap,
    StateKeys,
    SysMap,
    CustMap,
    never,
    C,
    BoundTag,
    CurrentV,
    DischargedA | Name,
    DischargedS
  >;
  readonly '~MissingAttributes'?: MissingAttrNames<
    RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>
  >;
};

/**
 * Stage 1 (`@layer anm-variants` / `anm-compounds`): variant methods.
 *
 * - While `Missing` (unset required variants) is non-empty, ONLY variant
 *   methods are exposed.
 * - Once `Missing` is `never`, if contract obligations remain unmet, styling
 *   stages plus discharging `.attr(...)` are exposed, while `El` itself stays
 *   locked until every obligation is discharged.
 */
export type CascadeVariantsStage<
  El extends EffectUiBuilderLike,
  VMap,
  StateKeys extends string,
  SysMap,
  CustMap,
  Missing extends string = never,
  C extends readonly ContractRuleEntry[] = readonly [],
  BoundTag extends string = string,
  CurrentV = {},
  DischargedA extends string = never,
  DischargedS extends string = never,
> = [Missing] extends [never]
  ? [
      RemainingObligations<C, BoundTag, CurrentV, DischargedA, DischargedS>,
    ] extends [never]
    ? VariantMethods<
        El,
        VMap,
        StateKeys,
        SysMap,
        CustMap,
        never,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
        StateMethods<
          El,
          StateKeys,
          SysMap,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        SystemMethods<
          El,
          SysMap,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        CustomMethods<
          El,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        OmitUsed<
          El,
          StateKeys | ((keyof VMap | keyof SysMap | keyof CustMap) & string)
        >
    : VariantMethods<
        El,
        VMap,
        StateKeys,
        SysMap,
        CustMap,
        never,
        C,
        BoundTag,
        CurrentV,
        DischargedA,
        DischargedS
      > &
        StateMethods<
          El,
          StateKeys,
          SysMap,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        SystemMethods<
          El,
          SysMap,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        CustomMethods<
          El,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        > &
        ContractAttrUnlockVariants<
          El,
          VMap,
          StateKeys,
          SysMap,
          CustMap,
          C,
          BoundTag,
          CurrentV,
          DischargedA,
          DischargedS
        >
  : VariantMethods<
      El,
      VMap,
      StateKeys,
      SysMap,
      CustMap,
      Missing,
      C,
      BoundTag,
      CurrentV,
      DischargedA,
      DischargedS
    >;

/** Full cascade-ordered entry point for an Effect UI builder `El`. */
export type EffectUiCascadeStart<
  El extends EffectUiBuilderLike,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V extends Record<string, VariantConfig>,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
  DischargedVariants extends string = never,
  DischargedAttrs extends string = never,
  BoundTag extends string = TagOfBuilder<UnwrapEffectUiBuilder<El>>,
> = CascadeVariantsStage<
  UnwrapEffectUiBuilder<El>,
  VariantOptionMap<V>,
  StateKeyOf<S>,
  SystemValueMap<PR, GR, AG>,
  CustomValueMap<CP>,
  Exclude<RequiredVariantKeys<V>, DischargedVariants>,
  C,
  BoundTag,
  InitialVariantState<V>,
  DischargedAttrs,
  never
>;

declare const EffectUiSlotMetaBrand: unique symbol;

export interface EffectUiSlotMeta<
  Kind extends 'element' | 'part' | 'component',
  Tag extends string,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[],
  DV extends string = never,
  DA extends string = never,
  Target extends EffectUiViewFunction = EffectUiViewFunction,
> {
  readonly kind: Kind;
  readonly tag: Tag;
  readonly props: PR;
  readonly groups: GR;
  readonly base: BS;
  readonly variants: V;
  readonly states: S;
  readonly active: AG;
  readonly custom: CP;
  readonly contracts: C;
  readonly dischargedVariants: DV;
  readonly dischargedAttrs: DA;
  readonly target: Target;
}

/**
 * A styled Effect UI element factory returned by `.asElement(tag)`.
 *
 * Call with the view helper `h` (`Heading(h).size('lg').mb('md').children('Hi')`)
 * OR with an existing builder/part (`ActionBtn(disclosure.trigger(h.button)).tone('ghost')`).
 */
export interface EffectUiElement<
  Tag extends string,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
  DischargedVariants extends string = never,
  DischargedAttrs extends string = never,
> {
  <El extends EffectUiBuilderLike>(
    host: EffectUiTagHost<Tag, El>
  ): EffectUiCascadeStart<
    El,
    PR,
    GR,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs,
    Tag
  >;
  <El extends EffectUiBuilderLike>(
    element: El
  ): EffectUiCascadeStart<
    El,
    PR,
    GR,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs
  >;
  extend(): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP, C>;
  readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
    'element',
    Tag,
    PR,
    GR,
    BS,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs
  >;
}

/**
 * A polymorphic / tag-union Effect UI style decorator returned by `.asPart(tags?)`.
 *
 * Replaces React's `as` and `asChild` with Effect UI's native `View.Part<Tag>`
 * composition: takes a builder (`h.a`, `h.button`, `dialog.title(h.h2)`) whose
 * tag matches `AllowedTag` and returns that exact builder type with Animus's
 * cascade-ordered styling methods attached.
 */
export interface EffectUiPart<
  AllowedTag extends string,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
  DischargedVariants extends string = never,
  DischargedAttrs extends string = never,
> {
  <El extends EffectUiPartTarget<AllowedTag>>(
    element: El
  ): EffectUiCascadeStart<
    El,
    PR,
    GR,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs
  >;
  extend(): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP, C>;
  readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
    'part',
    AllowedTag,
    PR,
    GR,
    BS,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs
  >;
}

/** Structural signature of an Effect UI view function (e.g. `@effect/ui-kit`'s `Button`). */
export type EffectUiViewFunction = (...args: never[]) => EffectUiBuilderLike;

/**
 * Wraps an Effect UI view function (such as `@effect/ui-kit`'s `Button`) while
 * preserving its call parameters and attaching Animus's cascade-ordered builder
 * onto its returned element builder.
 */
export interface EffectUiWrappedComponent<
  Target extends EffectUiViewFunction,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
  DischargedVariants extends string = never,
  DischargedAttrs extends string = never,
> {
  (
    ...args: Parameters<Target>
  ): EffectUiCascadeStart<
    ReturnType<Target>,
    PR,
    GR,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs
  >;
  extend(): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP, C>;
  readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
    'component',
    string,
    PR,
    GR,
    BS,
    V,
    S,
    AG,
    CP,
    C,
    DischargedVariants,
    DischargedAttrs,
    Target
  >;
}

/** Any Animus Effect UI styled slot primitive (element, part, or wrapped view function). */
export type AnyEffectUiSlot = {
  (...args: never[]): object;
  readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
    'element' | 'part' | 'component',
    string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- covariant brand metadata
    any,
    any,
    any,
    any,
    any,
    any,
    any,
    any,
    any,
    any,
    any
  >;
};

export type SlotVariantsOf<Slot> = Slot extends {
  readonly [EffectUiSlotMetaBrand]?: { readonly variants: infer V };
}
  ? VariantOptionMap<V>
  : {};

export type SlotTagOf<Slot> = Slot extends {
  readonly [EffectUiSlotMetaBrand]?: { readonly tag: infer Tag extends string };
}
  ? Tag
  : string;

export type SlotKindOf<Slot> = Slot extends {
  readonly [EffectUiSlotMetaBrand]?: {
    readonly kind: infer Kind extends 'element' | 'part' | 'component';
  };
}
  ? Kind
  : 'part';

/**
 * Produces a variant of `Slot` with `DischargedVariants` removed from its
 * required variants and `DischargedAttrs` removed from its required contract
 * attributes (used by `compose()` and `composeKit()`).
 */
export type WithDischargedSlot<
  Slot,
  DischargedVariants extends string,
  DischargedAttrs extends string = never,
> = [DischargedVariants | DischargedAttrs] extends [never]
  ? Slot
  : Slot extends {
        readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
          infer Kind,
          infer Tag,
          infer PR,
          infer GR,
          infer BS,
          infer V,
          infer S,
          infer AG,
          infer CP,
          infer C,
          infer PrevDV,
          infer PrevDA,
          infer Target
        >;
      }
    ? Kind extends 'element'
      ? EffectUiElement<
          Tag,
          PR,
          GR,
          BS,
          V,
          S,
          AG,
          CP,
          C,
          PrevDV | DischargedVariants,
          PrevDA | DischargedAttrs
        >
      : Kind extends 'part'
        ? EffectUiPart<
            Tag,
            PR,
            GR,
            BS,
            V,
            S,
            AG,
            CP,
            C,
            PrevDV | DischargedVariants,
            PrevDA | DischargedAttrs
          >
        : EffectUiWrappedComponent<
            Target,
            PR,
            GR,
            BS,
            V,
            S,
            AG,
            CP,
            C,
            PrevDV | DischargedVariants,
            PrevDA | DischargedAttrs
          >
    : Slot;

/**
 * Applies a slot's cascade-ordered styling methods onto an arbitrary Effect UI
 * builder `El` (used by `composeKit()` when wrapping headless kit parts).
 */
export type ApplySlotToBuilder<
  Slot,
  El extends EffectUiBuilderLike,
  DischargedVariants extends string = never,
  DischargedAttrs extends string = never,
> = Slot extends {
  readonly [EffectUiSlotMetaBrand]?: EffectUiSlotMeta<
    'element' | 'part' | 'component',
    string,
    infer PR,
    infer GR,
    CSSProps<AbstractProps, SystemProps<AbstractParser>>,
    infer V,
    infer S,
    infer AG,
    infer CP,
    infer C,
    infer PrevDV,
    infer PrevDA,
    EffectUiViewFunction
  >;
}
  ? EffectUiCascadeStart<
      El,
      PR,
      GR,
      V,
      S,
      AG,
      CP,
      C,
      PrevDV | DischargedVariants,
      PrevDA | DischargedAttrs
    >
  : El;

export type EffectUiClassProps<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V extends Record<string, VariantConfig>,
  S,
  AG,
  CP extends Record<string, SystemProp>,
> = {
  [K in keyof VariantOptionMap<V>]?: VariantOptionMap<V>[K] | undefined;
} & {
  [K in StateKeyOf<S>]?: boolean | undefined;
} & {
  [K in keyof SystemValueMap<PR, GR, AG>]?:
    | SystemValueMap<PR, GR, AG>[K]
    | undefined;
} & {
  [K in keyof CustomValueMap<CP>]?: CustomValueMap<CP>[K] | undefined;
};

/** The terminals of an Effect UI definition: `.asElement`, `.asPart`, `.asComponent`, `.asClass`. */
export interface EffectUiTerminalMethods<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
> {
  asElement<const Tag extends string>(
    tag: Tag
  ): EffectUiElement<Tag, PR, GR, BS, V, S, AG, CP, C>;
  asPart(): EffectUiPart<string, PR, GR, BS, V, S, AG, CP, C>;
  asPart<const Tags extends readonly [string, ...string[]]>(
    tags: Tags
  ): EffectUiPart<Tags[number], PR, GR, BS, V, S, AG, CP, C>;
  asComponent<Target extends EffectUiViewFunction>(
    target: Target
  ): EffectUiWrappedComponent<Target, PR, GR, BS, V, S, AG, CP, C>;
  asClass(): ClassResolver<EffectUiClassProps<PR, GR, V, S, AG, CP>>;
}

/** Last stage of the Effect UI definition chain: `.contract(...)`, then a terminal. */
export interface EffectUiTerminals<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
> extends EffectUiTerminalMethods<PR, GR, BS, V, S, AG, CP, C> {
  contract<const Rule extends ContractRule<VariantOptionMap<V>, StateKeyOf<S>>>(
    rule: Rule
  ): EffectUiTerminals<PR, GR, BS, V, S, AG, CP, readonly [...C, Rule]>;
}

declare module '@animus-ui/core' {
  interface ChainTerminals<
    PropRegistry extends Record<string, SystemProp>,
    GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
    BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
    Variants extends Record<string, VariantConfig>,
    States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
    ActiveGroups extends Record<string, true>,
    CustomProps extends Record<string, SystemProp>,
  > {
    effectUi: EffectUiTerminals<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps
    >;
  }
}

/** Entry point for defining Effect UI styled primitives (`ds.styles(...)`, etc.). */
export interface EffectUiSystemInstance<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  Conds extends string = never,
  Sels extends string = never,
>
  extends ChainRoot<'effectUi', PR, GR>, RegistryBrand<Conds, Sels> {
  readonly propRegistry: PR;
  readonly groupRegistry: GR;
  serialize(): {
    propConfig: string;
    groupRegistry: string;
    selectorAliases: string;
    conditionAliases: string;
  };
}

/** Extension builder returned by `Component.extend()`. */
export interface EffectUiExtendedBuilder<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  V extends Record<string, VariantConfig>,
  S extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
  C extends readonly ContractRuleEntry[] = readonly [],
> extends EffectUiTerminalMethods<PR, GR, BS, V, S, AG, CP, C> {
  readonly propRegistry: PR;
  styles<Props extends AbstractProps>(
    base: ThemedCSSInputProps<Props, PR>
  ): EffectUiExtendedBuilder<PR, GR, BS & CSSProps<Props, PR>, V, S, AG, CP, C>;
  variant<
    Keys extends keyof Props,
    Base extends AbstractProps,
    Props extends Record<Keys, AbstractProps>,
    PropKey extends Readonly<string> = 'variant',
    Default extends VariantKeyOf<Extract<keyof Props, string>> = never,
  >(options: {
    prop?: UnadmittedName<PropKey, ActiveGroupPropNames<PR, GR, AG>>;
    defaultVariant?: Default | undefined;
    base?: ThemedCSSInputProps<Base, PR>;
    variants: ThemedCSSInputPropMap<Props, PR>;
  }): EffectUiExtendedBuilder<
    PR,
    GR,
    BS,
    V &
      Record<
        PropKey,
        ThemedVariantOptions<PropKey, `${Default}`, Base, Props, PR>
      >,
    S,
    AG,
    CP,
    C
  >;
  compound<Props extends AbstractProps>(
    condition: {
      [K in keyof StripIndex<V>]?:
        | VariantOptionMap<V>[K]
        | readonly VariantOptionMap<V>[K][];
    },
    styles: ThemedCSSInputProps<Props, PR>
  ): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP, C>;
  states<
    Props extends AbstractProps &
      UnadmittedStates<Props, ActiveGroupPropNames<PR, GR, AG>>,
  >(
    states: ThemedCSSInputPropMap<Props, PR>
  ): EffectUiExtendedBuilder<
    PR,
    GR,
    BS,
    V,
    S & ThemedCSSPropMap<Props, PR>,
    AG,
    CP,
    C
  >;
  system<
    PickedKeys extends Extract<keyof GR, string> | Extract<keyof PR, string>,
  >(
    config: SystemPicks<GR, PickedKeys, StylingNames<V, S>>
  ): EffectUiExtendedBuilder<
    PR,
    GR,
    BS,
    V,
    S,
    AG & Record<PickedKeys, true>,
    CP,
    C
  >;
  props<
    NewCustomProps extends Record<string, CustomPropConfig | DeclarationProp>,
  >(
    config: NewCustomProps
  ): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP & NewCustomProps, C>;
  contract<const Rule extends ContractRule<VariantOptionMap<V>, StateKeyOf<S>>>(
    rule: Rule
  ): EffectUiExtendedBuilder<PR, GR, BS, V, S, AG, CP, readonly [...C, Rule]>;
}

/** Built Effect UI bundle returned by `createSystem()...build()`. */
export interface EffectUiSystemBundle<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  Conds extends string = never,
  Sels extends string = never,
> {
  readonly system: EffectUiSystemInstance<PR, GR, Conds, Sels>;
  createGlobalStyles: GlobalStylesFactory<PR>;
  createKeyframes: CreateKeyframesFactory<PR>;
  createPositionTry: CreatePositionTryFactory;
  createViewTransitions: CreateViewTransitionsFactory<PR>;
  registerGlobalStyles(
    map: Record<string, RegisterableGlobalStyles>
  ): EffectUiSystemBundle<PR, GR, Conds, Sels>;
  registerKeyframes(
    map: Record<string, RegisterableKeyframes>
  ): EffectUiSystemBundle<PR, GR, Conds, Sels>;
  registerPositionTry(
    map: Record<string, RegisterablePositionTries>
  ): EffectUiSystemBundle<PR, GR, Conds, Sels>;
  registerViewTransitions(
    map: Record<string, RegisterableViewTransitions>
  ): EffectUiSystemBundle<PR, GR, Conds, Sels>;
  seal(): EffectUiSystemInstance<PR, GR, Conds, Sels>;
}

/** Fluent system builder returned by `createSystem()` from `@animus-ui/effect-ui`. */
export interface EffectUiSystemBuilder<
  PR extends Record<string, SystemProp> = {},
  GR extends Record<string, (keyof PR)[]> = {},
  Conds extends string = never,
  Sels extends string = never,
> {
  addProps<Conf extends Record<string, SystemProp>>(
    props: Conf
  ): EffectUiSystemBuilder<PR & Conf, GR, Conds, Sels>;
  addGroup<Name extends string, Conf extends Record<string, SystemProp>>(
    name: Name,
    props: Conf
  ): EffectUiSystemBuilder<
    PR & Conf,
    GR & Record<Name, (keyof Conf & string)[]>,
    Conds,
    Sels
  >;
  addSelectors<const Map extends Record<`_${string}`, string>>(
    selectors: Map
  ): EffectUiSystemBuilder<PR, GR, Conds, Sels | (keyof Map & string)>;
  addConditions<const Map extends Record<`_${string}`, AtRuleValue>>(
    conditions: Map
  ): EffectUiSystemBuilder<PR, GR, Conds | (keyof Map & string), Sels>;
  extend<
    ExtPR extends Record<string, SystemProp>,
    ExtGR extends Record<string, (keyof ExtPR)[]>,
  >(system: {
    readonly propRegistry: ExtPR;
    readonly groupRegistry: ExtGR;
  }): EffectUiSystemBuilder<PR & ExtPR, GR & ExtGR, Conds, Sels>;
  build(): EffectUiSystemBundle<PR, GR, Conds, Sels>;
}

/** Re-export helper types for responsive styling prop values. */
export type {
  ClassResolverConfig,
  CompoundEntry,
  ResponsiveProp,
  ThemedCSSPropMap,
};
