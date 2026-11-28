export type ConditionKind =
  | 'media'
  | 'container'
  | 'supports'
  | 'scope'
  | 'starting-style';

export interface Conditions {}

export declare const CONDS_BRAND: unique symbol;
export declare const SELS_BRAND: unique symbol;

export interface RegistryBrand<
  C extends string = never,
  S extends string = never,
> {
  readonly [CONDS_BRAND]?: C;
  readonly [SELS_BRAND]?: S;
}

export type ConditionsOf<Sys> =
  Sys extends RegistryBrand<infer C, string>
    ? string extends C
      ? never
      : C
    : never;

export type SelectorsOf<Sys> =
  Sys extends RegistryBrand<string, infer S>
    ? string extends S
      ? never
      : S
    : never;

export interface UnknownConditionAlias<K extends string> {
  readonly __unknownConditionAlias: K;
  readonly hint: `"${K}" is not a registered condition or selector alias. Register it with .addConditions() / .addSelectors(), or use a raw "&…" selector or "@media|@container|@supports|@scope (…)" or "@starting-style" key.`;
}

export interface UnknownAtRule<K extends string> {
  readonly __unknownAtRule: K;
  readonly hint: `"${K}" is not a valid at-rule block key. At-rule keys must begin with "@media ", "@container ", "@supports " or "@scope " followed by a parenthesized/feature tail, or be "@starting-style".`;
}

export interface ReservedBySelectorRegistry<K extends string> {
  readonly __reservedBySelectorRegistry: K;
  readonly hint: `"${K}" is already a selector alias — condition and selector alias names must be disjoint. Rename this condition alias, or redefine the selector with .addSelectors().`;
}

export interface ReservedByConditionRegistry<K extends string> {
  readonly __reservedByConditionRegistry: K;
  readonly hint: `"${K}" is already a condition alias — condition and selector alias names must be disjoint. Rename this selector alias, or redefine the condition with .addConditions().`;
}

export interface UnprefixedConditionAlias<K extends string> {
  readonly __unprefixedConditionAlias: K;
  readonly hint: `"${K}" is not a condition alias name — alias names start with "_". Rename it to "_${K}".`;
}

export interface UnprefixedSelectorAlias<K extends string> {
  readonly __unprefixedSelectorAlias: K;
  readonly hint: `"${K}" is not a selector alias name — alias names start with "_". Rename it to "_${K}".`;
}

export type NarrowedAliases<U extends string> = `_${string}` extends U
  ? never
  : U;

export type RawAtRuleKey =
  | `@media ${string}`
  | `@container ${string}`
  | `@supports ${string}`
  | '@scope'
  | `@scope ${string}`
  | '@starting-style';

export type AtRuleValue =
  | `@media${string}`
  | `@container${string}`
  | `@supports${string}`
  | '@scope'
  | `@scope ${string}`
  | `@scope(${string}`
  | '@starting-style';

export interface ConditionAlias {
  value: string;
  order: number;
  kind: ConditionKind;
}

export type ConditionAliasMap = Record<string, ConditionAlias>;

export const BUILT_IN_CONDITIONS: ConditionAliasMap = {
  _motionReduce: {
    value: '@media (prefers-reduced-motion: reduce)',
    order: 300,
    kind: 'media',
  },
  _motionSafe: {
    value: '@media (prefers-reduced-motion: no-preference)',
    order: 310,
    kind: 'media',
  },
  _print: { value: '@media print', order: 320, kind: 'media' },
  _portrait: {
    value: '@media (orientation: portrait)',
    order: 330,
    kind: 'media',
  },
  _landscape: {
    value: '@media (orientation: landscape)',
    order: 340,
    kind: 'media',
  },
  _moreContrast: {
    value: '@media (prefers-contrast: more)',
    order: 350,
    kind: 'media',
  },
  _lessContrast: {
    value: '@media (prefers-contrast: less)',
    order: 360,
    kind: 'media',
  },
  _osDark: {
    value: '@media (prefers-color-scheme: dark)',
    order: 370,
    kind: 'media',
  },
  _osLight: {
    value: '@media (prefers-color-scheme: light)',
    order: 380,
    kind: 'media',
  },
};

const CONDITION_PREFIXES: readonly [string, ConditionKind][] = [
  ['@media', 'media'],
  ['@container', 'container'],
  ['@supports', 'supports'],
];

export function inferConditionKind(value: string): ConditionKind {
  if (value === '@starting-style') return 'starting-style';
  if (/^@scope(?:$|[\s(])/.test(value)) return 'scope';
  for (const [prefix, kind] of CONDITION_PREFIXES) {
    if (value.startsWith(prefix)) {
      return kind;
    }
  }
  throw new Error(
    `addConditions: value "${value}" must begin with @media, @container, @supports or @scope, or be @starting-style`
  );
}

export function mergeConditions(
  base: ConditionAliasMap,
  custom: Record<string, string>,
  reservedSelectorNames: ReadonlySet<string> = new Set<string>()
): ConditionAliasMap {
  const merged = { ...base };
  let nextOrder =
    Math.max(490, ...Object.values(merged).map((c) => c.order)) + 10;

  for (const [key, value] of Object.entries(custom)) {
    if (reservedSelectorNames.has(key)) {
      throw new Error(
        `addConditions: alias "${key}" is already registered in the selector ` +
          `alias registry — condition and selector alias names must be ` +
          `disjoint (rename the condition alias or the selector alias).`
      );
    }
    const kind = inferConditionKind(value);
    if (key in merged) {
      merged[key] = { value, order: merged[key].order, kind };
    } else {
      merged[key] = { value, order: nextOrder, kind };
      nextOrder += 10;
    }
  }

  return merged;
}

export function getSortedConditionKeys(map: ConditionAliasMap): string[] {
  return Object.keys(map).sort((a, b) => map[a].order - map[b].order);
}

export function serializeConditionMap(
  map: ConditionAliasMap
): Record<string, ConditionAlias> {
  const conditions: Record<string, ConditionAlias> = {};
  for (const key of getSortedConditionKeys(map)) {
    conditions[key] = map[key];
  }
  return conditions;
}
