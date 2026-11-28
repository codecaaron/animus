import type {
  DTCGColorSpace,
  DTCGJson,
  DTCGObject,
  DTCGTokenType,
} from './types';

export const ANIMUS_EXTENSION = 'com.github.codecaaron.animus';
export const METADATA_SCALE = '_dtcg';
export const RESOLVER_VERSION = '2025.10';

export type Fail = (message: string) => never;

export function failure(direction: 'fromDTCG' | 'toDTCG', path: string): Fail {
  return (message) => {
    throw new Error(`${direction}: '${path}' ${message}`);
  };
}

export function isRecord(value: DTCGJson): value is DTCGObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface JsonRecord {
  [key: string]: DTCGJson;
}

export function isList(value: DTCGJson): value is readonly DTCGJson[] {
  return Array.isArray(value);
}

export function describe(value: DTCGJson): string {
  return value === undefined ? 'nothing' : JSON.stringify(value);
}

const ALIAS = /^\{([^{}]+)\}$/;

export function animusPath(segments: readonly string[]): string {
  return segments.filter((segment) => segment !== '$root').join('.');
}

export function aliasTarget(value: DTCGJson): string | undefined {
  return typeof value === 'string' ? ALIAS.exec(value)?.[1] : undefined;
}

export const TOKEN_TYPES: ReadonlySet<DTCGTokenType> = new Set([
  'color',
  'dimension',
  'fontFamily',
  'fontWeight',
  'duration',
  'cubicBezier',
  'number',
  'strokeStyle',
  'border',
  'transition',
  'shadow',
  'gradient',
  'typography',
]);

export function isTokenType(value: DTCGJson): value is DTCGTokenType {
  return typeof value === 'string' && TOKEN_TYPES.has(value as DTCGTokenType);
}

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

export function parseNumber(text: string): number | undefined {
  return NUMBER.test(text) ? Number(text) : undefined;
}

function finite(value: DTCGJson): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const COLOR_FUNCTIONS = {
  srgb: 'color',
  'srgb-linear': 'color',
  hsl: 'hsl',
  hwb: 'hwb',
  lab: 'lab',
  lch: 'lch',
  oklab: 'oklab',
  oklch: 'oklch',
  'display-p3': 'color',
  'a98-rgb': 'color',
  'prophoto-rgb': 'color',
  rec2020: 'color',
  'xyz-d65': 'color',
  'xyz-d50': 'color',
} as const satisfies { readonly [Space in DTCGColorSpace]: string };

function isColorSpace(value: DTCGJson): value is DTCGColorSpace {
  return typeof value === 'string' && Object.hasOwn(COLOR_FUNCTIONS, value);
}

const COLOR_KEYS = new Set(['colorSpace', 'components', 'alpha', 'hex']);
const HEX6 = /^#[0-9a-fA-F]{6}$/;

function byte(unit: number): string {
  return Math.round(Math.min(1, Math.max(0, unit)) * 255)
    .toString(16)
    .padStart(2, '0');
}

function exactByte(unit: number): boolean {
  return Math.round(unit * 255) / 255 === unit && unit >= 0 && unit <= 1;
}

function derivedHex(
  space: DTCGColorSpace,
  components: readonly (number | 'none')[]
): string | undefined {
  if (space !== 'srgb') return undefined;
  let hex = '#';
  for (const component of components) {
    if (component === 'none') return undefined;
    hex += byte(component);
  }
  return hex;
}

export interface ImportedColor {
  css: string;
  hex?: string;
}

export function colorToCss(fail: Fail, value: DTCGJson): ImportedColor {
  if (!isRecord(value)) {
    fail(
      `must be a color value { colorSpace, components, alpha?, hex? }, got ${describe(value)}`
    );
  }
  for (const key of Object.keys(value)) {
    if (!COLOR_KEYS.has(key)) fail(`color has an unknown property '${key}'`);
  }
  const { colorSpace, components, alpha, hex } = value;
  if (!isColorSpace(colorSpace)) {
    fail(`color space ${describe(colorSpace)} is not a DTCG color space`);
  }
  if (
    !isList(components) ||
    components.length !== 3 ||
    !components.every((part) => part === 'none' || finite(part))
  ) {
    fail(
      `color components must be three numbers or 'none', got ${describe(components)}`
    );
  }
  const parts = components as readonly (number | 'none')[];
  if (alpha !== undefined && (!finite(alpha) || alpha < 0 || alpha > 1)) {
    fail(`color alpha must be a number from 0 to 1, got ${describe(alpha)}`);
  }
  if (hex !== undefined && (typeof hex !== 'string' || !HEX6.test(hex))) {
    fail(
      `color hex must be a six-digit '#rrggbb' string, got ${describe(hex)}`
    );
  }
  const fallback = derivedHex(colorSpace, parts);
  const extra = hex !== undefined && hex !== fallback ? { hex } : {};
  const numeric = parts.filter(finite);
  if (
    colorSpace === 'srgb' &&
    numeric.length === 3 &&
    numeric.every(exactByte) &&
    (alpha === undefined || exactByte(alpha))
  ) {
    return {
      css: `${fallback}${alpha === undefined ? '' : byte(alpha)}`,
      ...extra,
    };
  }
  const fn = COLOR_FUNCTIONS[colorSpace];
  const body = parts.map(String).join(' ');
  const opacity = alpha === undefined ? '' : ` / ${alpha}`;
  return {
    css:
      fn === 'color'
        ? `color(${colorSpace} ${body}${opacity})`
        : `${fn}(${body}${opacity})`,
    ...extra,
  };
}

function colorObject(
  space: DTCGColorSpace,
  components: (number | 'none')[],
  alpha: number | undefined,
  hex: string | undefined
): DTCGObject {
  const fallback = hex ?? derivedHex(space, components);
  const color: JsonRecord = { colorSpace: space, components };
  if (alpha !== undefined) color.alpha = alpha;
  if (fallback !== undefined) color.hex = fallback;
  return color;
}

const HEX = /^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FUNCTION = /^([a-z-]+)\((.*)\)$/s;

function hexColor(
  css: string,
  hex: string | undefined
): DTCGObject | undefined {
  const digits = HEX.exec(css)?.[1];
  if (digits === undefined) return undefined;
  const full =
    digits.length <= 4
      ? [...digits].map((digit) => digit + digit).join('')
      : digits;
  const channels = full.match(/../g)?.map((pair) => parseInt(pair, 16) / 255);
  if (channels === undefined) return undefined;
  return colorObject('srgb', channels.slice(0, 3), channels[3], hex);
}

function componentValue(text: string): number | 'none' | undefined {
  return text === 'none' ? 'none' : parseNumber(text);
}

function legacyChannel(text: string, scale: number): number | undefined {
  if (text.endsWith('%')) {
    const percent = parseNumber(text.slice(0, -1));
    return percent === undefined ? undefined : percent / 100;
  }
  const value = parseNumber(text);
  return value === undefined ? undefined : value / scale;
}

function functionColor(
  css: string,
  hex: string | undefined
): DTCGObject | undefined {
  const match = FUNCTION.exec(css.trim());
  if (match === null) return undefined;
  const [, name, rawBody] = match;
  const legacy = rawBody.includes(',');
  const [channelText, alphaText, ...rest] = (
    legacy ? rawBody.replace(/,/g, ' ') : rawBody
  ).split('/');
  if (rest.length > 0) return undefined;
  const words = channelText.trim().split(/\s+/);
  const legacyAlpha = legacy && words.length === 4 ? words.pop() : undefined;
  const alphaWord = alphaText?.trim() ?? legacyAlpha;
  const alpha =
    alphaWord === undefined ? undefined : legacyChannel(alphaWord, 1);
  if (alphaWord !== undefined && alpha === undefined) return undefined;
  if (name === 'rgb' || name === 'rgba') {
    const channels = words.map((word) => legacyChannel(word, 255));
    if (channels.length !== 3 || channels.some((part) => part === undefined)) {
      return undefined;
    }
    return colorObject('srgb', channels as number[], alpha, hex);
  }
  const space = name === 'color' ? words.shift() : name.replace(/a$/, '');
  if (space === undefined || !isColorSpace(space)) return undefined;
  if (
    COLOR_FUNCTIONS[space] !== name &&
    !(name === 'hsla' && space === 'hsl')
  ) {
    return undefined;
  }
  const percentAllowed = space === 'hsl' || space === 'hwb';
  const components = words.map((word, index) =>
    percentAllowed && index > 0 && word.endsWith('%')
      ? componentValue(word.slice(0, -1))
      : componentValue(word)
  );
  if (
    components.length !== 3 ||
    components.some((part) => part === undefined)
  ) {
    return undefined;
  }
  return colorObject(space, components as (number | 'none')[], alpha, hex);
}

export function cssToColor(
  fail: Fail,
  css: string | number,
  hex: string | undefined
): DTCGObject {
  const color =
    typeof css === 'string'
      ? (hexColor(css.trim(), hex) ?? functionColor(css, hex))
      : undefined;
  if (color === undefined) {
    fail(
      `${describe(css)} has no DTCG color form; write it as hex or as a color function with numeric components`
    );
  }
  const { alpha } = color;
  if (typeof alpha === 'number' && (alpha < 0 || alpha > 1)) {
    fail(
      `${describe(css)} has alpha ${alpha}; a DTCG color alpha is from 0 to 1`
    );
  }
  return color;
}

export const DIMENSION_UNITS = ['px', 'rem'] as const;
export const DURATION_UNITS = ['ms', 's'] as const;

export function measureToCss(
  fail: Fail,
  value: DTCGJson,
  units: readonly string[],
  kind: string
): string {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    !finite(value.value) ||
    typeof value.unit !== 'string' ||
    !units.includes(value.unit)
  ) {
    fail(
      `must be a ${kind} value { value, unit: ${units.map((unit) => `'${unit}'`).join(' | ')} }, got ${describe(value)}`
    );
  }
  return `${value.value}${value.unit}`;
}

export function cssToMeasure(
  fail: Fail,
  css: string | number,
  units: readonly string[],
  kind: string
): DTCGObject {
  const match =
    typeof css === 'string'
      ? new RegExp(`^(.*?)(${units.join('|')})$`).exec(css.trim())
      : null;
  const value = match === null ? undefined : parseNumber(match[1]);
  if (match === null || value === undefined) {
    fail(
      `${describe(css)} is not a ${kind} in ${units.map((unit) => `'${unit}'`).join(' or ')}`
    );
  }
  return { value, unit: match[2] };
}

export function numberToCss(fail: Fail, value: DTCGJson): number {
  if (!finite(value)) fail(`must be a number, got ${describe(value)}`);
  return value;
}

export function cssToNumber(fail: Fail, css: string | number): number {
  const value = typeof css === 'number' ? css : parseNumber(css.trim());
  if (value === undefined || !Number.isFinite(value)) {
    fail(`${describe(css)} is not a number`);
  }
  return value;
}

const FONT_WEIGHTS = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
} as const satisfies { readonly [alias: string]: number };

function isWeightName(value: string): value is keyof typeof FONT_WEIGHTS {
  return Object.hasOwn(FONT_WEIGHTS, value);
}

function weight(value: DTCGJson): number | undefined {
  if (typeof value === 'number') {
    return value >= 1 && value <= 1000 ? value : undefined;
  }
  if (typeof value !== 'string') return undefined;
  const numeric = parseNumber(value);
  if (numeric !== undefined) return weight(numeric);
  return isWeightName(value) ? FONT_WEIGHTS[value] : undefined;
}

export function fontWeightToCss(fail: Fail, value: DTCGJson): number {
  const result =
    typeof value === 'string' && parseNumber(value) !== undefined
      ? undefined
      : weight(value);
  if (result === undefined) {
    fail(
      `must be a font weight from 1 to 1000 or a DTCG weight name, got ${describe(value)}`
    );
  }
  return result;
}

export function cssToFontWeight(fail: Fail, css: string | number): number {
  const result = weight(css);
  if (result === undefined) fail(`${describe(css)} is not a font weight`);
  return result;
}

const IDENTIFIER = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;

function quoteFamily(fail: Fail, name: DTCGJson): string {
  if (typeof name !== 'string' || name.trim() === '' || /["\\\n]/.test(name)) {
    fail(
      `font family names must be non-empty strings without quotes or backslashes, got ${describe(name)}`
    );
  }
  return IDENTIFIER.test(name) ? name : `"${name}"`;
}

export function fontFamilyToCss(fail: Fail, value: DTCGJson): string {
  if (isList(value)) {
    if (value.length === 0) fail('font family list is empty');
    return value.map((name) => quoteFamily(fail, name)).join(', ');
  }
  return quoteFamily(fail, value);
}

export function cssToFontFamily(fail: Fail, css: string | number): DTCGJson {
  if (typeof css !== 'string')
    fail(`${describe(css)} is not a font family list`);
  const names = splitTopLevel(css, ',').map((name) =>
    name.startsWith('"') || name.startsWith("'") ? name.slice(1, -1) : name
  );
  if (names.length === 0 || names.some((name) => name === '')) {
    fail(`${describe(css)} is not a font family list`);
  }
  return names.length === 1 ? names[0] : names;
}

export function cubicBezierToCss(fail: Fail, value: DTCGJson): string {
  if (
    !isList(value) ||
    value.length !== 4 ||
    !value.every(finite) ||
    [value[0], value[2]].some((x) => typeof x !== 'number' || x < 0 || x > 1)
  ) {
    fail(
      `must be a cubic Bézier [x1, y1, x2, y2] with x1 and x2 from 0 to 1, got ${describe(value)}`
    );
  }
  return `cubic-bezier(${value.join(', ')})`;
}

export function cssToCubicBezier(fail: Fail, css: string | number): number[] {
  const body =
    typeof css === 'string'
      ? /^cubic-bezier\((.*)\)$/s.exec(css.trim())?.[1]
      : undefined;
  const points = body?.split(',').map((part) => parseNumber(part.trim()));
  if (
    points === undefined ||
    points.length !== 4 ||
    points.some((point) => point === undefined)
  ) {
    fail(`${describe(css)} is not a cubic-bezier() function`);
  }
  if ([points[0], points[2]].some((x) => x === undefined || x < 0 || x > 1)) {
    fail(
      `${describe(css)} has an x outside 0 to 1, which a DTCG cubic Bézier cannot hold`
    );
  }
  return points as number[];
}

export const STROKE_STYLES: ReadonlySet<string> = new Set([
  'solid',
  'dashed',
  'dotted',
  'double',
  'groove',
  'ridge',
  'outset',
  'inset',
]);

export function strokeStyleToCss(fail: Fail, value: DTCGJson): string {
  if (typeof value === 'string' && STROKE_STYLES.has(value)) return value;
  if (isRecord(value)) {
    fail(
      'is a dash-array stroke style; CSS border-style has no equivalent, so Animus cannot represent it'
    );
  }
  fail(`must be a DTCG stroke style keyword, got ${describe(value)}`);
}

export function cssToStrokeStyle(fail: Fail, css: string | number): string {
  if (typeof css !== 'string' || !STROKE_STYLES.has(css.trim())) {
    fail(`${describe(css)} is not a DTCG stroke style keyword`);
  }
  return css.trim();
}

export function splitTopLevel(text: string, separator: ',' | ' '): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (const char of text) {
    if (quote !== '') {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(' || char === '{') {
      depth += 1;
    } else if (char === ')' || char === '}') {
      depth -= 1;
    } else if (
      depth === 0 &&
      (separator === ',' ? char === ',' : /\s/.test(char))
    ) {
      if (current.trim() !== '') parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

export const TYPOGRAPHY_FIELDS = {
  fontFamily: 'fontFamily',
  fontSize: 'dimension',
  fontWeight: 'fontWeight',
  letterSpacing: 'dimension',
  lineHeight: 'number',
} as const satisfies { readonly [field: string]: DTCGTokenType };

export const SHADOW_FIELDS = {
  offsetX: 'dimension',
  offsetY: 'dimension',
  blur: 'dimension',
  spread: 'dimension',
  color: 'color',
} as const satisfies { readonly [field: string]: DTCGTokenType };

export const BORDER_FIELDS = {
  width: 'dimension',
  style: 'strokeStyle',
  color: 'color',
} as const satisfies { readonly [field: string]: DTCGTokenType };

export const TRANSITION_FIELDS = {
  duration: 'duration',
  timingFunction: 'cubicBezier',
  delay: 'duration',
} as const satisfies { readonly [field: string]: DTCGTokenType };
