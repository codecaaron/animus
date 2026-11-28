import type { LiteralPaths } from '../theme/flattenScale';

export type { CSSObject } from './shared';

export interface BaseTheme {}

export interface AbstractTheme extends BaseTheme {
  breakpoints: Record<string, number>;
  readonly [key: string]: any;
}

export type ThemeStructuralKey =
  | 'breakpoints'
  | 'modes'
  | 'mode'
  | 'systemPreference'
  | 'browserColorScheme'
  | 'modeBases'
  | '__emitted'
  | '__declarationScales'
  | 'manifest'
  | 'serialize'
  | 'varRef';

export type TokenScales<T> = Omit<T, ThemeStructuralKey>;

export interface Theme extends BaseTheme {}

export type CSSColorValue =
  | `#${string}`
  | `rgb(${string})`
  | `rgba(${string})`
  | `hsl(${string})`
  | `hsla(${string})`
  | `hwb(${string})`
  | `oklch(${string})`
  | `oklab(${string})`
  | `lch(${string})`
  | `lab(${string})`
  | `color-mix(${string})`
  | `color(${string})`
  | `light-dark(${string})`
  | `contrast-color(${string})`
  | 'transparent'
  | 'currentColor'
  | (string & {});

export type EmittedScales<T> = T extends { __emitted: [infer E extends string] }
  ? E & keyof TokenScales<T>
  : T extends { __emitted: infer Set extends Record<string, true> }
    ? keyof Set & keyof TokenScales<T>
    : 'colors' extends keyof TokenScales<T>
      ? 'colors'
      : never;

export type EmittedTokenPaths<T> = keyof LiteralPaths<
  Pick<TokenScales<T>, EmittedScales<T>>,
  '.'
>;

export type ScaleTokenRef<E extends string> =
  `${string}{${E}.${string}}${string}`;

export type ColorTokenRef = Theme extends { colors: infer C }
  ? C extends Record<string, unknown>
    ?
        | `{colors.${Extract<keyof C, string>}}`
        | `{colors.${Extract<keyof C, string>}/${number}}`
    : never
  : never;

export interface ContextualVarRegistration {
  syntax: string;
  inherits: boolean;
  initialValue?: string;
}

export interface SystemPreferenceConfig {
  light: string;
  dark: string;
}

export type BrowserColorSchemeConfig = Record<
  string,
  'light' | 'dark' | 'normal'
>;

export interface ColorModeOptions<Config, Inherited extends string = never> {
  systemPreference?: {
    light: keyof Config & string;
    dark: keyof Config & string;
  };
  browserColorScheme?: Partial<
    Record<keyof Config & string, 'light' | 'dark' | 'normal'>
  >;
  basedOn?: Partial<
    Record<keyof Config & string, (keyof Config & string) | Inherited>
  >;
}

export interface SerializedTheme {
  scalesJson: string;
  variableMapJson: string;
  variableCss: string;
  contextualVarsJson: string;
  declarationScalesJson?: string;
  propertyRecordsJson?: string;
}

export interface TokenReference {
  path: string;
  opacity?: string;
}

export type TokenDefinition =
  | { kind: 'literal'; value: string }
  | { kind: 'reference'; value: string; references: TokenReference[] };

export type ModeAliasDefinition = Record<string, Record<string, string>>;

export interface ThemeCssFragment {
  id: string;
  kind: 'registrations' | 'base';
  cssText: string;
}

export interface ThemeManifest {
  tokenMap: Record<string, string>;
  variableMap: Record<string, string>;
  modes: Record<string, Record<string, string>>;
  variableCss: string;
  contextualVars?: Record<string, string[]>;
  systemPreference?: SystemPreferenceConfig;
  browserColorScheme?: BrowserColorSchemeConfig;
  manifestVersion?: 2;
  tokenDefinitions?: Record<string, TokenDefinition>;
  emittedScales?: string[];
  modeAliasDefinitions?: ModeAliasDefinition;
  registrations?: Record<string, ContextualVarRegistration>;
  emitterVersion?: number;
  cssFragments?: ThemeCssFragment[];
}
