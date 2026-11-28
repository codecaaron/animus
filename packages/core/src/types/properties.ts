import { type CssProperties } from './css-properties';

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
  [K in Extract<keyof CssProperties, SizeProperties>]?:
    | CssProperties<Overrides>[K]
    | SizeValues
    | (number & {});
};

type FontSizeGlobals<Overrides> = {
  fontSize?:
    | CssProperties<Overrides>['fontSize']
    | ([Overrides] extends [never] ? never : number & {});
};

export interface PropertyTypes<Overrides = (string & {}) | 0>
  extends
    Omit<CssProperties<Overrides>, keyof SizeGlobals<Overrides> | 'fontSize'>,
    SizeGlobals<Overrides>,
    FontSizeGlobals<Overrides> {
  none?: never;
  [key: `--${string}`]: (string & {}) | number | undefined;
}
