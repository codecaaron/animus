import type { ComponentType, JSX } from 'react';

import {
  AbstractParser,
  AbstractProps,
  CompoundEntry,
  CSSPropMap,
  CSSProps,
  SystemProp,
  SystemProps,
  VariantConfig,
  type AnimusCoreWithAll,
  type ChainRoot,
  type ContractRule,
  type ContractRuleEntry,
} from '@animus-ui/core';
import {
  AnimusChain,
  uncompiledDefinition,
  type ExactContractRule,
  type StripIndex,
  type VariantOptionMap,
} from '@animus-ui/core/binding';

import { AnimusExtended } from './AnimusExtended';
import { createComponent } from './runtime';

import type {
  AnimusComponent,
  AnimusWrappedComponent,
  AsComponentOptions,
  ForwardOption,
  ForwardSource,
  RequiredForward,
} from './types/component';

class ReactAnimusRuntime extends AnimusChain {
  contracts: readonly ContractRuleEntry[] = [];

  contract(rule: ContractRuleEntry) {
    const next = this.spawn({}) as ReactAnimusRuntime;
    next.contracts = [...this.contracts, rule];
    return next;
  }

  protected extend() {
    return new AnimusExtended(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  asElement(component: string) {
    const config = {
      ...this._buildComponentConfig(),
      ...(this.contracts.length > 0 ? { contracts: this.contracts } : {}),
      uncompiled: uncompiledDefinition(`<${component}>`),
    };
    const Component = createComponent(component, '', config);
    const extendFn = this.extend.bind(this);
    return Object.assign(Component, {
      extend: extendFn,
    });
  }

  asComponent(
    AsComponent: ComponentType<any>,
    options?: { forward?: unknown }
  ) {
    const forward = options?.forward as true | readonly string[] | undefined;
    const config = {
      ...this._buildComponentConfig(),
      ...(this.contracts.length > 0 ? { contracts: this.contracts } : {}),
      ...(forward === undefined ? {} : { forward }),
      uncompiled: uncompiledDefinition(
        `a component wrapping ${AsComponent.displayName || AsComponent.name || 'an anonymous component'}`
      ),
    };
    const Component = createComponent(AsComponent, '', config);
    const extendFn = this.extend.bind(this);
    return Object.assign(Component, {
      extend: extendFn,
    });
  }
}

export interface AnimusWithAll<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusCoreWithAll<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps
> {
  asElement<El extends keyof JSX.IntrinsicElements>(
    component: El
  ): AnimusComponent<
    El,
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    Contracts
  >;

  asComponent<C extends ComponentType<any>>(
    AsComponent: C
  ): AnimusWrappedComponent<
    C,
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    never,
    Contracts
  >;
  asComponent<
    C extends ComponentType<any>,
    const F extends ForwardOption<This['variants'], This['statesConfig']>,
    This extends ForwardSource = ForwardSource,
  >(
    this: This,
    AsComponent: C,
    options: AsComponentOptions<C, This['variants'], This['statesConfig'], F>
  ): AnimusWrappedComponent<
    C,
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    RequiredForward<C, This['variants'], This['statesConfig'], F>,
    Contracts
  >;

  contract<
    const Rule extends ContractRule<
      VariantOptionMap<Variants>,
      Extract<keyof StripIndex<States>, string>
    >,
  >(
    rule: ExactContractRule<Rule, VariantOptionMap<Variants>>
  ): AnimusWithAll<
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    readonly [...Contracts, Rule]
  >;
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
    react: AnimusWithAll<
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

export type Animus<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
> = ChainRoot<'react', PropRegistry, GroupRegistry>;

export interface AnimusConstructor {
  new <
    PropRegistry extends Record<string, SystemProp>,
    GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  >(
    props: PropRegistry,
    groups: GroupRegistry
  ): Animus<PropRegistry, GroupRegistry>;
  readonly prototype: Animus<
    Record<string, SystemProp>,
    Record<string, string[]>
  >;
}

export interface AnimusWithAllConstructor {
  new <
    PropRegistry extends Record<string, SystemProp>,
    GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
    BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
    Variants extends Record<string, VariantConfig>,
    States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
    ActiveGroups extends Record<string, true>,
    CustomProps extends Record<string, SystemProp>,
  >(
    props: PropRegistry,
    groups: GroupRegistry,
    base: BaseStyles,
    variants: Variants,
    states: States,
    activeGroups: ActiveGroups,
    custom: CustomProps,
    compounds?: CompoundEntry[]
  ): AnimusWithAll<
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps
  >;
  readonly prototype: AnimusWithAll<
    Record<string, SystemProp>,
    Record<string, string[]>,
    CSSProps<AbstractProps, SystemProps<AbstractParser>>,
    Record<string, VariantConfig>,
    CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
    Record<string, true>,
    Record<string, SystemProp>
  >;
}

function asReactAnimusConstructor(ctor: {
  readonly prototype: object;
}): AnimusConstructor {
  return ctor as AnimusConstructor;
}

function asReactAnimusWithAllConstructor(ctor: {
  readonly prototype: object;
}): AnimusWithAllConstructor {
  return ctor as AnimusWithAllConstructor;
}

export const Animus: AnimusConstructor =
  asReactAnimusConstructor(ReactAnimusRuntime);
export const AnimusWithAll: AnimusWithAllConstructor =
  asReactAnimusWithAllConstructor(ReactAnimusRuntime);
