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
} from '@animus-ui/core';
import { AnimusChain, uncompiledDefinition } from '@animus-ui/core/binding';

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

/**
 * React binding runtime: inherits every cascade method (`.styles`, `.variant`,
 * `.compound`, `.states`, `.system`, `.props`, `.asClass`, `_buildComponentConfig`)
 * from `AnimusChain` and adds only the React terminals (`asElement`, `asComponent`,
 * and bound `extend`).
 */
class ReactAnimusRuntime extends AnimusChain {
  // `protected` keeps the terminals' bound `extend` working while keeping the
  // call off every builder stage: mid-chain there is no component to extend.
  protected extend() {
    return new AnimusExtended(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds
    );
  }

  asElement(component: string) {
    const config = {
      ...this._buildComponentConfig(),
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
    // `unknown`: a refused call's options type `forward` as the message.
    options?: { forward?: unknown }
  ) {
    // SAFETY: runtime forwarding passes through valid `true | readonly string[]`
    // options after compile-time validation on the public interface.
    const forward = options?.forward as true | readonly string[] | undefined;
    const config = {
      ...this._buildComponentConfig(),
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
    CustomProps
  >;

  // The constraint stays the fixed `ComponentType<any>`: an inferred `P` in
  // `C extends ComponentType<P>` silently stops checking the argument.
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
    CustomProps
  >;
  // Forwarding reads the builder's names from the receiver, so the
  // classes' own type parameters never carry the check.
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
    RequiredForward<C, This['variants'], This['statesConfig'], F>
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

/** The React chain root: the shared cascade ladder with React's terminals. */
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
  // SAFETY: `ReactAnimusRuntime` subclasses `AnimusChain` and implements the
  // React terminals (`asElement`, `asComponent`, bound `extend`).
  return ctor as AnimusConstructor;
}

function asReactAnimusWithAllConstructor(ctor: {
  readonly prototype: object;
}): AnimusWithAllConstructor {
  // SAFETY: `ReactAnimusRuntime` accepts the 8-argument `AnimusWithAll`
  // constructor signature and implements all React terminal methods.
  return ctor as AnimusWithAllConstructor;
}

export const Animus: AnimusConstructor =
  asReactAnimusConstructor(ReactAnimusRuntime);
export const AnimusWithAll: AnimusWithAllConstructor =
  asReactAnimusWithAllConstructor(ReactAnimusRuntime);
