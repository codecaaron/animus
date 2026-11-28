import type { ContractRuleEntry, VariantKeyOf } from '@animus-ui/core';
import type {
  ContractTagMatches,
  ContractValues,
  StripIndex,
  VariantOptionMap,
} from '@animus-ui/core/binding';

type AttrValue<Native, A extends string> = A extends keyof Native
  ? Exclude<Native[A], undefined>
  : string;

type RuleAttrs<Rule> = Rule extends {
  readonly require: { readonly attrs: readonly (infer A extends string)[] };
}
  ? A
  : never;

type RuleAnyAttr<Rule> = Rule extends {
  readonly require: { readonly anyAttr: readonly (infer G extends string)[] };
}
  ? G
  : never;

type RuleStates<Rule> = Rule extends {
  readonly dischargedByState: readonly (infer S extends string)[];
}
  ? S
  : never;

type RequireAll<A extends string, Native> = [A] extends [never]
  ? unknown
  : { [K in A]: AttrValue<Native, K> };

type RequireOne<G extends string, Native> = [G] extends [never]
  ? unknown
  : G extends string
    ? { [K in G]: AttrValue<Native, K> }
    : never;

type SetState<S extends string> = S extends string ? { [K in S]: true } : never;

type RuleDischarge<Rule, Native> = [
  RuleAttrs<Rule> | RuleAnyAttr<Rule>,
] extends [never]
  ? unknown
  :
      | (RequireAll<RuleAttrs<Rule>, Native> &
          RequireOne<RuleAnyAttr<Rule>, Native>)
      | SetState<RuleStates<Rule>>;

type RuleWhen<Rule> = Rule extends { readonly when: infer When } ? When : {};

type Expected<When, K extends keyof When> = ContractValues<
  Exclude<When[K], undefined>
>;

type ConditionKeys<When> = {
  [K in keyof When]-?: [Expected<When, K>] extends [never] ? never : K;
}[keyof When] &
  string;

type DefaultOf<V, K> = K extends keyof StripIndex<V>
  ? StripIndex<V>[K] extends { defaultVariant?: infer D }
    ? VariantKeyOf<Exclude<D, undefined>>
    : never
  : never;

type DefaultMatches<V, When, K extends keyof When> = [
  Extract<DefaultOf<V, K>, Expected<When, K>>,
] extends [never]
  ? false
  : true;

type Matching<V, When, Keys extends keyof When & string> = {
  [K in Keys as DefaultMatches<V, When, K> extends true ? never : K]: Expected<
    When,
    K
  >;
} & {
  [K in Keys as DefaultMatches<V, When, K> extends true ? K : never]?:
    | Expected<When, K>
    | undefined;
};

type Unmatched<V, When, K extends keyof When & string> =
  DefaultMatches<V, When, K> extends true
    ? {
        [P in K]: Exclude<
          VariantOptionMap<V>[P & keyof VariantOptionMap<V>],
          Expected<When, K>
        >;
      }
    : {
        [P in K]?:
          | Exclude<
              VariantOptionMap<V>[P & keyof VariantOptionMap<V>],
              Expected<When, K>
            >
          | undefined;
      };

type Conditioned<V, When, Discharge> = [ConditionKeys<When>] extends [never]
  ? Discharge
  :
      | (Matching<V, When, ConditionKeys<When>> & Discharge)
      | {
          [K in ConditionKeys<When>]: Unmatched<V, When, K>;
        }[ConditionKeys<When>];

type RuleProps<Rule, Tag extends string, V, Native> =
  ContractTagMatches<
    Tag,
    Rule extends { readonly whenTag: infer WhenTag } ? WhenTag : undefined
  > extends true
    ? RuleDischarge<Rule, Native> extends infer Discharge
      ? unknown extends Discharge
        ? unknown
        : Conditioned<V, RuleWhen<Rule>, Discharge>
      : never
    : unknown;

export type ContractProps<
  C extends readonly ContractRuleEntry[],
  Tag extends string,
  V,
  Native,
> = C extends readonly [
  infer Rule,
  ...infer Rest extends readonly ContractRuleEntry[],
]
  ? RuleProps<Rule, Tag, V, Native> & ContractProps<Rest, Tag, V, Native>
  : unknown;
