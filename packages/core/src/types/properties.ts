import { type CssProperties } from './css-properties';

type VariableReference<Overrides> = [Overrides] extends [never]
  ? never
  : `var(--${string}`;

type Properties<Overrides> = CssProperties<
  Overrides,
  VariableReference<Overrides>
>;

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
    | Properties<Overrides>[K]
    | SizeValues
    | (number & {});
};

type FontSizeGlobals<Overrides> = {
  fontSize?:
    | Properties<Overrides>['fontSize']
    | ([Overrides] extends [never] ? never : number & {});
};

export interface PropertyTypes<Overrides = (string & {}) | 0>
  extends
    Omit<Properties<Overrides>, keyof SizeGlobals<Overrides> | 'fontSize'>,
    SizeGlobals<Overrides>,
    FontSizeGlobals<Overrides> {
  none?: never;
  [key: `--${string}`]: (string & {}) | number | undefined;
}
