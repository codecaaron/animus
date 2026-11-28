import { componentValues, isSpace, someValue, tokenize } from './css-tokens.js';

import type { ComponentValue } from './css-tokens.js';

type Block = Extract<ComponentValue, { kind: 'block' }>;

const asciiLower = (text: string) =>
  text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

const parse = (text: string) => componentValues(tokenize(text));

function functionName(value: ComponentValue | undefined): string | undefined {
  if (value?.kind !== 'block') return undefined;
  if (value.open.type === 'function') return asciiLower(value.open.value);
  return value.open.type === '(' ? '' : undefined;
}

const SUBSTITUTIONS = new Set(['var', 'env', 'attr']);

export function substitutesValue(value: string): boolean {
  return someValue(parse(value), (component) =>
    SUBSTITUTIONS.has(functionName(component) ?? '')
  );
}

const CONTEXT_UNITS = new Set([
  'em',
  'rem',
  'ex',
  'rex',
  'cap',
  'rcap',
  'ch',
  'rch',
  'ic',
  'ric',
  'lh',
  'rlh',
  'cqw',
  'cqh',
  'cqi',
  'cqb',
  'cqmin',
  'cqmax',
]);

export function dependsOnContext(value: string): boolean {
  return someValue(
    parse(value),
    (component) =>
      component.kind === 'token' &&
      component.token.type === 'dimension' &&
      CONTEXT_UNITS.has(asciiLower(component.token.value))
  );
}

interface Computed {
  type: 'number' | 'length' | 'angle' | 'time' | 'resolution';
  value: number;
}

const ABSOLUTE_UNITS = new Map<string, [Computed['type'], number]>([
  ['px', ['length', 1]],
  ['cm', ['length', 96 / 2.54]],
  ['mm', ['length', 96 / 25.4]],
  ['q', ['length', 96 / 101.6]],
  ['in', ['length', 96]],
  ['pt', ['length', 4 / 3]],
  ['pc', ['length', 16]],
  ['deg', ['angle', 1]],
  ['grad', ['angle', 0.9]],
  ['rad', ['angle', 180 / Math.PI]],
  ['turn', ['angle', 360]],
  ['s', ['time', 1]],
  ['ms', ['time', 0.001]],
  ['dppx', ['resolution', 1]],
  ['x', ['resolution', 1]],
  ['dpi', ['resolution', 1 / 96]],
  ['dpcm', ['resolution', 2.54 / 96]],
]);

const CANONICAL_UNITS = {
  number: '',
  length: 'px',
  angle: 'deg',
  time: 's',
  resolution: 'dppx',
} satisfies Record<Computed['type'], string>;

const MATH_FUNCTIONS = new Set(['calc', 'min', 'max', 'clamp']);

interface Invalid {
  invalid: string;
}

type Evaluated = Computed | Invalid | undefined;

type Calculation =
  | { op: string; left: Calculation; right: Calculation }
  | { value: ComponentValue };

const operatorOf = (value: ComponentValue | undefined) =>
  value?.kind === 'token' &&
  value.token.type === 'delim' &&
  '+-*/'.includes(value.token.value)
    ? value.token.value
    : undefined;

function readCalculation(values: ComponentValue[]): Calculation | Invalid {
  let start = 0;
  let end = values.length;
  while (start < end && isSpace(values[start])) start += 1;
  while (end > start && isSpace(values[end - 1])) end -= 1;
  if (start === end) return { invalid: 'a calculation needs a value' };
  let at = start;
  const skipSpace = () => {
    while (at < end && isSpace(values[at])) at += 1;
  };
  const operand = (): Calculation | Invalid => {
    skipSpace();
    const value = values[at];
    if (at >= end || operatorOf(value) !== undefined) {
      return { invalid: 'an operator needs a value on each side' };
    }
    at += 1;
    return { value };
  };
  const product = (): Calculation | Invalid => {
    let left = operand();
    while (!('invalid' in left)) {
      const before = at;
      skipSpace();
      const op = operatorOf(values[at]);
      if (op !== '*' && op !== '/') {
        at = before;
        return left;
      }
      at += 1;
      const right = operand();
      if ('invalid' in right) return right;
      left = { op, left, right };
    }
    return left;
  };
  let sum = product();
  while (!('invalid' in sum) && at < end) {
    const spaced = isSpace(values[at]);
    skipSpace();
    const op = operatorOf(values[at]);
    if (op !== '+' && op !== '-') {
      return { invalid: 'two values need an operator between them' };
    }
    if (at + 1 >= end) {
      return { invalid: 'an operator needs a value on each side' };
    }
    if (!spaced || !isSpace(values[at + 1])) {
      return { invalid: '"+" and "-" need whitespace on both sides' };
    }
    at += 1;
    const right = product();
    if ('invalid' in right) return right;
    sum = { op, left: sum, right };
  }
  return sum;
}

function combine(op: string, left: Evaluated, right: Evaluated): Evaluated {
  if (left !== undefined && 'invalid' in left) return left;
  if (right !== undefined && 'invalid' in right) return right;
  if (left === undefined || right === undefined) return undefined;
  if (op === '+' || op === '-') {
    if (left.type !== right.type) return undefined;
    return {
      type: left.type,
      value: op === '+' ? left.value + right.value : left.value - right.value,
    };
  }
  if (op === '*') {
    if (left.type !== 'number' && right.type !== 'number') return undefined;
    return {
      type: left.type === 'number' ? right.type : left.type,
      value: left.value * right.value,
    };
  }
  if (right.type === 'number') {
    return { type: left.type, value: left.value / right.value };
  }
  return right.type === left.type
    ? { type: 'number', value: left.value / right.value }
    : undefined;
}

const CONSTANTS = new Map([
  ['e', Math.E],
  ['pi', Math.PI],
  ['infinity', Infinity],
  ['-infinity', -Infinity],
  ['nan', NaN],
]);

function evaluate(node: Calculation): Evaluated {
  if ('op' in node) {
    return combine(node.op, evaluate(node.left), evaluate(node.right));
  }
  const { value } = node;
  if (value.kind === 'block') return mathFunction(value);
  const { token } = value;
  if (token.type === 'number') return { type: 'number', value: token.number };
  if (token.type === 'dimension') {
    const unit = ABSOLUTE_UNITS.get(asciiLower(token.value));
    return unit && { type: unit[0], value: token.number * unit[1] };
  }
  const constant =
    token.type === 'ident' ? CONSTANTS.get(asciiLower(token.value)) : undefined;
  return constant === undefined
    ? undefined
    : { type: 'number', value: constant };
}

function mathFunction(value: Block): Evaluated {
  const name = functionName(value);
  if (name === undefined || (name !== '' && !MATH_FUNCTIONS.has(name))) {
    return undefined;
  }
  const parts: ComponentValue[][] = [[]];
  for (const arg of value.children) {
    if (arg.kind === 'token' && arg.token.type === ',') parts.push([]);
    else parts[parts.length - 1].push(arg);
  }
  if ((name === '' || name === 'calc') && parts.length > 1) {
    return {
      invalid: 'commas separate only the arguments of min(), max() and clamp()',
    };
  }
  const args: Computed[] = [];
  let unsupported = false;
  for (const part of parts) {
    const calculation = readCalculation(part);
    if ('invalid' in calculation) return calculation;
    const computed = evaluate(calculation);
    if (computed !== undefined && 'invalid' in computed) return computed;
    if (computed === undefined) unsupported = true;
    else args.push(computed);
  }
  if (unsupported) return undefined;
  if (name === '' || name === 'calc') return args[0];
  const type = args[0].type;
  if (args.some((arg) => arg.type !== type)) return undefined;
  const values = args.map((arg) => arg.value);
  if (name === 'min') return { type, value: Math.min(...values) };
  if (name === 'max') return { type, value: Math.max(...values) };
  if (values.length !== 3) return undefined;
  const [low, middle, high] = values;
  return { type, value: Math.max(low, Math.min(middle, high)) };
}

const ACCEPTING_SYNTAX_TYPES = new Map<string, Computed['type']>([
  ['number', 'number'],
  ['integer', 'number'],
  ['length', 'length'],
  ['length-percentage', 'length'],
  ['angle', 'angle'],
  ['time', 'time'],
  ['resolution', 'resolution'],
]);

export type FoldedInitialValue =
  | { kind: 'folded'; text: string }
  | { kind: 'rejected'; text: string; type: Computed['type'] }
  | { kind: 'invalid'; reason: string }
  | { kind: 'not-finite' };

export function foldInitialValue(
  syntax: string,
  initialValue: string
): FoldedInitialValue | undefined {
  if (syntax.trim() === '*') return undefined;
  const values = parse(initialValue).filter((value) => !isSpace(value));
  const only = values.length === 1 ? values[0] : undefined;
  if (only?.kind !== 'block' || !MATH_FUNCTIONS.has(functionName(only) ?? '')) {
    return undefined;
  }
  const computed = mathFunction(only);
  if (computed === undefined) return undefined;
  if ('invalid' in computed)
    return { kind: 'invalid', reason: computed.invalid };
  if (!Number.isFinite(computed.value)) return { kind: 'not-finite' };
  for (const component of syntax.split('|')) {
    const type = /<([a-z-]+)>/.exec(component)?.[1];
    if (
      type === undefined ||
      ACCEPTING_SYNTAX_TYPES.get(type) !== computed.type
    ) {
      continue;
    }
    return {
      kind: 'folded',
      text:
        type === 'integer'
          ? BigInt(Math.round(computed.value)).toString()
          : written(computed),
    };
  }
  return { kind: 'rejected', text: written(computed), type: computed.type };
}

function written(computed: Computed): string {
  const number = Number(computed.value.toPrecision(12));
  return `${number}${CANONICAL_UNITS[computed.type]}`;
}
