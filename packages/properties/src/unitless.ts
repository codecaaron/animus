const SPECIFICATION_UNITLESS_PROPERTIES = [
  '-khtml-opacity',
  '-moz-animation',
  '-moz-animation-iteration-count',
  '-moz-border-image',
  '-moz-column-count',
  '-moz-columns',
  '-moz-font-feature-settings',
  '-moz-force-broken-image-icon',
  '-moz-opacity',
  '-moz-tab-size',
  '-ms-flex',
  '-ms-flex-positive',
  '-ms-hyphenate-limit-chars',
  '-ms-hyphenate-limit-lines',
  '-ms-order',
  '-ms-text-combine-horizontal',
  '-o-animation',
  '-o-animation-iteration-count',
  '-o-border-image',
  '-o-tab-size',
  '-webkit-animation',
  '-webkit-animation-iteration-count',
  '-webkit-border-image',
  '-webkit-border-image-slice',
  '-webkit-column-count',
  '-webkit-column-span',
  '-webkit-columns',
  '-webkit-flex',
  '-webkit-flex-grow',
  '-webkit-flex-shrink',
  '-webkit-font-feature-settings',
  '-webkit-initial-letter',
  '-webkit-line-clamp',
  '-webkit-mask-box-image',
  '-webkit-mask-box-image-outset',
  '-webkit-mask-box-image-slice',
  '-webkit-mask-box-image-width',
  '-webkit-order',
  '-webkit-text-combine',
  'animation',
  'animation-iteration-count',
  'aspect-ratio',
  'bookmark-level',
  'border-image',
  'border-image-outset',
  'border-image-slice',
  'border-image-width',
  'box-flex',
  'box-flex-group',
  'box-ordinal-group',
  'column-count',
  'column-span',
  'columns',
  'counter-increment',
  'counter-reset',
  'counter-set',
  'cursor',
  'environment',
  'environment-intensity',
  'fill-opacity',
  'flex',
  'flex-grow',
  'flex-line-count',
  'flex-shrink',
  'float-defer',
  'flood-opacity',
  'font',
  'font-feature-settings',
  'font-size-adjust',
  'font-variation-settings',
  'font-weight',
  'glyph-orientation-vertical',
  'grid-area',
  'grid-column',
  'grid-column-end',
  'grid-column-start',
  'grid-row',
  'grid-row-end',
  'grid-row-start',
  'hyphenate-limit-chars',
  'hyphenate-limit-lines',
  'initial-letter',
  'line-clamp',
  'line-height',
  'mask-border',
  'mask-border-outset',
  'mask-border-slice',
  'mask-border-width',
  'math-depth',
  'max-lines',
  'opacity',
  'order',
  'orphans',
  'reading-order',
  'rotate',
  'scale',
  'shape-image-threshold',
  'stop-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-width',
  'tab-size',
  'text-autospace-size',
  'text-combine-upright',
  'voice-balance',
  'voice-family',
  'widows',
  'z-index',
  'zoom',
] as const;

export const UNITLESS_PROPERTIES = new Set<string>([
  ...SPECIFICATION_UNITLESS_PROPERTIES,
  'animation-name',
  'box-flex',
  'box-flex-group',
  'box-ordinal-group',
  'flex-negative',
  'flex-order',
  'flex-positive',
  'grid-column-span',
  'grid-row-span',
  '-moz-animation-iteration-count',
  '-moz-animation-name',
  '-moz-box-flex',
  '-moz-box-ordinal-group',
  '-moz-column-count',
  '-moz-columns',
  '-moz-opacity',
  '-moz-tab-size',
  '-ms-flex',
  '-ms-flex-positive',
  '-ms-order',
  '-o-animation-iteration-count',
  '-o-animation-name',
  '-o-tab-size',
  '-webkit-animation-name',
  '-webkit-border-image-slice',
  '-webkit-box-flex',
  '-webkit-box-flex-group',
  '-webkit-box-ordinal-group',
  '-webkit-column-count',
  '-webkit-columns',
]);

export const VENDOR_PREFIXES: ReadonlyArray<readonly [string, string]> = [
  ['Webkit', '-webkit-'],
  ['Moz', '-moz-'],
  ['ms', '-ms-'],
  ['O', '-o-'],
];

function styleKey(property: string): string {
  const vendor = VENDOR_PREFIXES.find(([, prefix]) =>
    property.startsWith(prefix)
  );
  const [key, rest] = vendor
    ? [vendor[0], property.slice(vendor[1].length - 1)]
    : ['', property];
  return (
    key + rest.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
  );
}

const UNITLESS_PROPERTY_SPELLINGS = new Set<string>();
for (const property of UNITLESS_PROPERTIES) {
  UNITLESS_PROPERTY_SPELLINGS.add(property);
  UNITLESS_PROPERTY_SPELLINGS.add(styleKey(property));
}

export function isUnitlessProperty(property: string): boolean {
  return UNITLESS_PROPERTY_SPELLINGS.has(property);
}

function continuesWord(char: string | undefined): boolean {
  return char !== undefined && /[A-Za-z0-9_#+-]/.test(char);
}

function digitsFrom(value: string, from: number): number {
  let end = from;
  while (end < value.length && value[end] >= '0' && value[end] <= '9') end++;
  return end - from;
}

export function withPixelUnits(value: string): string {
  let out = '';
  let from = 0;
  let depth = 0;
  let at = 0;
  while (at < value.length) {
    const char = value[at];
    if (char === '(') {
      depth++;
    } else if (char === ')') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && (char === '"' || char === "'")) {
      at++;
      while (at < value.length && value[at] !== char) {
        at += value[at] === '\\' ? 2 : 1;
      }
    } else if (depth === 0 && !(at > 0 && continuesWord(value[at - 1]))) {
      const sign = char === '-' || char === '+' ? 1 : 0;
      const whole = digitsFrom(value, at + sign);
      if (whole > 0) {
        let end = at + sign + whole;
        if (value[end] === '.') end += 1 + digitsFrom(value, end + 1);
        if (!/[A-Za-z%]/.test(value[end] ?? '')) {
          out += `${value.slice(from, end)}px`;
          from = end;
        }
        at = end;
        continue;
      }
    }
    at++;
  }
  return out + value.slice(from);
}
