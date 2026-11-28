import type { StripIndex } from './class-props';
import type { VariantKeyOf } from './config';

export interface ContractRequirement {
  readonly attrs?: readonly string[];
  readonly anyAttr?: readonly string[];
}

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
    Record<string, string | boolean | readonly (string | boolean)[] | undefined>
  >;
  readonly whenTag?: string | readonly string[];
  readonly attrs?: Readonly<Record<string, string>>;
  readonly require?: ContractRequirement;
  readonly dischargedByState?: readonly string[];
}

type NoExtraKeys<Value, Allowed> = {
  readonly [K in Exclude<keyof Value, keyof Allowed>]: never;
};

export type ExactContractRule<Rule, VMap> = Rule &
  NoExtraKeys<Rule, ContractRule> &
  (Rule extends { readonly require: infer Requirement }
    ? { readonly require: NoExtraKeys<Requirement, ContractRequirement> }
    : unknown) &
  (Rule extends { readonly when: infer When }
    ? { readonly when: NoExtraKeys<When, VMap> }
    : unknown);

export type VariantOptionMap<V> = {
  [K in keyof StripIndex<V>]: StripIndex<V>[K] extends {
    variants: infer Options;
  }
    ? VariantKeyOf<keyof Options>
    : never;
};

type ContractValue<Value> = Value extends true | 'true'
  ? true | 'true'
  : Value extends false | 'false'
    ? false | 'false'
    : Value extends string
      ? Value
      : never;

export type ContractValues<T> = ContractValue<
  T extends readonly (infer Item)[] ? Item : T
>;

export type ContractTagMatches<BoundTag extends string, WhenTag> = [
  WhenTag,
] extends [undefined]
  ? true
  : string extends BoundTag
    ? true
    : [Extract<BoundTag, ContractValues<WhenTag>>] extends [never]
      ? false
      : true;
