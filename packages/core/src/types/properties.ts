import { type CssProperties, type SizeProperty } from './css-properties';

type Substitution = `var(--${string})` | `env(${string})`;

type VariableReference<Overrides> = [Overrides] extends [never]
  ? never
  : Substitution | `${Substitution} !important`;

type Properties<Overrides> = CssProperties<
  Overrides,
  VariableReference<Overrides>
>;

type SizeValues =
  | `${number}${'px' | 'rem' | 'vh' | 'vw' | 'vmax' | 'vmin' | '%'}`
  | `calc(${any})`;

type SizeGlobals<Overrides> = {
  [K in SizeProperty]?: Properties<Overrides>[K] | SizeValues | (number & {});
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
