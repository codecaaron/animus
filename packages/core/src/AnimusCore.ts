import {
  type ClassResolver,
  createClassResolver,
} from './runtime/createClassResolver';
import { uncompiledDefinition } from './runtime/uncompiled';
import {
  AbstractParser,
  CompoundEntry,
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
} from './types/config';
import { AbstractProps } from './types/props';
import { admittedPropNames } from './utils/admittedPropNames';
import { deepMerge, withDefaultKey } from './utils/deepMerge';
import { assertDisjointStylingNames } from './utils/stylingNameCollisions';

import type { ClassResolverConfig } from './runtime/resolveClasses';
import type { BuilderClassProps } from './types/class-props';
import type { StylingNames, SystemPicks } from './types/styling-names';

export interface VariantMethodOptions<
  PropRegistry extends Record<string, SystemProp>,
  Keys extends keyof Props,
  Base extends AbstractProps,
  Props extends Record<Keys, AbstractProps>,
  PropKey extends Readonly<string> = 'variant',
  Default extends VariantKeyOf<Extract<keyof Props, string>> = never,
> {
  prop?: PropKey;
  defaultVariant?: Default | undefined;
  base?: ThemedCSSInputProps<Base, PropRegistry>;
  variants: ThemedCSSInputPropMap<Props, PropRegistry>;
}

export type CompoundCondition<Variants extends Record<string, VariantConfig>> =
  {
    [K in keyof Variants]?:
      | keyof Variants[K]['variants']
      | ReadonlyArray<keyof Variants[K]['variants']>;
  };

interface ChainSnapshot {
  readonly propRegistry: Record<string, SystemProp>;
  readonly groupRegistry: Record<string, string[]>;
  readonly baseStyles: CSSProps<AbstractProps, SystemProps<AbstractParser>>;
  readonly variants: Record<string, VariantConfig>;
  readonly statesConfig: CSSPropMap<AbstractProps, SystemProps<AbstractParser>>;
  readonly activeGroups: Record<string, true>;
  readonly custom: Record<string, SystemProp>;
  readonly compounds: CompoundEntry[];
}

type ChainPatch = Partial<ChainSnapshot>;

export class AnimusChain {
  propRegistry: Record<string, SystemProp>;
  groupRegistry: Record<string, string[]>;
  baseStyles: CSSProps<AbstractProps, SystemProps<AbstractParser>>;
  statesConfig: CSSPropMap<AbstractProps, SystemProps<AbstractParser>>;
  variants: Record<string, VariantConfig>;
  activeGroups: Record<string, true>;
  custom: Record<string, SystemProp>;
  compounds: CompoundEntry[];

  constructor(
    props: Record<string, SystemProp>,
    groups: Record<string, string[]>,
    base: CSSProps<AbstractProps, SystemProps<AbstractParser>> = {},
    variants: Record<string, VariantConfig> = {},
    states: CSSPropMap<AbstractProps, SystemProps<AbstractParser>> = {},
    activeGroups: Record<string, true> = {},
    custom: Record<string, SystemProp> = {},
    compounds: CompoundEntry[] = []
  ) {
    this.propRegistry = props;
    this.groupRegistry = groups;
    this.baseStyles = base;
    this.variants = variants;
    this.statesConfig = states;
    this.activeGroups = activeGroups;
    this.custom = custom;
    this.compounds = compounds;
  }

  protected spawn(patch: ChainPatch): AnimusChain {
    const Ctor = this.constructor as typeof AnimusChain;
    return new Ctor(
      patch.propRegistry ?? this.propRegistry,
      patch.groupRegistry ?? this.groupRegistry,
      patch.baseStyles ?? this.baseStyles,
      patch.variants ?? this.variants,
      patch.statesConfig ?? this.statesConfig,
      patch.activeGroups ?? this.activeGroups,
      patch.custom ?? this.custom,
      patch.compounds ?? this.compounds
    );
  }

  styles(config: CSSProps<AbstractProps, SystemProps<AbstractParser>>) {
    return this.spawn({ baseStyles: config });
  }

  variant(options: VariantConfig) {
    const prop = options.prop || 'variant';
    const merged: Record<string, VariantConfig> = deepMerge(this.variants, {
      [prop]: withDefaultKey(options),
    });
    return this.spawn({ variants: merged });
  }

  compound(
    condition: CompoundEntry['condition'],
    styles: CompoundEntry['styles']
  ) {
    return this.spawn({
      compounds: [...this.compounds, { condition, styles }],
    });
  }

  states(config: CSSPropMap<AbstractProps, SystemProps<AbstractParser>>) {
    return this.spawn({ statesConfig: config });
  }

  system(config: Record<string, true>) {
    return this.spawn({ activeGroups: config });
  }

  props(config: Record<string, SystemProp>) {
    return this.spawn({ custom: config });
  }

  asClass(): ClassResolver<AbstractProps> {
    const config = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition('a class resolver'),
    };
    return createClassResolver('', config);
  }

  _buildComponentConfig(): ClassResolverConfig {
    assertDisjointStylingNames(
      this.variants,
      Object.keys(this.statesConfig),
      this.groupRegistry,
      this.propRegistry,
      this.activeGroups
    );
    const variantConfig: Record<
      string,
      { options: string[]; default?: string }
    > = {};
    for (const [key, vc] of Object.entries(this.variants)) {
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

export interface AnimusCoreWithAll<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
> {
  propRegistry: PropRegistry;
  groupRegistry: GroupRegistry;
  baseStyles: BaseStyles;
  statesConfig: States;
  variants: Variants;
  activeGroups: ActiveGroups;
  custom: CustomProps;
  compounds: CompoundEntry[];
  asClass<This extends { _buildComponentConfig(): ClassResolverConfig }>(
    this: This
  ): ClassResolver<BuilderClassProps<This>>;
  _buildComponentConfig(): ClassResolverConfig;
}

type AnyBaseStyles = CSSProps<AbstractProps, SystemProps<AbstractParser>>;
type AnyStates = CSSPropMap<AbstractProps, SystemProps<AbstractParser>>;

export interface ChainTerminals<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  BaseStyles extends CSSProps<AbstractProps, SystemProps<AbstractParser>>,
  Variants extends Record<string, VariantConfig>,
  States extends CSSPropMap<AbstractProps, SystemProps<AbstractParser>>,
  ActiveGroups extends Record<string, true>,
  CustomProps extends Record<string, SystemProp>,
> {
  core: AnimusCoreWithAll<
    PropRegistry,
    GroupRegistry,
    BaseStyles,
    Variants,
    States,
    ActiveGroups,
    CustomProps
  >;
}

export type ChainBinding = keyof ChainTerminals<
  Record<string, SystemProp>,
  Record<string, string[]>,
  AnyBaseStyles,
  Record<string, VariantConfig>,
  AnyStates,
  Record<string, true>,
  Record<string, SystemProp>
>;

interface PropsStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
  S extends AnyStates,
  AG extends Record<string, true>,
> {
  props<
    NewCustomProps extends Record<string, CustomPropConfig | DeclarationProp>,
  >(
    config: NewCustomProps
  ): ChainWithAll<B, PR, GR, BS, V, S, AG, NewCustomProps>;
}

interface SystemStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
  S extends AnyStates,
> {
  system<PickedKeys extends keyof GR | Extract<keyof PR, string>>(
    config: SystemPicks<GR, PickedKeys, StylingNames<V, S>>
  ): ChainWithSystem<B, PR, GR, BS, V, S, Record<PickedKeys, true>>;
}

interface StatesStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
> {
  states<Props extends AbstractProps>(
    config: ThemedCSSInputPropMap<Props, PR>
  ): ChainWithStates<B, PR, GR, BS, V, ThemedCSSPropMap<Props, PR>>;
}

interface CompoundStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
> {
  compound<Props extends AbstractProps>(
    condition: CompoundCondition<V>,
    styles: ThemedCSSInputProps<Props, PR>
  ): ChainWithCompounds<B, PR, GR, BS, V>;
}

interface VariantStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
> {
  variant<
    Keys extends keyof Props,
    Base extends AbstractProps,
    Props extends Record<Keys, AbstractProps>,
    PropKey extends Readonly<string> = 'variant',
    Default extends VariantKeyOf<Extract<keyof Props, string>> = never,
  >(
    options: VariantMethodOptions<PR, Keys, Base, Props, PropKey, Default>
  ): ChainWithVariants<
    B,
    PR,
    GR,
    BS,
    V &
      Record<
        PropKey,
        ThemedVariantOptions<PropKey, `${Default}`, Base, Props, PR>
      >
  >;
}

interface StylesStep<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
> {
  styles<Props extends AbstractProps>(
    config: ThemedCSSInputProps<Props, PR>
  ): ChainWithBase<B, PR, GR, ThemedCSSProps<Props, PR>>;
}

export type ChainWithAll<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
  S extends AnyStates,
  AG extends Record<string, true>,
  CP extends Record<string, SystemProp>,
> = ChainTerminals<PR, GR, BS, V, S, AG, CP>[B];

export type ChainWithSystem<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
  S extends AnyStates,
  AG extends Record<string, true>,
> = ChainWithAll<B, PR, GR, BS, V, S, AG, {}> &
  PropsStep<B, PR, GR, BS, V, S, AG>;

export type ChainWithStates<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
  S extends AnyStates,
> = ChainWithSystem<B, PR, GR, BS, V, S, {}> & SystemStep<B, PR, GR, BS, V, S>;

export type ChainWithCompounds<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
> = ChainWithStates<B, PR, GR, BS, V, {}> &
  StatesStep<B, PR, GR, BS, V> &
  CompoundStep<B, PR, GR, BS, V>;

export type ChainWithVariants<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
  V extends Record<string, VariantConfig>,
> = ChainWithCompounds<B, PR, GR, BS, V> & VariantStep<B, PR, GR, BS, V>;

export type ChainWithBase<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  BS extends AnyBaseStyles,
> = ChainWithVariants<B, PR, GR, BS, {}>;

export type ChainRoot<
  B extends ChainBinding,
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
> = ChainWithBase<B, PR, GR, {}> & StylesStep<B, PR, GR>;

export type AnimusCore<
  PropRegistry extends Record<string, SystemProp>,
  GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
> = ChainRoot<'core', PropRegistry, GroupRegistry>;

export interface AnimusCoreConstructor {
  new <
    PropRegistry extends Record<string, SystemProp>,
    GroupRegistry extends Record<string, (keyof PropRegistry)[]>,
  >(
    props: PropRegistry,
    groups: GroupRegistry
  ): AnimusCore<PropRegistry, GroupRegistry>;
  readonly prototype: AnimusCore<
    Record<string, SystemProp>,
    Record<string, string[]>
  >;
}

function asCoreConstructor(ctor: {
  readonly prototype: object;
}): AnimusCoreConstructor {
  return ctor as AnimusCoreConstructor;
}

export const AnimusCore: AnimusCoreConstructor = asCoreConstructor(AnimusChain);
