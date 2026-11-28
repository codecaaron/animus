import type { ClassResolver } from '../runtime/createClassResolver';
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

export type BuilderClassResolver<B> =
  BuilderClassProps<B> extends infer Props extends object
    ? ClassResolver<Props>
    : never;
