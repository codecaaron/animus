import {
  Globals,
  ObsoleteProperties,
  StandardProperties,
  SvgProperties,
  VendorProperties,
} from 'csstype';

type BordersLevel4Properties = {
  // oxlint-disable-next-line anti-slop/no-shape-in-symbol-names
  cornerShape?:
    | Globals
    | 'bevel'
    | 'notch'
    | 'round'
    | 'scoop'
    | 'square'
    | 'squircle'
    | `superellipse(${string})`
    | (string & {});
};

type AnimusCSSProperties<Overrides = (string & {}) | 0> =
  StandardProperties<Overrides> &
    VendorProperties<Overrides> &
    Pick<ObsoleteProperties<Overrides>, 'WebkitBoxOrient'> &
    Omit<SvgProperties<Overrides>, keyof StandardProperties> &
    BordersLevel4Properties;

type ColorProperties = 'color' | `${string}Color` | 'fill' | 'stroke';

type PaintKeywords = 'none' | 'context-fill' | 'context-stroke';

type ColorGlobals = {
  [K in Extract<keyof AnimusCSSProperties, ColorProperties>]?:
    | Globals
    | 'currentColor'
    | 'transparent'
    | (K extends 'fill' | 'stroke' ? PaintKeywords : never)
    | (string & {});
};

type SizeProperties =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'inset'
  | 'width'
  | 'height'
  | `${string}${'Width' | 'Height'}`
  | 'inlineSize'
  | 'blockSize'
  | `${string}${'InlineSize' | 'BlockSize'}`
  | `inset${'Inline' | 'Block'}${'' | 'Start' | 'End'}`;

type SizeValues =
  | `${number}${'px' | 'rem' | 'vh' | 'vw' | 'vmax' | 'vmin' | '%'}`
  | `calc(${any})`;

type SizeGlobals<Overrides> = {
  [K in Extract<keyof AnimusCSSProperties, SizeProperties>]?:
    | AnimusCSSProperties<Overrides>[K]
    | SizeValues
    | (number & {});
};

type FontSizeGlobals<Overrides> = {
  fontSize?:
    | AnimusCSSProperties<Overrides>['fontSize']
    | ([Overrides] extends [never] ? never : number & {});
};

export interface PropertyTypes<Overrides = (string & {}) | 0>
  extends
    Omit<
      AnimusCSSProperties<Overrides>,
      keyof ColorGlobals | keyof SizeGlobals<Overrides> | 'fontSize'
    >,
    ColorGlobals,
    SizeGlobals<Overrides>,
    FontSizeGlobals<Overrides> {
  none?: never;
  [key: `--${string}`]: (string & {}) | number | undefined;
}
