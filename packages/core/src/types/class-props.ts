import type {
  SelectorAliasProps,
  SystemProp,
  ThemedPropValue,
  VariantKeyOf,
} from './config';

export type StripIndex<T> = {
  [
    K in keyof T as string extends K ? never : number extends K ? never : K
  ]: T[K];
};

export type ActiveGroupPropNames<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  AG,
> =
  | GR[Extract<keyof StripIndex<AG>, keyof GR>][number]
  | Extract<keyof StripIndex<AG>, keyof PR>;

export type GroupProps<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  AG,
> = {
  [K in ActiveGroupPropNames<PR, GR, AG> as K extends string ? K : never]?:
    | ThemedPropValue<PR[K & keyof PR]>
    | undefined;
};

/**
 * Named alias so group props and selector-alias values share one mapped type;
 * inlining it re-derives the type instead of hitting the structural cache.
 */
export type ResolvedGroupProps<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  AG,
> = GroupProps<PR, GR, AG>;

export type CustomPropValues<CP extends Record<string, SystemProp>> = {
  [K in keyof StripIndex<CP>]?:
    | ThemedPropValue<StripIndex<CP>[K & keyof StripIndex<CP>]>
    | undefined;
};

/**
 * Each axis's options, read from its `variants` table alone. A declaration
 * build without `exactOptionalPropertyTypes` prints a config's optional fields
 * as `?: X | undefined`, so testing the whole config against `VariantConfig`
 * fails in a consumer that sets it, and the axis would widen to `string`.
 */
export type VariantProps<V> = {
  [K in keyof StripIndex<V>]?: StripIndex<V>[K] extends {
    variants: infer Options;
  }
    ? VariantKeyOf<keyof Options> | undefined
    : string | undefined;
};

export type StateProps<S> = {
  [K in keyof StripIndex<S>]?: boolean | undefined;
};

/** An `asClass()` resolver's input: exactly the props the builder admitted. */
export type AnimusClassProps<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
> = ResolvedGroupProps<PR, GR, AG> &
  VariantProps<V> &
  StateProps<S> &
  CustomPropValues<CP> &
  SelectorAliasProps<ResolvedGroupProps<PR, GR, AG>>;

/**
 * The `asClass()` input of the builder `B`, read from the registries its
 * public fields carry. Resolved from the receiver at the call, so the
 * builder classes' own type parameters never carry it.
 */
export type BuilderClassProps<B> = B extends {
  propRegistry: infer PR extends Record<string, SystemProp>;
}
  ? B extends {
      groupRegistry: infer GR extends Record<string, (keyof PR)[]>;
      variants: infer V;
      statesConfig: infer S;
      activeGroups: infer AG;
      custom: infer CP extends Record<string, SystemProp>;
    }
    ? AnimusClassProps<PR, GR, V, S, AG, CP>
    : never
  : never;
