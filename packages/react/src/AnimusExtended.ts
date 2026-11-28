import type { ComponentType, JSX } from 'react';

import {
  AbstractParser,
  AbstractProps,
  CompoundEntry,
  type ContractRule,
  type ContractRuleEntry,
  createClassResolver,
  CSSPropMap,
  CSSProps,
  CustomPropConfig,
  DeclarationProp,
  SystemProp,
  SystemProps,
  ThemedCSSInputPropMap,
  ThemedCSSInputProps,
  ThemedCSSPropMap,
  ThemedCSSProps,
  ThemedVariantOptions,
  VariantConfig,
  VariantKeyOf,
  type BuilderClassResolver,
} from '@animus-ui/core';
import {
  admittedPropNames,
  assertDisjointStylingNames,
  deepMerge,
  uncompiledDefinition,
  withDefaultKey,
  type AdmittedNames,
  type ExactContractRule,
  type StripIndex,
  type VariantOptionMap,
  type StylingNames,
  type SystemPicks,
  type UnadmittedName,
  type UnadmittedStates,
} from '@animus-ui/core/binding';
import { type ClassResolverConfig } from '@animus-ui/core/runtime';

import { createComponent } from './runtime';

import type {
  AnimusComponent,
  AnimusWrappedComponent,
  AsComponentOptions,
  ForwardOption,
  ForwardSource,
  RequiredForward,
} from './types/component';

type KnownKeys<T> = keyof {
  [K in keyof T as string extends K ? never : K]: T[K];
};

type InheritedOptions<Variants, PropKey extends string> = Variants[PropKey &
  keyof Variants] extends { variants: infer Options }
  ? Extract<KnownKeys<Options>, string>
  : never;

type Redeclared<Inherited, Own> = {
  [K in keyof Inherited as K extends keyof Own ? never : K]: Inherited[K];
} & Own;

export class AnimusExtendedWithAll<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> {
  propRegistry = {} as PropRegistry;
  groupRegistry = {} as GroupRegistry;
  baseStyles = {} as BaseStyles;
  statesConfig = {} as States;
  variants = {} as Variants;
  activeGroups = {} as ActiveGroups;
  custom = {} as CustomProps;
  compounds: CompoundEntry[] = [];
  contracts: readonly ContractRuleEntry[] = [];

  constructor(
    props: PropRegistry,
    groups: GroupRegistry,
    base: BaseStyles,
    variants: Variants,
    states: States,
    activeGroups: ActiveGroups,
    custom: CustomProps,
    compounds: CompoundEntry[] = [],
    contracts: readonly ContractRuleEntry[] = []
  ) {
    this.propRegistry = props;
    this.groupRegistry = groups;
    this.baseStyles = base;
    this.variants = variants;
    this.statesConfig = states;
    this.activeGroups = activeGroups;
    this.custom = custom;
    this.compounds = compounds;
    this.contracts = contracts;
  }

  protected extend(): AnimusExtended<
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    Contracts
  > {
    return new AnimusExtended<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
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

  contract<
    const Rule extends ContractRule<
      VariantOptionMap<Variants>,
      Extract<keyof StripIndex<States>, string>
    >,
  >(
    rule: ExactContractRule<Rule, VariantOptionMap<Variants>>
  ): AnimusExtendedWithAll<
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps,
    readonly [...Contracts, Rule]
  > {
    return new AnimusExtendedWithAll<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps,
      readonly [...Contracts, Rule]
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      [...this.contracts, rule]
    );
  }

  asElement<El extends keyof JSX.IntrinsicElements>(component: El) {
    const config = {
      ...this._buildComponentConfig(),
      ...(this.contracts.length > 0 ? { contracts: this.contracts } : {}),
      uncompiled: uncompiledDefinition(`<${component}>`),
    };
    const Component = createComponent(component, '', config);
    const extendFn = this.extend.bind(this);
    return Object.assign(Component, {
      extend: extendFn,
    }) as unknown as AnimusComponent<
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
  }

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
  asComponent(
    AsComponent: ComponentType<any>,
    options?: { forward?: unknown }
  ): unknown {
    const config = {
      ...this._buildComponentConfig(),
      ...(this.contracts.length > 0 ? { contracts: this.contracts } : {}),
      ...(options?.forward === undefined
        ? {}
        : { forward: options.forward as true | readonly string[] }),
      uncompiled: uncompiledDefinition(
        `a component wrapping ${AsComponent.displayName || AsComponent.name || 'an anonymous component'}`
      ),
    };
    const Component = createComponent(AsComponent as any, '', config);
    const extendFn = this.extend.bind(this);
    return Object.assign(Component, {
      extend: extendFn,
    });
  }

  asClass<This extends { _buildComponentConfig(): ClassResolverConfig }>(
    this: This
  ): BuilderClassResolver<This> {
    const config = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition('a class resolver'),
    };
    return createClassResolver('', config) as BuilderClassResolver<This>;
  }

  _buildComponentConfig(): ClassResolverConfig {
    assertDisjointStylingNames(
      this.variants as Record<string, VariantConfig>,
      Object.keys(this.statesConfig),
      this.groupRegistry,
      this.propRegistry,
      this.activeGroups
    );
    const variantConfig: Record<
      string,
      { options: string[]; default?: string }
    > = {};
    for (const [key, vc] of Object.entries(
      this.variants as Record<string, VariantConfig>
    )) {
      const prop = vc.prop || key;
      variantConfig[prop] = {
        options: Object.keys(vc.variants || {}),
        default: vc.defaultVariant,
      };
    }
    const states = Object.keys(this.statesConfig);
    return {
      variants:
        Object.keys(variantConfig).length > 0 ? variantConfig : undefined,
      states: states.length > 0 ? states : undefined,
      systemPropNames: admittedPropNames(
        this.propRegistry,
        this.groupRegistry,
        this.activeGroups,
        this.custom
      ),
    };
  }
}

class AnimusExtendedWithSystem<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithAll<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  props<
    NewCustomProps extends Record<string, CustomPropConfig | DeclarationProp>,
  >(config: NewCustomProps) {
    return new AnimusExtendedWithAll<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      Redeclared<CustomProps, NewCustomProps>,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      { ...this.custom, ...config },
      this.compounds,
      this.contracts
    );
  }
}

class AnimusExtendedWithStates<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithSystem<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  system<
    PickedKeys extends
      | keyof GroupRegistry
      | Extract<keyof PropRegistry, string>,
  >(
    config: SystemPicks<
      GroupRegistry,
      PickedKeys,
      StylingNames<Variants, States>
    >
  ) {
    return new AnimusExtendedWithSystem<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      Record<PickedKeys, true> & ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      deepMerge(this.activeGroups as any, config) as any,
      this.custom,
      this.compounds,
      this.contracts
    );
  }
}

class AnimusExtendedWithCompounds<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithStates<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  compound<Props extends AbstractProps>(
    condition: {
      [K in keyof Variants]?:
        | keyof Variants[K]['variants']
        | ReadonlyArray<keyof Variants[K]['variants']>;
    },
    styles: ThemedCSSInputProps<Props, PropRegistry>
  ) {
    return new AnimusExtendedWithCompounds<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      [
        ...this.compounds,
        {
          condition: condition as Record<string, string>,
          styles: styles as any,
        },
      ],
      this.contracts
    );
  }

  states<Props extends AbstractProps>(
    config: ThemedCSSInputPropMap<Props, PropRegistry> &
      UnadmittedStates<Props, AdmittedNames<GroupRegistry, ActiveGroups>>
  ) {
    return new AnimusExtendedWithStates<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      (ThemedCSSPropMap<Props, PropRegistry> &
        UnadmittedStates<Props, AdmittedNames<GroupRegistry, ActiveGroups>>) &
        States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      deepMerge(this.statesConfig as any, config) as any,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }
}

class AnimusExtendedWithVariants<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithCompounds<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  compound<Props extends AbstractProps>(
    condition: {
      [K in keyof Variants]?:
        | keyof Variants[K]['variants']
        | ReadonlyArray<keyof Variants[K]['variants']>;
    },
    styles: ThemedCSSInputProps<Props, PropRegistry>
  ) {
    return new AnimusExtendedWithCompounds<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      [
        ...this.compounds,
        {
          condition: condition as Record<string, string>,
          styles: styles as any,
        },
      ],
      this.contracts
    );
  }

  variant<
    Keys extends keyof Props,
    Base extends AbstractProps,
    Props extends Record<Keys, AbstractProps>,
    PropKey extends Readonly<string> = 'variant',
    Default extends VariantKeyOf<
      Extract<keyof Props, string> | InheritedOptions<Variants, PropKey>
    > = never,
  >(options: {
    prop?: UnadmittedName<PropKey, AdmittedNames<GroupRegistry, ActiveGroups>>;
    defaultVariant?: Default | undefined;
    base?: ThemedCSSInputProps<Base, PropRegistry>;
    variants: ThemedCSSInputPropMap<Props, PropRegistry>;
  }) {
    type ModelOptions = ThemedVariantOptions<
      UnadmittedName<PropKey, AdmittedNames<GroupRegistry, ActiveGroups>>,
      `${Default}`,
      Base,
      Props,
      PropRegistry
    >;
    type NextVariants = Variants & Record<PropKey, ModelOptions>;
    const prop = options.prop || 'variant';
    return new AnimusExtendedWithVariants<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      NextVariants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      deepMerge(this.variants as any, {
        [prop]: withDefaultKey(options),
      }) as NextVariants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }
}

class AnimusExtendedWithBase<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithVariants<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  variant<
    Keys extends keyof Props,
    Base extends AbstractProps,
    Props extends Record<Keys, AbstractProps>,
    PropKey extends Readonly<string> = 'variant',
    Default extends VariantKeyOf<
      Extract<keyof Props, string> | InheritedOptions<Variants, PropKey>
    > = never,
  >(options: {
    prop?: UnadmittedName<PropKey, AdmittedNames<GroupRegistry, ActiveGroups>>;
    defaultVariant?: Default | undefined;
    base?: ThemedCSSInputProps<Base, PropRegistry>;
    variants: ThemedCSSInputPropMap<Props, PropRegistry>;
  }) {
    type ModelOptions = ThemedVariantOptions<
      UnadmittedName<PropKey, AdmittedNames<GroupRegistry, ActiveGroups>>,
      `${Default}`,
      Base,
      Props,
      PropRegistry
    >;
    type NextVariants = Variants & Record<PropKey, ModelOptions>;
    const prop = options.prop || 'variant';
    return new AnimusExtendedWithVariants<
      PropRegistry,
      GroupRegistry,
      BaseStyles,
      NextVariants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      deepMerge(this.variants as any, {
        [prop]: withDefaultKey(options),
      }) as NextVariants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }
}

export class AnimusExtended<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
  in out Contracts extends readonly ContractRuleEntry[] = readonly [],
> extends AnimusExtendedWithBase<
  PropRegistry,
  GroupRegistry,
  BaseStyles,
  Variants,
  States,
  ActiveGroups,
  CustomProps,
  Contracts
> {
  styles<Props extends AbstractProps>(
    config: ThemedCSSInputProps<Props, PropRegistry>
  ) {
    return new AnimusExtendedWithBase<
      PropRegistry,
      GroupRegistry,
      ThemedCSSProps<Props, PropRegistry> & BaseStyles,
      Variants,
      States,
      ActiveGroups,
      CustomProps,
      Contracts
    >(
      this.propRegistry,
      this.groupRegistry,
      deepMerge(this.baseStyles as any, config) as any,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }
}
