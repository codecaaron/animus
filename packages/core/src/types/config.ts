import { type ZeroLengthProperty } from '@animus-ui/properties';

import {
  type Conditions,
  type RawAtRuleKey,
  type UnknownAtRule,
  type UnknownConditionAlias,
} from '../conditions';
import { KeyframeRef } from '../keyframes';
import { PositionTryRef } from '../positionTry';
import { type Selectors } from '../selectors';
import { ViewTransitionRef } from '../viewTransition';
import { PropertyTypes } from './properties';
import {
  AbstractProps,
  ResponsiveProp,
  ResponsivePropValue,
  ThemeProps,
} from './props';
import { ArrayScale, MapScale } from './scales';
import { CSSObject } from './shared';
import { BaseTheme, ScaleTokenRef, Theme, TokenScales } from './theme';
import { Arg } from './utils';

export interface BaseProperty {
  property: keyof PropertyTypes;
  properties?: readonly (keyof PropertyTypes)[];
}

export interface Prop extends BaseProperty {
  kind?: never;
  scale?: string | MapScale | ArrayScale;
  negative?: boolean;
  strict?: boolean;
  currentVar?: string;
  transform?: (
    val: string | number,
    prop?: string,
    props?: AbstractProps
  ) => string | number;
}

export interface DeclarationProp {
  kind: 'declarations';
  scale: DeclarationScaleName;
  members: readonly (keyof PropertyTypes)[];
  property?: never;
  properties?: never;
  transform?: never;
  negative?: never;
  strict?: never;
  currentVar?: never;
}

export type SystemProp = Prop | DeclarationProp;

type DeclarationScalesOf<T> = T extends {
  __declarationScales: infer Scales;
}
  ? Scales
  : {};

type DeclarationScaleName =
  | Extract<keyof DeclarationScalesOf<Theme>, string>
  | (string & {});

export type DeclarationKey<Config extends DeclarationProp> =
  Config['scale'] extends keyof DeclarationScalesOf<Theme>
    ? keyof DeclarationScalesOf<Theme>[Config['scale']]
    : string | number;

export interface CustomPropConfig extends Prop {
  transform?: (
    val: string | number,
    prop?: string,
    props?: AbstractProps
  ) => string | number;
}

export interface AbstractParser {
  (props: AbstractProps, orderProps?: boolean): CSSObject;
  propNames: string[];
  config: Record<string, Prop>;
}

type IsEmpty<T> = [] extends T ? true : false | {} extends T ? true : false;

type StrictOrEmpty<
  Config extends SystemProp,
  ScaleT,
> = Config['strict'] extends false ? true : IsEmpty<ScaleT>;

type NegateKeys<T> = T extends number
  ? T extends 0
    ? never
    : `-${T}` extends `${infer N extends number}`
      ? N
      : never
  : never;

type IncludesTrue<T> = T extends true ? true : never;

type ExcludedValues<IncludeGlobals> = IncludeGlobals extends true
  ? never
  : object | any[];

export type PropertyValues<
  Property extends SystemProp,
  IncludeGlobals = false,
> = [IncludesTrue<IncludeGlobals>] extends [never]
  ? Exclude<
      PropertyTypes<never>[Property['property'] & string],
      ExcludedValues<IncludeGlobals>
    >
  : Exclude<
      PropertyTypes<(string & {}) | number>[Property['property'] & string],
      ExcludedValues<IncludeGlobals>
    >;

type NegativeOf<
  Config extends SystemProp,
  Keys,
> = Config['negative'] extends true ? NegateKeys<Extract<Keys, number>> : never;

type StrictAdmissions<
  Config extends SystemProp,
  Strict,
  ScaleName,
  Keys,
> = Strict extends true
  ? never
  :
      | (Config['property'] extends ZeroLengthProperty ? '0' | 0 : never)
      | (ScaleName extends string
          ? `{${ScaleName}.${Extract<Keys, string | number>}}`
          : never);

export type ScaleValue<
  Config extends SystemProp,
  T extends BaseTheme,
> = Config['scale'] extends keyof TokenScales<T>
  ?
      | keyof TokenScales<T>[Config['scale']]
      | NegativeOf<Config, keyof TokenScales<T>[Config['scale']]>
      | PropertyValues<
          Config,
          StrictOrEmpty<Config, TokenScales<T>[Config['scale']]>
        >
      | StrictAdmissions<
          Config,
          StrictOrEmpty<Config, TokenScales<T>[Config['scale']]>,
          Config['scale'],
          keyof TokenScales<T>[Config['scale']]
        >
  : Config['scale'] extends MapScale
    ?
        | keyof Config['scale']
        | NegativeOf<Config, keyof Config['scale']>
        | PropertyValues<Config, StrictOrEmpty<Config, Config['scale']>>
        | StrictAdmissions<
            Config,
            StrictOrEmpty<Config, Config['scale']>,
            never,
            never
          >
    : Config['scale'] extends ArrayScale
      ?
          | Config['scale'][number]
          | PropertyValues<Config, StrictOrEmpty<Config, Config['scale']>>
          | StrictAdmissions<
              Config,
              StrictOrEmpty<Config, Config['scale']>,
              never,
              never
            >
      : PropertyValues<Config, true>;

export type Scale<Config extends SystemProp, T extends BaseTheme> = [
  Config,
] extends [DeclarationProp]
  ? ResponsiveProp<DeclarationKey<Extract<Config, DeclarationProp>>>
  : ResponsiveProp<ScaleValue<Config, T>>;

export type ParserProps<
  Config extends Record<string, SystemProp>,
  T extends BaseTheme,
> = ThemeProps<
  {
    [P in keyof Config]?: Scale<Config[P], T>;
  },
  T
>;

export interface Parser<
  Config extends Record<string, SystemProp>,
  T extends BaseTheme,
> {
  (props: ParserProps<Config, T>, orderProps?: boolean): CSSObject;
  propNames: Extract<keyof Config, string>[];
  config: Config;
}

export type SystemProps<
  P extends AbstractParser,
  SafeProps = Omit<Arg<P>, 'theme'>,
> = {
  [K in keyof SafeProps]: SafeProps[K];
};

type ColorOpacityRef<Config extends SystemProp> =
  Config['scale'] extends 'colors'
    ? 'colors' extends keyof TokenScales<Theme>
      ? `{colors.${keyof TokenScales<Theme>[Config['scale'] & keyof TokenScales<Theme>] & string}/${number}}`
      : never
    : never;

export type ContainerUnitValue =
  | `${number}cqw`
  | `${number}cqi`
  | `${number}cqh`
  | `${number}cqb`
  | `${number}cqmin`
  | `${number}cqmax`;

type CalcTokenValue<Config extends SystemProp> =
  Config['scale'] extends keyof TokenScales<Theme>
    ? `calc(${ScaleTokenRef<keyof TokenScales<Theme> & string>})`
    : never;

export type ThemedScaleValue<Config extends SystemProp> =
  Config['scale'] extends keyof TokenScales<Theme>
    ?
        | keyof TokenScales<Theme>[Config['scale']]
        | NegativeOf<Config, keyof TokenScales<Theme>[Config['scale']]>
        | PropertyValues<
            Config,
            StrictOrEmpty<Config, TokenScales<Theme>[Config['scale']]>
          >
        | StrictAdmissions<
            Config,
            StrictOrEmpty<Config, TokenScales<Theme>[Config['scale']]>,
            Config['scale'],
            keyof TokenScales<Theme>[Config['scale']]
          >
        | ColorOpacityRef<Config>
        | ContainerUnitValue
    : Config['scale'] extends MapScale
      ?
          | keyof Config['scale']
          | NegativeOf<Config, keyof Config['scale']>
          | PropertyValues<Config, StrictOrEmpty<Config, Config['scale']>>
          | StrictAdmissions<
              Config,
              StrictOrEmpty<Config, Config['scale']>,
              never,
              never
            >
          | ContainerUnitValue
      : Config['scale'] extends ArrayScale
        ?
            | Config['scale'][number]
            | PropertyValues<Config, StrictOrEmpty<Config, Config['scale']>>
            | StrictAdmissions<
                Config,
                StrictOrEmpty<Config, Config['scale']>,
                never,
                never
              >
        : PropertyValues<Config, true>;

export type ThemedScale<Config extends SystemProp> = [Config] extends [
  DeclarationProp,
]
  ? ResponsiveProp<DeclarationKey<Extract<Config, DeclarationProp>>>
  : ResponsiveProp<ThemedScaleValue<Config>>;

type ThemedStyleScale<Config extends SystemProp> = [Config] extends [
  DeclarationProp,
]
  ? ResponsiveProp<DeclarationKey<Extract<Config, DeclarationProp>>>
  : ResponsiveProp<ThemedScaleValue<Config> | CalcTokenValue<Config>>;

export type ThemedPropValue<Config extends SystemProp> = [Config] extends [
  DeclarationProp,
]
  ? ResponsivePropValue<DeclarationKey<Extract<Config, DeclarationProp>>>
  : ResponsivePropValue<ThemedScaleValue<Config>>;

type RawSelectorKey = `${string}&${string}`;

type PublishedAliasKeys =
  | Extract<keyof Conditions, `_${string}`>
  | Extract<keyof Selectors, `_${string}`>;

type KnownUnderscoreKey = [PublishedAliasKeys] extends [never]
  ? `_${string}`
  : BuiltInSelectorAlias | BuiltInConditionAlias | PublishedAliasKeys;

type Important<Value> = Value extends string
  ? `${Value} !important` | `${Value}!`
  : never;

interface ArtifactRefProps {
  animationName: KeyframeRef<string>;
  positionTryFallbacks: PositionTryRef<string>;
  viewTransitionClass: ViewTransitionRef<string>;
}

type PassThroughProp<K extends keyof PropertyTypes> =
  K extends keyof ArtifactRefProps
    ? ResponsiveProp<
        | ArtifactRefProps[K]
        | PropertyTypes[K]
        | Important<PropertyTypes<never>[K]>
      >
    : ResponsiveProp<PropertyTypes[K] | Important<PropertyTypes<never>[K]>>;

type UnderscoreBlockMembers<Config extends Record<string, SystemProp>> = {
  [K in KnownUnderscoreKey]?: ThemedBlockBody<Config>;
};

type ThemedBlockBody<Config extends Record<string, SystemProp>> = {
  [K in Exclude<keyof PropertyTypes, keyof Config>]?: PassThroughProp<K>;
} & {
  [P in keyof Config]?: ThemedStyleScale<Config[P]>;
} & {
  [K in RawSelectorKey | RawAtRuleKey]?: ThemedBlockBody<Config>;
} & UnderscoreBlockMembers<Config>;

export type ThemedCSSProps<Props, Config extends Record<string, SystemProp>> = {
  [K in keyof Props]?: K extends keyof Config
    ? ThemedStyleScale<Config[K]>
    : K extends RawSelectorKey
      ? ThemedBlockBody<Config>
      : K extends RawAtRuleKey
        ? ThemedBlockBody<Config>
        : K extends KnownUnderscoreKey
          ? ThemedBlockBody<Config>
          : K extends keyof PropertyTypes
            ? PassThroughProp<K>
            : K extends `_${string}`
              ? UnknownConditionAlias<K & string>
              : K extends `@${string}`
                ? UnknownAtRule<K & string>
                : Omit<PropertyTypes, keyof Config> & {
                    [P in keyof Config]?: ThemedStyleScale<Config[P]>;
                  };
};

export type ThemedCSSPropMap<
  Props,
  Config extends Record<string, SystemProp>,
> = {
  [K in keyof Props]?: ThemedCSSProps<Props[K], Config>;
};

export type ThemedCSSInputProps<
  Props,
  Config extends Record<string, SystemProp>,
> = {
  [K in keyof Props]?: K extends keyof Config
    ? NoInfer<ThemedStyleScale<Config[K]>>
    : K extends RawSelectorKey
      ? ThemedBlockBody<Config>
      : K extends RawAtRuleKey
        ? ThemedBlockBody<Config>
        : K extends KnownUnderscoreKey
          ? ThemedBlockBody<Config>
          : K extends keyof PropertyTypes
            ? NoInfer<PassThroughProp<K>>
            : K extends `_${string}`
              ? UnknownConditionAlias<K & string>
              : K extends `@${string}`
                ? UnknownAtRule<K & string>
                : Omit<PropertyTypes, keyof Config> & {
                    [P in keyof Config]?: ThemedStyleScale<Config[P]>;
                  };
};

export type ThemedCSSInputPropMap<
  Props,
  Config extends Record<string, SystemProp>,
> = {
  [K in keyof Props]?: ThemedCSSInputProps<Props[K], Config>;
};

export type VariantKeyOf<K> =
  | K
  | (K extends `${infer B extends boolean}` ? B : never);

export type ThemedVariantOptions<
  PropName,
  Default,
  Base,
  Props,
  Config extends Record<string, SystemProp>,
> = {
  prop?: PropName | undefined;
  defaultVariant?: Default | undefined;
  base?: ThemedCSSProps<Base, Config>;
  variants: ThemedCSSPropMap<Props, Config>;
};

export type ThemedVariantModel<
  Options,
  Base,
  Props,
  Config extends Record<string, SystemProp>,
> = {
  [K in keyof Options]: K extends 'base'
    ? ThemedCSSProps<Base, Config>
    : K extends 'variants'
      ? ThemedCSSPropMap<Props, Config>
      : Options[K];
};

export interface VariantConfig {
  prop?: string | undefined;
  defaultVariant?: string | undefined;
  base?: CSSProps<AbstractProps, SystemProps<AbstractParser>>;
  variants: CSSPropMap<AbstractProps, SystemProps<AbstractParser>>;
}

export interface CompoundEntry {
  condition: Record<string, string>;
  styles: CSSProps<AbstractProps, SystemProps<AbstractParser>>;
}

export type CSSPropMap<Props, System> = {
  [K in keyof Props]?: CSSProps<Props[K], System>;
};

export type CSSProps<Props, System> = {
  [K in keyof Props]?: K extends keyof System
    ? System[K]
    : K extends keyof PropertyTypes
      ? PropertyTypes[K]
      : Omit<PropertyTypes, keyof System> & Omit<System, 'theme'>;
};

export type BuiltInSelectorAlias =
  | '_link'
  | '_visited'
  | '_hover'
  | '_focus'
  | '_focusVisible'
  | '_focusWithin'
  | '_active'
  | '_target'
  | '_enabled'
  | '_disabled'
  | '_checked'
  | '_invalid'
  | '_required'
  | '_readOnly'
  | '_expanded'
  | '_selected'
  | '_pressed'
  | '_before'
  | '_after'
  | '_placeholder'
  | '_selection'
  | '_first'
  | '_last'
  | '_even'
  | '_odd'
  | '_empty';

export type BuiltInConditionAlias =
  | '_motionReduce'
  | '_motionSafe'
  | '_print'
  | '_portrait'
  | '_landscape'
  | '_moreContrast'
  | '_lessContrast'
  | '_osDark'
  | '_osLight';

export type SelectorAliasProps<GroupPropValues> = {
  [K in BuiltInSelectorAlias | Extract<keyof Selectors, `_${string}`>]?:
    | Partial<GroupPropValues>
    | undefined;
};
