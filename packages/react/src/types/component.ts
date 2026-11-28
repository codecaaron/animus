import type {
  ComponentPropsWithRef,
  ComponentType,
  ForwardRefExoticComponent,
  JSX,
  ReactNode,
} from 'react';

import {
  type AbstractParser,
  type AbstractProps,
  type ContractRuleEntry,
  type CSSProps,
  type SelectorAliasProps,
  type SystemProp,
  type SystemProps,
  type VariantConfig,
} from '@animus-ui/core';
import {
  type ActiveGroupPropNames,
  type CustomPropValues,
  type ResolvedGroupProps,
  type StateProps,
  type StripIndex,
  type VariantProps,
} from '@animus-ui/core/binding';

import type { AnimusExtended } from '../AnimusExtended';
import type { ContractProps } from './contract';

declare const ConsumerProps: unique symbol;
declare const VariantConfigBrand: unique symbol;

export type AnyBrandedComponent = ForwardRefExoticComponent<any> & {
  readonly [ConsumerProps]: unknown;
  readonly [VariantConfigBrand]: unknown;
  extend: () => unknown;
};

type ExtendFn<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS,
  V,
  S,
  AG,
  CP,
  Rules extends readonly ContractRuleEntry[],
> = {
  extend: () => AnimusExtended<
    PR,
    GR,
    BS & CSSProps<AbstractProps, SystemProps<AbstractParser>>,
    V & Record<string, VariantConfig>,
    S & Record<string, {}>,
    AG & Record<string, true>,
    CP & Record<string, SystemProp>,
    Rules
  >;
};

type AnimusManagedKeys<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
> =
  | ActiveGroupPropNames<PR, GR, AG>
  | keyof VariantProps<V>
  | keyof StateProps<S>
  | keyof StripIndex<CP>
  | 'as'
  | 'asChild'
  | 'className'
  | 'children';

type AsTarget = keyof JSX.IntrinsicElements | ComponentType<any>;

type AnimusOwnProps<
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
  SelectorAliasProps<ResolvedGroupProps<PR, GR, AG>> & {
    asChild?: boolean | undefined;
    className?: string | undefined;
    children?: ReactNode | JSX.Element | Iterable<ReactNode | JSX.Element>;
  };

type AnimusNativeProps<
  E extends AsTarget,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  Rules extends readonly ContractRuleEntry[],
> = Omit<ComponentPropsWithRef<E>, AnimusManagedKeys<PR, GR, V, S, AG, CP>> &
  AnimusOwnProps<PR, GR, V, S, AG, CP> &
  ContractProps<
    Rules,
    E extends string ? E : string,
    V,
    ComponentPropsWithRef<E>
  >;

type AnimusConsumerProps<
  El extends keyof JSX.IntrinsicElements,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  Rules extends readonly ContractRuleEntry[],
> = AnimusNativeProps<El, PR, GR, V, S, AG, CP, Rules> & {
  as?: AsTarget | undefined;
};

type ElementFor<As extends AsTarget, El extends keyof JSX.IntrinsicElements> = [
  AsTarget,
] extends [As]
  ? El
  : As;

export type AnimusComponent<
  El extends keyof JSX.IntrinsicElements,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  Rules extends readonly ContractRuleEntry[] = readonly [],
> = ForwardRefExoticComponent<
  AnimusNativeProps<El, PR, GR, V, S, AG, CP, Rules> & { as?: El | undefined }
> &
  (<As extends AsTarget>(
    props: AnimusNativeProps<
      ElementFor<As, El>,
      PR,
      GR,
      V,
      S,
      AG,
      CP,
      Rules
    > & {
      as?: As | undefined;
    }
  ) => ReactNode) &
  ExtendFn<PR, GR, BS, V, S, AG, CP, Rules> & {
    readonly [ConsumerProps]: AnimusConsumerProps<
      El,
      PR,
      GR,
      V,
      S,
      AG,
      CP,
      Rules
    >;
    readonly [VariantConfigBrand]: V;
    readonly variantDefaults: Readonly<Record<string, string>>;
  };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type TargetClassName<P> = P extends { className?: infer T }
  ? unknown extends T
    ? string | undefined
    : T | undefined
  : string | undefined;

export interface ForwardSource {
  variants: unknown;
  statesConfig: unknown;
}

type ForwardableName<V, S> = Extract<
  keyof StripIndex<V> | keyof StripIndex<S>,
  string
>;

export type ForwardOption<V, S> = true | readonly ForwardableName<V, S>[];

type ForwardedValue<V, S, K> = K extends keyof StripIndex<V>
  ? Exclude<VariantProps<V>[K], undefined>
  : K extends keyof StripIndex<S>
    ? boolean
    : never;

type ForwardedNames<V, S, F> = F extends true
  ? ForwardableName<V, S>
  : F extends readonly unknown[]
    ? F[number] & string
    : never;

type UnacceptedForward<C extends ComponentType<any>, V, S, F> =
  ForwardedNames<V, S, F> extends infer K extends string
    ? K extends keyof ComponentPropsWithRef<C>
      ? [ForwardedValue<V, S, K>] extends [ComponentPropsWithRef<C>[K]]
        ? never
        : K
      : K
    : never;

export type RequiredForward<C extends ComponentType<any>, V, S, F> =
  ForwardedNames<V, S, F> extends infer K extends string
    ? K extends keyof StripIndex<V>
      ? [
          Exclude<
            StripIndex<V>[K] extends { defaultVariant?: infer D } ? D : never,
            undefined
          >,
        ] extends [never]
        ? Partial<Pick<ComponentPropsWithRef<C>, K>> extends Pick<
            ComponentPropsWithRef<C>,
            K
          >
          ? never
          : K
        : never
      : never
    : never;

export type AsComponentOptions<C extends ComponentType<any>, V, S, F> = [
  UnacceptedForward<C, V, S, F>,
] extends [never]
  ? { forward?: F }
  : {
      forward: `the target takes no prop for forwarded '${UnacceptedForward<C, V, S, F>}', or one that does not accept its value`;
    };

type AnimusWrappedConsumerProps<
  C extends ComponentType<any>,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  RK extends string,
  Rules extends readonly ContractRuleEntry[],
> = DistributiveOmit<
  ComponentPropsWithRef<C>,
  Exclude<AnimusManagedKeys<PR, GR, V, S, AG, CP>, 'as' | 'asChild'>
> &
  ResolvedGroupProps<PR, GR, AG> &
  VariantProps<V> &
  StateProps<S> &
  CustomPropValues<CP> &
  SelectorAliasProps<ResolvedGroupProps<PR, GR, AG>> & {
    className?: TargetClassName<ComponentPropsWithRef<C>>;
    children?: ReactNode;
  } & ([RK] extends [never]
    ? unknown
    : {
        [K in RK]-?: Exclude<
          VariantProps<V>[K & keyof VariantProps<V>],
          undefined
        >;
      }) &
  ContractProps<Rules, string, V, ComponentPropsWithRef<C>>;

export type AnimusWrappedComponent<
  C extends ComponentType<any>,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS,
  V,
  S,
  AG,
  CP extends Record<string, SystemProp>,
  RK extends string = never,
  Rules extends readonly ContractRuleEntry[] = readonly [],
> = ForwardRefExoticComponent<
  AnimusWrappedConsumerProps<C, PR, GR, V, S, AG, CP, RK, Rules>
> &
  ExtendFn<PR, GR, BS, V, S, AG, CP, Rules> & {
    readonly [ConsumerProps]: AnimusWrappedConsumerProps<
      C,
      PR,
      GR,
      V,
      S,
      AG,
      CP,
      RK,
      Rules
    >;
    readonly [VariantConfigBrand]: V;
    readonly variantDefaults: Readonly<Record<string, string>>;
  };

export type AnimusProps<C extends AnyBrandedComponent> = DistributiveOmit<
  C[typeof ConsumerProps],
  keyof SelectorAliasProps<unknown>
>;

type StripStringIndex<T> = {
  [K in keyof T as string extends K ? never : K]: T[K];
};

export type ExtractVariantsConfig<C> = C extends {
  readonly [VariantConfigBrand]: infer V;
}
  ? StripStringIndex<V>
  : C extends { extend: () => { variants: infer V } }
    ? StripStringIndex<V>
    : {};

export type VariantPropsOf<C> = VariantProps<ExtractVariantsConfig<C>>;

type RootSlot<Slots extends Record<string, unknown>> =
  'Root' extends keyof Slots ? Slots['Root'] : never;

type RootVariantKeys<Slots extends Record<string, unknown>> =
  keyof VariantPropsOf<RootSlot<Slots>> & string;

export type SharedConfig<Slots extends Record<string, unknown>> = {
  [K in RootVariantKeys<Slots>]?: true;
};

type SealedProps<C> = C extends {
  readonly [ConsumerProps]: infer P;
}
  ? DistributiveOmit<P, 'extend'> & { children?: ReactNode }
  : C extends ForwardRefExoticComponent<infer P>
    ? Omit<P, 'extend'> & {
        className?: string | undefined;
        children?: ReactNode;
      }
    : never;

export type ComposedFamily<Slots extends Record<string, unknown>> = {
  [K in keyof Slots]: ForwardRefExoticComponent<SealedProps<Slots[K]>>;
};
