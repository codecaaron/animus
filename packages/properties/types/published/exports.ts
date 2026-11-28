import {
  blockEnd,
  componentValues,
  decodedIdentifier,
  dependsOnContext,
  foldInitialValue,
  identifierAt,
  importantPriority,
  isSpace,
  isUnitlessProperty,
  isZeroLengthProperty,
  segmentEnd,
  SHORTHAND_PROPERTIES,
  someValue,
  substitutesValue,
  tokenize,
  UNITLESS_PROPERTIES,
  variableReads,
  ZERO_LENGTH_PROPERTIES,
} from '@animus-ui/properties';

import type {
  Assert,
  Equal,
  IsAny,
  IsOpenString,
} from '../../../react/types/published/guards';
import type {
  ComponentValue,
  CssToken,
  FoldedInitialValue,
  ImportantPriority,
  ImportantSpelling,
  VariableRead,
  ZeroLengthProperty,
} from '@animus-ui/properties';

const tokens = tokenize('color: red');
const values = componentValues(tokens);
const reads = variableReads(values);
const priority = importantPriority('red !important');
const folded = foldInitialValue('<length>', '4px');
const identifier = identifierAt('--a', 0);

type Shorthand = (typeof SHORTHAND_PROPERTIES)[number];
type Block = Extract<ComponentValue, { kind: 'block' }>;
type Leaf = Extract<ComponentValue, { kind: 'token' }>;

export type _Tables = [
  Assert<Equal<IsOpenString<Shorthand>, false>>,
  Assert<
    Equal<Extract<Shorthand, 'margin' | 'gridArea'>, 'margin' | 'gridArea'>
  >,
  Assert<Equal<Extract<Shorthand, 'marginTop'>, never>>,
  Assert<
    Equal<
      typeof SHORTHAND_PROPERTIES extends readonly string[] ? true : false,
      true
    >
  >,
  Assert<Equal<ZeroLengthProperty, (typeof ZERO_LENGTH_PROPERTIES)[number]>>,
  Assert<Equal<IsOpenString<ZeroLengthProperty>, false>>,
  Assert<
    Equal<Extract<ZeroLengthProperty, 'padding' | 'gap'>, 'padding' | 'gap'>
  >,
  Assert<Equal<Extract<ZeroLengthProperty, 'opacity' | 'lineHeight'>, never>>,
  Assert<Equal<typeof UNITLESS_PROPERTIES, Set<string>>>,
  Assert<Equal<ReturnType<typeof isUnitlessProperty>, boolean>>,
  Assert<Equal<Parameters<typeof isZeroLengthProperty>, [property: string]>>,
];

export type _Tokens = [
  Assert<Equal<typeof tokens, CssToken[]>>,
  Assert<Equal<IsAny<CssToken>, false>>,
  Assert<Equal<keyof CssToken, 'type' | 'start' | 'end' | 'value' | 'number'>>,
  Assert<Equal<IsOpenString<CssToken['type']>, false>>,
  Assert<
    Equal<
      Extract<CssToken['type'], 'ident' | 'function' | 'dimension' | '{'>,
      'ident' | 'function' | 'dimension' | '{'
    >
  >,
  Assert<Equal<CssToken['number'], number>>,
  Assert<Equal<typeof values, ComponentValue[]>>,
  Assert<Equal<ComponentValue['kind'], 'block' | 'token'>>,
  Assert<Equal<Block['children'], ComponentValue[]>>,
  Assert<Equal<Block['close'], CssToken | undefined>>,
  Assert<Equal<Leaf['token'], CssToken>>,
  Assert<Equal<typeof reads, VariableRead[]>>,
  Assert<
    Equal<
      VariableRead['fallback'],
      { start: number; first: number; end: number } | undefined
    >
  >,
  Assert<Equal<typeof priority, ImportantPriority | undefined>>,
  Assert<
    Equal<ImportantPriority, { spelling: ImportantSpelling; end: number }>
  >,
  Assert<Equal<ImportantSpelling, 'important' | 'shorthand'>>,
  Assert<Equal<typeof identifier, { name: string; end: number } | undefined>>,
  Assert<Equal<ReturnType<typeof decodedIdentifier>, string>>,
  Assert<Equal<ReturnType<typeof segmentEnd>, number>>,
  Assert<Equal<ReturnType<typeof blockEnd>, number>>,
  Assert<Equal<ReturnType<typeof isSpace>, boolean>>,
  Assert<Equal<ReturnType<typeof someValue>, boolean>>,
];

export type _Registration = [
  Assert<Equal<typeof folded, FoldedInitialValue | undefined>>,
  Assert<
    Equal<
      FoldedInitialValue['kind'],
      'folded' | 'rejected' | 'invalid' | 'not-finite'
    >
  >,
  Assert<
    Equal<
      Extract<FoldedInitialValue, { kind: 'rejected' }>['type'],
      'number' | 'length' | 'angle' | 'time' | 'resolution'
    >
  >,
  Assert<
    Equal<Extract<FoldedInitialValue, { kind: 'invalid' }>['reason'], string>
  >,
  Assert<Equal<ReturnType<typeof substitutesValue>, boolean>>,
  Assert<Equal<ReturnType<typeof dependsOnContext>, boolean>>,
];

export const accepted = [
  someValue(
    values,
    (value) => value.kind === 'block' && value.children.length > 0
  ),
  isSpace(values[0]),
  isSpace(undefined),
];

// @ts-expect-error
export const tokenizeInput = tokenize(['color: red']);
// @ts-expect-error
export const tokenType: CssToken['type'] = 'comment';
// @ts-expect-error
export const tokenMissingNumber: CssToken = {
  type: 'ident',
  start: 0,
  end: 1,
  value: 'a',
};
// @ts-expect-error
export const valuesInput = componentValues('color: red');
// @ts-expect-error
export const readsInput = variableReads(tokens);
// @ts-expect-error
export const zeroLength: ZeroLengthProperty = 'opacity';
// @ts-expect-error
export const shorthand: Shorthand = 'marginTop';
// @ts-expect-error
export const tableIsReadonly = SHORTHAND_PROPERTIES.push('inset');
// @ts-expect-error
export const spelling: ImportantSpelling = 'bang';
// @ts-expect-error
export const leafChildren = (value: Leaf) => value.children;
// @ts-expect-error
export const foldArity = foldInitialValue('<length>');
// @ts-expect-error
export const foldedText = (value: FoldedInitialValue) => value.text;
