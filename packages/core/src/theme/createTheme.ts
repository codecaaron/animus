import {
  assertUniformMembers,
  type DeclarationScaleValues,
  validateDeclarationRecords,
} from '../declarations';
import { isLibraryBundle } from '../SystemBuilder';
import {
  BrowserColorSchemeConfig,
  ColorModeOptions,
  ContextualVarRegistration,
  ColorSchemeClassification,
  CSSColorValue,
  ModeAliasDefinition,
  SerializedTheme,
  SystemPreferenceConfig,
  ThemeCssFragment,
  ThemeManifest,
  ThemeStructuralKey,
  TokenDefinition,
  TokenReference,
} from '../types/theme';
import { LiteralPaths } from './flattenScale';
import {
  contextualReferences,
  copyPropertyStore,
  createPropertyStore,
  declareScaleNames,
  legacyRegistration,
  legacyRegistrations,
  legacySignature,
  namesByScale,
  registrationCss,
  replaceScaleNames,
  sameRegistration,
  serializePropertyRecords,
  setLegacyRegistration,
  type PropertySource,
  type PropertyStore,
} from './property-records';
import { resolveReferences, resolveValueReferences } from './resolveReferences';
import {
  dotToDash,
  flattenToDotPaths,
  isObject,
  merge,
  walkDotPath,
} from './utils';

const COLOR_FUNCTION_PREFIXES = [
  'rgb(',
  'rgba(',
  'hsl(',
  'hsla(',
  'hwb(',
  'oklch(',
  'oklab(',
  'lch(',
  'lab(',
  'color(',
  'color-mix(',
  'light-dark(',
  'contrast-color(',
] as const;

type LiteralColor =
  | `#${string}`
  | `${(typeof COLOR_FUNCTION_PREFIXES)[number]}${string})`;

function isLiteralColor(value: string): boolean {
  const v = value.trim();
  if (/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)) {
    return true;
  }
  return COLOR_FUNCTION_PREFIXES.some(
    (prefix) => v.startsWith(prefix) && v.endsWith(')')
  );
}

function isValidCSSColor(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (v === '') return false;

  if (v === 'transparent' || v === 'currentColor' || v === 'currentcolor')
    return true;

  if (isLiteralColor(v)) return true;

  if (/^[a-zA-Z]+$/.test(v)) return true;

  return false;
}

function modeTargetProblem(
  nestedColors: Record<string, unknown>,
  target: string
): string | undefined {
  if (isLiteralColor(target)) return undefined;
  if (target.split('.').slice(1).includes('_')) {
    return `spells a group default as '._' — address it by the group's name ('${target.split('._')[0]}')`;
  }
  const value = walkDotPath(nestedColors, target);
  if (typeof value === 'string') return undefined;
  if (isObject(value)) {
    return typeof (value as Record<string, unknown>)._ === 'string'
      ? undefined
      : 'names a colour group with no `_` default';
  }
  return 'is not a colour in the palette';
}

function validateModeAliases(
  modeName: string,
  aliases: Record<string, unknown>,
  nestedColors: Record<string, unknown>,
  flatColorKeys: string[],
  prefix: string
): void {
  for (const [key, value] of Object.entries(aliases)) {
    const aliasPath =
      key === '_' ? prefix || key : prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      const problem = modeTargetProblem(nestedColors, value);
      if (problem !== undefined) {
        throw new Error(
          `addColorModes: mode '${modeName}' alias '${aliasPath}' targets '${value}', which ${problem}. ` +
            `Available colors: ${flatColorKeys.slice(0, 10).join(', ')}${flatColorKeys.length > 10 ? ', ...' : ''}`
        );
      }
    } else if (isObject(value)) {
      validateModeAliases(
        modeName,
        value as Record<string, unknown>,
        nestedColors,
        flatColorKeys,
        key === '_' ? prefix : aliasPath
      );
    }
  }
}

const RESERVED_MODE_NAME = 'system';

const RESERVED_THEME_KEY_LIST = [
  'breakpoints',
  'modes',
  'mode',
  'systemPreference',
  'browserColorScheme',
  'modeBases',
  '__emitted',
  '__declarationScales',
  '__colorModes',
  'manifest',
  'serialize',
  'varRef',
] as const satisfies readonly ThemeStructuralKey[];
const RESERVED_THEME_KEYS: ReadonlySet<string> = new Set(
  RESERVED_THEME_KEY_LIST
);

const COLOR_SCHEME_AXES: Readonly<
  Record<ColorSchemeClassification, 'light' | 'dark' | 'normal'>
> = {
  light: 'light',
  dark: 'dark',
  normal: 'normal',
  'only light': 'light',
  'only dark': 'dark',
};

const MAPPING_FORCED_SCHEMES = [
  ['light', 'light'],
  ['dark', 'dark'],
] as const;

function mergeOptionObject<T>(
  existing: unknown,
  incoming: unknown
): T | undefined {
  const hasExisting = isObject(existing);
  const hasIncoming = isObject(incoming);
  if (!hasExisting && !hasIncoming) return undefined;
  return {
    ...(hasExisting ? (existing as Record<string, unknown>) : {}),
    ...(hasIncoming ? (incoming as Record<string, unknown>) : {}),
  } as unknown as T;
}

function validateReservedModeNames(modeNames: string[]): void {
  for (const modeName of modeNames) {
    if (modeName === RESERVED_MODE_NAME) {
      throw new Error(
        `addColorModes: '${RESERVED_MODE_NAME}' is a reserved mode name — the system preference is represented by the absence of the data-color-mode attribute, never by a declared mode. Rename it. Declared modes: ${modeNames.join(', ')}`
      );
    }
  }
}

function resolveColorModeOptions(
  modeNames: string[],
  systemPreference: SystemPreferenceConfig | undefined,
  suppliedBrowserColorScheme: BrowserColorSchemeConfig | undefined
): BrowserColorSchemeConfig | undefined {
  const forced: BrowserColorSchemeConfig = {};
  if (systemPreference && systemPreference.light !== systemPreference.dark) {
    for (const [axis, scheme] of MAPPING_FORCED_SCHEMES) {
      const modeName = systemPreference[axis];
      if (typeof modeName === 'string') forced[modeName] = scheme;
    }
  }
  const browserColorScheme = suppliedBrowserColorScheme
    ? { ...forced, ...suppliedBrowserColorScheme }
    : Object.keys(forced).length > 0
      ? {
          ...Object.fromEntries(
            modeNames.map((modeName) => [modeName, 'normal' as const])
          ),
          ...forced,
        }
      : undefined;
  const available = `Available modes: ${modeNames.join(', ')}`;
  const declared = new Set(modeNames);

  if (systemPreference) {
    for (const axis of ['light', 'dark'] as const) {
      const modeName = systemPreference[axis];
      if (typeof modeName !== 'string' || modeName === '') {
        throw new Error(
          `addColorModes: systemPreference requires both 'light' and 'dark' to name a declared mode — '${axis}' is missing. ${available}`
        );
      }
      if (modeName === RESERVED_MODE_NAME) {
        throw new Error(
          `addColorModes: '${RESERVED_MODE_NAME}' is reserved and cannot be used as systemPreference.${axis} — the system preference is represented by the absence of the data-color-mode attribute. ${available}`
        );
      }
      if (!declared.has(modeName)) {
        throw new Error(
          `addColorModes: systemPreference.${axis} references unknown mode '${modeName}'. ${available}`
        );
      }
    }
  }

  if (!browserColorScheme) return browserColorScheme;

  for (const [modeName, value] of Object.entries(browserColorScheme)) {
    if (!declared.has(modeName)) {
      throw new Error(
        `addColorModes: browserColorScheme references unknown mode '${modeName}'. ${available}`
      );
    }
    if (!Object.prototype.hasOwnProperty.call(COLOR_SCHEME_AXES, value)) {
      throw new Error(
        `addColorModes: browserColorScheme['${modeName}'] must be 'light', 'dark', 'normal', 'only light', or 'only dark', got ${JSON.stringify(value)}.`
      );
    }
  }

  if (suppliedBrowserColorScheme) {
    for (const modeName of modeNames) {
      if (!(modeName in browserColorScheme)) {
        throw new Error(
          `addColorModes: browserColorScheme must classify every declared mode — mode '${modeName}' is unclassified. ${available}`
        );
      }
    }
  }

  if (!systemPreference) return browserColorScheme;

  for (const [axis, expected] of MAPPING_FORCED_SCHEMES) {
    const modeName: string = systemPreference[axis];
    const classification = browserColorScheme[modeName];
    if (COLOR_SCHEME_AXES[classification] !== expected) {
      throw new Error(
        `addColorModes: browserColorScheme conflicts with systemPreference — mode '${modeName}' is mapped to the OS ${axis} preference but classified '${classification}'; expected '${expected}'.`
      );
    }
  }

  return browserColorScheme;
}

function validateModeBases(
  modeNames: string[],
  modeBases: Record<string, string> | undefined
): void {
  if (!modeBases) return;
  const declared = new Set(modeNames);
  const available = `Available modes: ${modeNames.join(', ')}`;
  for (const [modeName, base] of Object.entries(modeBases)) {
    if (!declared.has(modeName)) {
      throw new Error(
        `addColorModes: basedOn names unknown mode '${modeName}'. ${available}`
      );
    }
    if (typeof base !== 'string' || !declared.has(base)) {
      throw new Error(
        `addColorModes: basedOn['${modeName}'] references unknown base mode '${String(base)}'. ${available}`
      );
    }
    if (base === modeName) {
      throw new Error(
        `addColorModes: basedOn['${modeName}'] cannot base a mode on itself.`
      );
    }
  }
  for (const start of Object.keys(modeBases)) {
    const seen = new Set<string>();
    let cursor: string | undefined = start;
    while (cursor !== undefined) {
      if (seen.has(cursor)) {
        throw new Error(
          `addColorModes: basedOn chain cycles — ${[...seen, cursor]
            .map((mode) => `'${mode}'`)
            .join(' → ')}. Give one mode in the chain a covered literal base.`
        );
      }
      seen.add(cursor);
      cursor = modeBases[cursor];
    }
  }
}

function validateColors(colors: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(colors)) {
    if (isObject(value)) {
      validateColors(value as Record<string, unknown>);
    } else if (!isValidCSSColor(value)) {
      throw new Error(
        `addColors: '${String(value)}' is not a valid CSS <color> value for key '${key}'. ` +
          `Expected hex (#fff), rgb(), hsl(), oklch(), named color, transparent, or currentColor.`
      );
    }
  }
}

export type Flatten<T> = { [K in keyof T]: T[K] };

type OrderedOmit<T, K> = { [P in keyof T as P extends K ? never : P]: T[P] };

type MergeRecord<Base, Incoming> = OrderedOmit<Base, keyof Incoming> & Incoming;

type NamedKeys<
  Names extends readonly string[],
  Value,
> = number extends Names['length']
  ? Record<Names[number], Value>
  : {
      -readonly [
        I in keyof Names as I extends `${number}` ? Names[I] : never
      ]: Value;
    };

type EmittedSet = Record<string, true>;
type NoEmitted = Record<never, true>;
type EmittedNames = EmittedSet | string;
type AsEmittedSet<Names> = [Names] extends [string]
  ? Record<Names & string, true>
  : Names;
type WithEmitted<Set, Added> = {
  [K in keyof (AsEmittedSet<Set> & Added)]: true;
};

type ContextualVarNames<Vars> = {
  [K in keyof Vars]: Vars[K] extends readonly (infer N extends string)[]
    ? N
    : never;
}[keyof Vars];

type ThemeScaleKeys<T> = Exclude<keyof T & string, ThemeStructuralKey>;

type VarRefPath<Theme> = {
  [
    Scale in Exclude<ThemeScaleKeys<Theme>, `_${string}`>
  ]: Theme[Scale] extends (...args: never[]) => unknown
    ? never
    : Theme[Scale] extends readonly unknown[]
      ? never
      : Theme[Scale] extends object
        ? `${Scale}.${keyof Theme[Scale] & (string | number)}`
        : never;
}[Exclude<ThemeScaleKeys<Theme>, `_${string}`>];

type ColorPathOf<T, ModeAliases extends string = never> = T extends {
  colors: infer Colors;
}
  ? {
      [Key in keyof Colors & (string | number)]: `${Key}` extends ModeAliases
        ? never
        : [Colors[Key]] extends [never]
          ? `${Key}`
          : Colors[Key] extends `var(--${string})`
            ? never
            : `${Key}`;
    }[keyof Colors & (string | number)]
  : never;

type ModeAliasTree<Leaf> = {
  readonly [alias: string]: Leaf | ModeAliasTree<Leaf>;
};

type ModeAliasCheck<Aliases, Target> = {
  [Key in keyof Aliases]: Aliases[Key] extends string
    ? string extends Aliases[Key]
      ? Aliases[Key]
      : Aliases[Key] extends Target
        ? Aliases[Key]
        : Target
    : Aliases[Key] extends Record<string, unknown>
      ? ModeAliasCheck<Aliases[Key], Target>
      : Target;
};

type AliasKeysOf<Aliases> = keyof LiteralPaths<WidenModeAliases<Aliases>> &
  string;

type ModeAliasKeys<Config> = {
  [Mode in keyof Config]: AliasKeysOf<Config[Mode]>;
}[keyof Config];

type UncoveredAliases<Aliases, Inherited extends string> = Exclude<
  Inherited,
  AliasKeysOf<Aliases>
>;

type ModeConfigCheck<
  Config,
  Target,
  Exempt extends string,
  Inherited extends string,
> = [Inherited] extends [never]
  ? { [Mode in keyof Config]: ModeAliasCheck<Config[Mode], Target> }
  : {
      [Mode in keyof Config]: ModeAliasCheck<Config[Mode], Target> &
        (Mode extends Exempt
          ? unknown
          : {
              [Alias in UncoveredAliases<Config[Mode], Inherited>]: Target;
            });
    };

type WidenModeAliases<Aliases> = {
  [Key in keyof Aliases]: Aliases[Key] extends string
    ? string
    : WidenModeAliases<Aliases[Key]>;
};

type OpenString<S extends string> = {} extends Record<S, true> ? true : false;

type ThemeVarRef = {
  varRef<Self, Path extends string>(
    this: Self,
    tokenPath: OpenString<Path> extends true
      ? Path
      : Path extends VarRefPath<Self>
        ? Path
        : VarRefPath<Self>
  ): string | undefined;
};

type BuiltTheme<
  T,
  Emitted extends EmittedNames,
  Modes extends string,
  ModeAliases extends string,
> = {
  [K in keyof T]: T[K];
} & {
  readonly __emitted: AsEmittedSet<Emitted>;
  readonly __colorModes: { readonly [Mode in Modes]: ModeAliases };
  manifest: ThemeManifest;
  serialize(): SerializedTheme;
} & ThemeVarRef;

interface BuilderState {
  theme: Record<string, unknown>;
  emittedScales: Set<string>;
  properties: PropertyStore;
  hasLegacyManifestSource: boolean;
  extendProvenance: Map<string, number>;
  extendCount: number;
  inheritedModes: Set<string>;
  inheritedModeAliases: Set<string>;
  droppedTokenPaths: Map<string, string>;
  declarationScales: Record<string, DeclarationScaleValues>;
  declarationProvenance: Map<string, number>;
}

function createState(theme?: Record<string, unknown>): BuilderState {
  return {
    theme: theme || { breakpoints: {} },
    emittedScales: new Set(),
    properties: createPropertyStore(),
    hasLegacyManifestSource: false,
    extendProvenance: new Map(),
    extendCount: 0,
    inheritedModes: new Set(),
    inheritedModeAliases: new Set(),
    droppedTokenPaths: new Map(),
    declarationScales: {},
    declarationProvenance: new Map(),
  };
}

function copyState(
  state: BuilderState,
  nextTheme: Record<string, unknown>
): BuilderState {
  const next: BuilderState = {
    theme: nextTheme,
    emittedScales: new Set(state.emittedScales),
    properties: copyPropertyStore(state.properties),
    hasLegacyManifestSource: state.hasLegacyManifestSource,
    extendProvenance: new Map(state.extendProvenance),
    extendCount: state.extendCount,
    inheritedModes: new Set(state.inheritedModes),
    inheritedModeAliases: new Set(state.inheritedModeAliases),
    droppedTokenPaths: new Map(state.droppedTokenPaths),
    declarationScales: { ...state.declarationScales },
    declarationProvenance: new Map(state.declarationProvenance),
  };
  return next;
}

function flattenLeafPathsExact(
  object: Record<string, unknown>,
  path?: string
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(object)) {
    const nextKey = path ? `${path}.${key}` : key;
    const current = object[key];
    if (isObject(current)) {
      Object.assign(
        result,
        flattenLeafPathsExact(current as Record<string, unknown>, nextKey)
      );
    } else {
      result[nextKey] = current;
    }
  }
  return result;
}

function deepCopyPlain<Value>(value: Value): Value {
  if (Array.isArray(value)) {
    return value.map(deepCopyPlain) as unknown as Value;
  }
  if (isObject(value)) {
    const record = value as Record<string, unknown>;
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      copy[key] = deepCopyPlain(record[key]);
    }
    return copy as unknown as Value;
  }
  return value;
}

function plainDataEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => plainDataEqual(item, b[index]))
    );
  }
  if (isObject(a) && isObject(b)) {
    const aRecord = a as Record<string, unknown>;
    const bRecord = b as Record<string, unknown>;
    const aKeys = Object.keys(aRecord);
    return (
      aKeys.length === Object.keys(bRecord).length &&
      aKeys.every(
        (key) =>
          Object.prototype.hasOwnProperty.call(bRecord, key) &&
          plainDataEqual(aRecord[key], bRecord[key])
      )
    );
  }
  return false;
}

function declarationScalesOf(
  source: unknown
): Record<string, DeclarationScaleValues> {
  const carried = (source as { __declarationScales?: unknown } | null)
    ?.__declarationScales;
  return isObject(carried)
    ? (carried as Record<string, DeclarationScaleValues>)
    : {};
}

function overlayDeclarationScales(
  base: Record<string, DeclarationScaleValues>,
  overlay: Record<string, DeclarationScaleValues>
): Record<string, DeclarationScaleValues> {
  const result = deepCopyPlain(base);
  for (const [scale, values] of Object.entries(overlay)) {
    result[scale] = { ...result[scale], ...deepCopyPlain(values) };
  }
  return result;
}

type DeclarationScalesOfTheme<T> = T extends {
  __declarationScales: infer Scales;
}
  ? Scales
  : {};

type MergeDeclarationScales<Base, Over> = Flatten<{
  [Scale in keyof Base | keyof Over]: Scale extends keyof Over
    ? Scale extends keyof Base
      ? Flatten<MergeRecord<Base[Scale], Over[Scale]>>
      : Over[Scale]
    : Scale extends keyof Base
      ? Base[Scale]
      : never;
}>;

type WithDeclarationScales<Merged, Scales> = [keyof Scales] extends [never]
  ? Merged
  : Flatten<
      OrderedOmit<Merged, '__declarationScales'> &
        Record<'__declarationScales', Scales>
    >;

type ThemeSourceOf<Source> = Source extends {
  system: { toConfig(...args: never[]): unknown };
  theme?: infer ThemeHalf;
  tokens?: infer TokensHalf;
}
  ? ThemeHalf extends Record<string, unknown>
    ? ThemeHalf
    : TokensHalf extends Record<string, unknown>
      ? TokensHalf
      : Record<never, never>
  : Source;

type ThemeBoundaryKey =
  | '__emitted'
  | '__colorModes'
  | 'manifest'
  | 'serialize'
  | 'varRef';

type ThemeDataOf<Source> = {
  [
    Key in keyof Source as Key extends ThemeBoundaryKey
      ? never
      : Extract<Source[Key], (...args: never[]) => unknown> extends never
        ? Key
        : never
  ]: Source[Key];
};

type IsMergedObject<T> = T extends readonly unknown[]
  ? false
  : T extends (...args: never[]) => unknown
    ? false
    : T extends object
      ? true
      : false;

type MergeThemeKey<Base, Incoming> = string extends keyof Base
  ? Incoming
  : IsMergedObject<Base> extends true
    ? IsMergedObject<Incoming> extends true
      ? Flatten<MergeRecord<Base, Incoming>>
      : Incoming
    : Incoming;

type MergeThemeData<Base, Source> = Flatten<
  MergeRecord<
    Base,
    {
      [Key in keyof ThemeDataOf<Source>]: Key extends keyof Base
        ? MergeThemeKey<Base[Key], ThemeDataOf<Source>[Key]>
        : ThemeDataOf<Source>[Key];
    }
  >
>;

type EmittedThemeScalesOf<Source> = Source extends {
  readonly __emitted: [infer Names extends string];
}
  ? Record<Names, true>
  : Source extends { readonly __emitted: infer Emitted extends EmittedSet }
    ? Emitted
    : NoEmitted;

type ExtendedThemeSourceOf<Source> = Source extends {
  system: { toConfig(...args: never[]): unknown };
  theme?: infer ThemeHalf;
  tokens?: infer TokensHalf;
}
  ? ThemeHalf extends Record<string, unknown>
    ? ThemeHalf
    : TokensHalf extends Record<string, unknown>
      ? TokensHalf
      : Record<never, never>
  : Source;

type ColorModesOf<Source> = 0 extends 1 & Source
  ? Record<string, never>
  : Source extends { readonly __colorModes: infer Set extends object }
    ? Set
    : string extends keyof Source
      ? Record<string, never>
      : Source extends { readonly modes: infer Declared extends object }
        ? Record<keyof Declared & string, never>
        : Record<string, never>;

type InheritedModesOf<Source> = keyof ColorModesOf<Source> & string;

type InheritedAliasesOf<Source> =
  ColorModesOf<Source>[keyof ColorModesOf<Source>] & string;

declare const THEME_STAGE_BRAND: unique symbol;

export type ThemeBuilderStage = 'inherit' | 'extend';

function reseedStateFromManifest(
  state: BuilderState,
  manifest: ThemeManifest | undefined,
  source: PropertySource,
  mergeExtensionState = false
): void {
  if (manifest?.emittedScales) {
    for (const scale of manifest.emittedScales) {
      state.emittedScales.add(scale);
    }
  } else if (manifest?.variableMap) {
    const emittedPaths =
      manifest.manifestVersion === 2 && manifest.tokenDefinitions
        ? Object.keys(manifest.variableMap).filter(
            (tokenPath) => manifest.tokenDefinitions?.[tokenPath] !== undefined
          )
        : Object.keys(manifest.variableMap);
    for (const tokenPath of emittedPaths) {
      const scale = tokenPath.split('.')[0];
      state.emittedScales.add(scale === 'colors' ? 'colors' : scale);
    }
  }
  if (manifest?.contextualVars) {
    for (const [scale, vars] of Object.entries(manifest.contextualVars)) {
      const existing = mergeExtensionState
        ? state.properties.scaleNames.get(scale)
        : undefined;
      replaceScaleNames(
        state.properties,
        scale,
        existing ? [...new Set([...existing, ...vars])] : vars,
        source
      );
    }
  }
  if (manifest) {
    if (manifest.manifestVersion === 2) {
      if (manifest.registrations) {
        for (const [name, registration] of Object.entries(
          manifest.registrations
        )) {
          const existing = legacyRegistration(state.properties, name);
          if (
            mergeExtensionState &&
            existing &&
            !sameRegistration(
              legacySignature(name, existing),
              legacySignature(name, registration)
            )
          ) {
            throw new Error(
              `extend: contextual variable '${name}' has divergent ` +
                `@property registrations across extended themes`
            );
          }
          setLegacyRegistration(state.properties, name, registration, source);
        }
      }
    } else {
      state.hasLegacyManifestSource = true;
    }
  }
}

export class ThemeBuilder<
  T extends Record<string, unknown> = Record<string, unknown>,
  Emitted extends EmittedNames = NoEmitted,
  Stage extends ThemeBuilderStage = 'inherit',
  Modes extends string = string,
  ModeAliases extends string = never,
  InheritedAliases extends string = never,
> {
  declare readonly [THEME_STAGE_BRAND]?: Stage;

  _state: BuilderState;

  constructor(state: BuilderState) {
    this._state = state;
  }

  addBreakpoints<BP extends Record<string, number>>(breakpoints: BP) {
    for (const [key, value] of Object.entries(breakpoints)) {
      if (typeof value !== 'number' || value < 0) {
        throw new Error(
          `addBreakpoints: breakpoint '${key}' must be a non-negative number, got ${JSON.stringify(value)}`
        );
      }
    }
    const nextTheme = merge(deepCopyPlain(this._state.theme), { breakpoints });
    type Merged = OrderedOmit<T, 'breakpoints'> &
      Record<'breakpoints', { [K in keyof BP]: BP[K] }>;
    type Next = { [K in keyof Merged]: Merged[K] };
    return new ThemeBuilder<
      Next,
      Emitted,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, nextTheme));
  }

  /** @deprecated Use `extend(source)` — the source seeds the base, local wins. */
  from<Source extends object>(builtTheme: Source) {
    const source: Record<string, unknown> = isLibraryBundle(builtTheme)
      ? (((builtTheme as { theme?: unknown }).theme ??
          (builtTheme as { tokens?: unknown }).tokens ??
          {}) as Record<string, unknown>)
      : (builtTheme as Record<string, unknown>);

    const raw: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
      const val = source[key];
      if (typeof val !== 'function') {
        raw[key] = val;
      }
    }
    const nextTheme = merge(
      deepCopyPlain(this._state.theme),
      deepCopyPlain(raw)
    );
    const next = new ThemeBuilder<
      WithDeclarationScales<
        MergeThemeData<T, ThemeSourceOf<Source>>,
        MergeDeclarationScales<
          DeclarationScalesOfTheme<T>,
          DeclarationScalesOfTheme<ThemeSourceOf<Source>>
        >
      >,
      WithEmitted<Emitted, EmittedThemeScalesOf<ThemeSourceOf<Source>>>,
      Stage,
      Modes | InheritedModesOf<ThemeSourceOf<Source>>,
      ModeAliases | InheritedAliasesOf<ThemeSourceOf<Source>>,
      InheritedAliases
    >(copyState(this._state, nextTheme));
    next._state.declarationScales = overlayDeclarationScales(
      this._state.declarationScales,
      declarationScalesOf(source)
    );

    reseedStateFromManifest(
      next._state,
      (source as { manifest?: ThemeManifest }).manifest,
      { method: 'from' }
    );
    return next;
  }

  extend<Source extends object>(
    this: ThemeBuilder<
      T,
      Emitted,
      'inherit',
      Modes,
      ModeAliases,
      InheritedAliases
    >,
    source: Source
  ): ThemeBuilder<
    WithDeclarationScales<
      MergeThemeData<T, ExtendedThemeSourceOf<Source>>,
      MergeDeclarationScales<
        DeclarationScalesOfTheme<ExtendedThemeSourceOf<Source>>,
        DeclarationScalesOfTheme<T>
      >
    >,
    WithEmitted<Emitted, EmittedThemeScalesOf<ExtendedThemeSourceOf<Source>>>,
    'inherit',
    Modes | InheritedModesOf<ExtendedThemeSourceOf<Source>>,
    ModeAliases | InheritedAliasesOf<ExtendedThemeSourceOf<Source>>,
    InheritedAliases | InheritedAliasesOf<ExtendedThemeSourceOf<Source>>
  > {
    const themeHalf: Record<string, unknown> = isLibraryBundle(source)
      ? (((source as { theme?: unknown }).theme ??
          (source as { tokens?: unknown }).tokens ??
          {}) as Record<string, unknown>)
      : (source as Record<string, unknown>);

    const raw: Record<string, unknown> = {};
    for (const key of Object.keys(themeHalf)) {
      const val = themeHalf[key];
      if (typeof val !== 'function') {
        raw[key] = val;
      }
    }

    const sourceIndex = this._state.extendCount + 1;
    const provenance = new Map(this._state.extendProvenance);
    const existingLeaves = flattenLeafPathsExact(this._state.theme);
    const incomingLeaves = flattenLeafPathsExact(raw);
    const trackedPrefixes = new Map<string, number>();
    for (const [trackedPath, index] of provenance) {
      for (
        let dot = trackedPath.lastIndexOf('.');
        dot !== -1;
        dot = trackedPath.lastIndexOf('.', dot - 1)
      ) {
        const prefix = trackedPath.slice(0, dot);
        if (!trackedPrefixes.has(prefix)) trackedPrefixes.set(prefix, index);
      }
    }
    for (const [path, value] of Object.entries(incomingLeaves)) {
      const priorIndex = provenance.get(path);
      if (priorIndex !== undefined) {
        const existing = existingLeaves[path];
        if (!plainDataEqual(existing, value)) {
          throw new Error(
            `extend: path '${path}' is defined divergently by extended theme #${priorIndex} (${JSON.stringify(existing)}) and extended theme #${sourceIndex} (${JSON.stringify(value)}). Sibling themes must agree — override intentionally with an add* call after extend().`
          );
        }
        continue;
      }
      const branchIndex = trackedPrefixes.get(path);
      if (branchIndex !== undefined) {
        throw new Error(
          `extend: path '${path}' is defined divergently by extended theme #${branchIndex} (a nested branch) and extended theme #${sourceIndex} (a leaf value). Sibling themes must agree — override intentionally with an add* call after extend().`
        );
      }
      for (
        let dot = path.lastIndexOf('.');
        dot !== -1;
        dot = path.lastIndexOf('.', dot - 1)
      ) {
        const ancestor = path.slice(0, dot);
        const ancestorIndex = provenance.get(ancestor);
        if (ancestorIndex !== undefined && ancestorIndex !== sourceIndex) {
          throw new Error(
            `extend: path '${ancestor}' is defined divergently by extended theme #${ancestorIndex} (a leaf value) and extended theme #${sourceIndex} (a nested branch). Sibling themes must agree — override intentionally with an add* call after extend().`
          );
        }
      }
      provenance.set(path, sourceIndex);
    }

    const nextTheme = merge(
      deepCopyPlain(raw),
      deepCopyPlain(this._state.theme)
    );
    const next = new ThemeBuilder<
      WithDeclarationScales<
        MergeThemeData<T, ExtendedThemeSourceOf<Source>>,
        MergeDeclarationScales<
          DeclarationScalesOfTheme<ExtendedThemeSourceOf<Source>>,
          DeclarationScalesOfTheme<T>
        >
      >,
      WithEmitted<Emitted, EmittedThemeScalesOf<ExtendedThemeSourceOf<Source>>>,
      'inherit',
      Modes | InheritedModesOf<ExtendedThemeSourceOf<Source>>,
      ModeAliases | InheritedAliasesOf<ExtendedThemeSourceOf<Source>>,
      InheritedAliases | InheritedAliasesOf<ExtendedThemeSourceOf<Source>>
    >(copyState(this._state, nextTheme));
    next._state.extendProvenance = provenance;
    next._state.extendCount = sourceIndex;

    const incomingDeclarations = declarationScalesOf(themeHalf);
    const declarationProvenance = new Map(this._state.declarationProvenance);
    for (const [scale, values] of Object.entries(incomingDeclarations)) {
      for (const [key, record] of Object.entries(values)) {
        const path = `${scale}.${key}`;
        const priorIndex = declarationProvenance.get(path);
        if (priorIndex === undefined) {
          declarationProvenance.set(path, sourceIndex);
        } else if (
          !plainDataEqual(this._state.declarationScales[scale]?.[key], record)
        ) {
          throw new Error(
            `extend: declaration scale '${scale}' key '${key}' is defined divergently by extended theme #${priorIndex} and extended theme #${sourceIndex}. Sibling themes must agree — override intentionally with addDeclarationScale after extend().`
          );
        }
      }
    }
    next._state.declarationScales = overlayDeclarationScales(
      incomingDeclarations,
      this._state.declarationScales
    );
    next._state.declarationProvenance = declarationProvenance;

    if (isObject(raw.modes)) {
      for (const [modeName, modeAliases] of Object.entries(
        raw.modes as Record<string, unknown>
      )) {
        next._state.inheritedModes.add(modeName);
        if (!isObject(modeAliases)) continue;
        for (const aliasPath of Object.keys(
          flattenToDotPaths(modeAliases as Record<string, unknown>)
        )) {
          next._state.inheritedModeAliases.add(aliasPath);
        }
      }
    }

    reseedStateFromManifest(
      next._state,
      (themeHalf as { manifest?: ThemeManifest }).manifest,
      { method: 'extend', call: sourceIndex },
      true
    );
    return next;
  }

  addColors<
    Colors extends Record<
      string,
      CSSColorValue | Record<string, CSSColorValue>
    >,
    NextColors extends LiteralPaths<Colors, '.'> = LiteralPaths<Colors, '.'>,
  >(colors: Colors) {
    validateColors(colors as Record<string, unknown>);
    const nextTheme = merge(deepCopyPlain(this._state.theme), { colors });
    type ExistingColors = T extends { colors: infer Existing } ? Existing : {};
    type Next = Flatten<
      OrderedOmit<T, 'colors'> &
        Record<'colors', Flatten<MergeRecord<ExistingColors, NextColors>>>
    >;
    const next = new ThemeBuilder<
      Next,
      WithEmitted<Emitted, Record<'colors', true>>,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, nextTheme));
    next._state.emittedScales.add('colors');
    return next;
  }

  addColorModes<
    Config extends Record<
      string,
      ModeAliasTree<ColorPathOf<T, ModeAliases> | LiteralColor | (string & {})>
    >,
    AliasKeys extends string = ModeAliasKeys<Config>,
    Based extends keyof Config & string = never,
  >(
    initialMode: (keyof Config & string) | Modes,
    modeConfig: Config extends ModeConfigCheck<
      Config,
      ColorPathOf<T, ModeAliases> | LiteralColor,
      Modes | Based,
      InheritedAliases
    >
      ? Config
      : ModeConfigCheck<
          Config,
          ColorPathOf<T, ModeAliases> | LiteralColor,
          Modes | Based,
          InheritedAliases
        >,
    options?: ColorModeOptions<Config, Modes, Based>
  ) {
    const nestedColors = (this._state.theme.colors || {}) as Record<
      string,
      unknown
    >;
    const flatColors = flattenToDotPaths(nestedColors);
    const flatColorKeys = Object.keys(flatColors);
    const existingModes = isObject(this._state.theme.modes)
      ? (this._state.theme.modes as Record<string, unknown>)
      : {};
    const modeNames = Object.keys({ ...existingModes, ...modeConfig });

    validateReservedModeNames(modeNames);
    if (!modeNames.includes(initialMode)) {
      throw new Error(
        `addColorModes: initial mode '${initialMode}' is not a declared mode. Available modes: ${modeNames.join(', ')}`
      );
    }

    for (const [modeName, modeAliases] of Object.entries(modeConfig)) {
      validateModeAliases(
        modeName,
        modeAliases as Record<string, unknown>,
        nestedColors,
        flatColorKeys,
        ''
      );
    }

    const systemPreference = mergeOptionObject<SystemPreferenceConfig>(
      this._state.theme.systemPreference,
      options?.systemPreference
    );
    const browserColorScheme = mergeOptionObject<BrowserColorSchemeConfig>(
      this._state.theme.browserColorScheme,
      options?.browserColorScheme
    );
    resolveColorModeOptions(modeNames, systemPreference, browserColorScheme);
    const modeBases = mergeOptionObject<Record<string, string>>(
      this._state.theme.modeBases,
      options?.basedOn
    );
    validateModeBases(modeNames, modeBases);

    const nextTheme = merge(deepCopyPlain(this._state.theme), {
      modes: modeConfig,
      mode: initialMode,
      ...(systemPreference ? { systemPreference } : {}),
      ...(browserColorScheme ? { browserColorScheme } : {}),
      ...(modeBases ? { modeBases } : {}),
    });

    type ColorsWithModes = (T extends { colors: infer C } ? C : unknown) &
      Record<AliasKeys, string>;
    type Merged = OrderedOmit<T, 'colors'> & Record<'colors', ColorsWithModes>;
    type Next = { [K in keyof Merged]: Merged[K] };
    return new ThemeBuilder<
      Next,
      Emitted,
      'extend',
      Modes | (keyof Config & string),
      ModeAliases | AliasKeys,
      InheritedAliases
    >(copyState(this._state, nextTheme));
  }

  addScale<
    Key extends string,
    Values extends Record<
      keyof Values,
      string | number | Record<string, string | number>
    >,
    Emit extends boolean = false,
    Replace extends boolean = false,
    NewScale extends LiteralPaths<Values, '.'> = LiteralPaths<Values, '.'>,
  >(config: {
    name: Key & (Key extends ThemeStructuralKey ? never : unknown);
    values: Values;
    emit?: Emit;
    replace?: Replace;
  }) {
    const { name, values, emit, replace } = config;
    if (RESERVED_THEME_KEYS.has(name)) {
      throw new Error(
        `addScale: '${name}' is a reserved theme key owned by the builder or built-theme boundary, so a scale by this name cannot survive build(). Choose another scale name.`
      );
    }
    if (name in this._state.declarationScales) {
      throw new Error(
        `addScale: '${name}' is already a declaration scale — a scale is either scalar or declaration-valued.`
      );
    }
    const prior = this._state.theme[name];
    let nextTheme: Record<string, unknown>;
    if (replace) {
      nextTheme = deepCopyPlain(this._state.theme);
      nextTheme[name] = values;
    } else {
      nextTheme = merge(deepCopyPlain(this._state.theme), {
        [name]: values,
      });
    }
    type NextEmitted = Emit extends true
      ? WithEmitted<Emitted, Record<Key, true>>
      : Emitted;
    type ExistingScale = Key extends keyof T ? T[Key] : {};
    type NextScale = Replace extends true
      ? NewScale
      : Flatten<MergeRecord<ExistingScale, NewScale>>;
    type Next = Flatten<OrderedOmit<T, Key> & Record<Key, NextScale>>;
    const next = new ThemeBuilder<
      Next,
      NextEmitted,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, nextTheme));
    if (emit) next._state.emittedScales.add(name);
    if (replace && isObject(prior)) {
      const kept = new Set(
        Object.keys(flattenToDotPaths(values as Record<string, unknown>))
      );
      for (const dotKey of Object.keys(
        flattenToDotPaths(prior as Record<string, unknown>)
      )) {
        if (!kept.has(dotKey)) {
          next._state.droppedTokenPaths.set(`${name}.${dotKey}`, name);
        }
      }
    }
    return next;
  }

  addDeclarationScale<
    Key extends string,
    Values extends Record<string | number, Record<string, string | number>>,
    Replace extends boolean = false,
  >(config: {
    name: Key & (Key extends ThemeStructuralKey ? never : unknown);
    values: Values;
    replace?: Replace;
  }) {
    const { name, values, replace } = config;
    const label = 'addDeclarationScale';
    if (RESERVED_THEME_KEYS.has(name)) {
      throw new Error(
        `${label}: '${name}' is a reserved theme key owned by the builder or built-theme boundary. Choose another scale name.`
      );
    }
    if (name in this._state.theme) {
      throw new Error(
        `${label}: '${name}' is already a scalar scale — a scale is either scalar or declaration-valued.`
      );
    }
    const records = validateDeclarationRecords(label, name, values);
    type ExistingScales = DeclarationScalesOfTheme<T>;
    type ExistingValues = Key extends keyof ExistingScales
      ? ExistingScales[Key]
      : {};
    type NextValues = Replace extends true
      ? { [K in keyof Values]: Values[K] }
      : Flatten<MergeRecord<ExistingValues, Values>>;
    type NextScales = Flatten<
      OrderedOmit<ExistingScales, Key> & Record<Key, NextValues>
    >;
    type Next = Flatten<
      OrderedOmit<T, '__declarationScales'> &
        Record<'__declarationScales', NextScales>
    >;
    const next = new ThemeBuilder<
      Next,
      Emitted,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, this._state.theme));
    const merged = replace
      ? records
      : { ...next._state.declarationScales[name], ...records };
    assertUniformMembers(label, name, merged);
    next._state.declarationScales[name] = merged;
    return next;
  }

  declareContextualVars<
    const Vars extends Partial<{
      [K in ThemeScaleKeys<T>]: readonly string[];
    }>,
  >(
    vars: Vars & Record<Exclude<keyof Vars, ThemeScaleKeys<T>>, never>,
    registrations?: Partial<
      Record<ContextualVarNames<Vars>, ContextualVarRegistration>
    >
  ) {
    for (const scale of Object.keys(vars)) {
      if (!(scale in this._state.theme)) {
        throw new Error(
          `declareContextualVars: scale '${scale}' not found — call addColors or addScale first`
        );
      }
    }

    type WithPhantoms = {
      [K in keyof T]: K extends keyof Vars
        ? Vars[K] extends readonly string[]
          ? T[K] & NamedKeys<Vars[K], `var(--${string})`>
          : T[K]
        : T[K];
    };

    const next = new ThemeBuilder<
      WithPhantoms,
      Emitted,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, this._state.theme));
    const source: PropertySource = { method: 'declareContextualVars' };
    for (const [scale, names] of Object.entries(vars)) {
      declareScaleNames(
        next._state.properties,
        scale,
        names as readonly string[],
        source
      );
    }
    if (registrations) {
      for (const [name, registration] of Object.entries(registrations)) {
        if (registration) {
          setLegacyRegistration(
            next._state.properties,
            name,
            registration as ContextualVarRegistration,
            source
          );
        }
      }
    }
    return next;
  }

  extendScale<
    Key extends Exclude<keyof T, ThemeStructuralKey>,
    Fn extends (tokens: T[Key]) => Record<string | number, unknown>,
  >(key: Key, updateFn: Fn) {
    const nextTheme = merge(deepCopyPlain(this._state.theme), {
      [key]: updateFn(this._state.theme[key as string] as T[Key]),
    });
    type NextScale = Flatten<MergeRecord<T[Key], ReturnType<Fn>>>;
    type Next = Flatten<OrderedOmit<T, Key> & Record<Key, NextScale>>;
    return new ThemeBuilder<
      Next,
      Emitted,
      'extend',
      Modes,
      ModeAliases,
      InheritedAliases
    >(copyState(this._state, nextTheme));
  }

  build(): BuiltTheme<T, Emitted, Modes, ModeAliases> {
    const theme = deepCopyPlain(this._state.theme) as Record<string, unknown>;
    const emittedScales = this._state.emittedScales;

    const systemPreference = isObject(theme.systemPreference)
      ? (theme.systemPreference as unknown as SystemPreferenceConfig)
      : undefined;
    const mergedModeNames = isObject(theme.modes)
      ? Object.keys(theme.modes as Record<string, unknown>)
      : [];
    validateReservedModeNames(mergedModeNames);
    const browserColorScheme = resolveColorModeOptions(
      mergedModeNames,
      systemPreference,
      isObject(theme.browserColorScheme)
        ? (theme.browserColorScheme as unknown as BrowserColorSchemeConfig)
        : undefined
    );
    const modeBases = isObject(theme.modeBases)
      ? (theme.modeBases as unknown as Record<string, string>)
      : undefined;
    validateModeBases(mergedModeNames, modeBases);

    if (isObject(theme.modes) && isObject(theme.colors)) {
      const nestedColors = theme.colors as Record<string, unknown>;
      const flatColorKeys = Object.keys(flattenToDotPaths(nestedColors));
      for (const [modeName, modeAliases] of Object.entries(
        theme.modes as Record<string, unknown>
      )) {
        if (!isObject(modeAliases)) continue;
        validateModeAliases(
          modeName,
          modeAliases as Record<string, unknown>,
          nestedColors,
          flatColorKeys,
          ''
        );
      }
    }

    const modeAliasDefinitions = collectAuthoredModeAliases(theme);
    const { effectiveModes, coverageFills } = resolveModeCoverage(
      modeAliasDefinitions,
      modeBases,
      this._state.inheritedModes,
      this._state.inheritedModeAliases
    );
    for (const fill of coverageFills) {
      // oxlint-disable-next-line no-console
      console.info(
        `[animus] Mode '${fill.mode}': ${fill.count} alias(es) inherit from '${fill.base}'`
      );
    }

    const {
      tokenMap: flatTokenMap,
      variableMap,
      variables: flatVariables,
      tokenDefinitions,
    } = flattenTheme(theme, emittedScales, effectiveModes);

    assertNoDroppedReferences(
      tokenDefinitions,
      flatTokenMap,
      this._state.droppedTokenPaths,
      this._state.extendProvenance
    );

    const contextual = contextualReferences(this._state.properties);
    const { tokenMap, variables } = resolveReferences(
      flatTokenMap,
      variableMap,
      flatVariables,
      contextual
    );

    const declarationScales = this._state.declarationScales;
    const resolvedDeclarationScales = resolveDeclarationScales(
      declarationScales,
      theme,
      tokenMap,
      contextual
    );

    const { modeVariables, modeTokens } = resolveModeValueMaps(
      effectiveModes,
      variableMap,
      variables,
      tokenMap,
      contextual
    );

    const bpVariables: Record<string, string> = {};
    if (theme.breakpoints && isObject(theme.breakpoints)) {
      const breakpointEntries = Object.entries(
        theme.breakpoints as Record<string, number>
      )
        .map(([key, value]) => [`--breakpoint-${key}`, `${value}px`] as const)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      for (const [varName, value] of breakpointEntries) {
        bpVariables[varName] = value;
      }
    }

    const contextualVarsSerialized = namesByScale(this._state.properties);

    const propertyCss = registrationCss(this._state.properties);
    const { emittableVariables, emittableModeVariables, omitted } =
      omitUnresolvedDeclarations(variables, modeVariables);
    if (omitted.length > 0) {
      // oxlint-disable-next-line no-console
      console.warn(
        `[animus] Omitted ${omitted.length} CSS declaration(s) whose token references never resolved: ${omitted.join(', ')}`
      );
    }
    const baseVariableCss = buildVariableCss(
      emittableVariables,
      bpVariables,
      emittableModeVariables,
      modeDependentDeclarations(
        tokenDefinitions,
        effectiveModes,
        variableMap,
        emittableVariables
      ),
      {
        initialMode: typeof theme.mode === 'string' ? theme.mode : undefined,
        systemPreference,
        browserColorScheme,
      }
    );
    const variableCss = propertyCss
      ? baseVariableCss
        ? `${propertyCss}\n\n${baseVariableCss}`
        : propertyCss
      : baseVariableCss;

    let manifestV2Fields: Partial<ThemeManifest> = {};
    if (!this._state.hasLegacyManifestSource) {
      const registrations = legacyRegistrations(this._state.properties);
      const cssFragments: ThemeCssFragment[] = [];
      if (propertyCss) {
        cssFragments.push({
          id: 'registrations',
          kind: 'registrations',
          cssText: propertyCss,
        });
      }
      if (baseVariableCss) {
        cssFragments.push({
          id: 'base',
          kind: 'base',
          cssText: baseVariableCss,
        });
      }
      manifestV2Fields = {
        manifestVersion: 2,
        tokenDefinitions,
        emittedScales: [...emittedScales].sort(),
        modeAliasDefinitions,
        registrations,
        emitterVersion: EMITTER_VERSION,
        cssFragments,
      };
    }

    const sortedVariableMap = sortRecordByKey(variableMap);
    const manifest: ThemeManifest = {
      tokenMap: {
        ...tokenMap,
        ...sortRecordByKey(
          Object.fromEntries(
            Object.entries(theme.breakpoints || {}).map(([k, v]) => [
              `breakpoints.${k}`,
              String(v),
            ])
          )
        ),
      },
      variableMap: sortedVariableMap,
      modes: modeTokens,
      variableCss,
      ...(contextualVarsSerialized
        ? { contextualVars: contextualVarsSerialized }
        : {}),
      ...(systemPreference ? { systemPreference } : {}),
      ...(browserColorScheme ? { browserColorScheme } : {}),
      ...manifestV2Fields,
    };

    Object.defineProperty(theme, 'manifest', {
      value: manifest,
      enumerable: false,
      configurable: false,
      writable: false,
    });

    Object.defineProperty(theme, '__declarationScales', {
      value: deepCopyPlain(declarationScales),
      enumerable: false,
      configurable: false,
      writable: false,
    });

    const declarationScalesJson = resolvedDeclarationScales
      ? JSON.stringify(resolvedDeclarationScales)
      : undefined;
    const propertyRecordsJson = serializePropertyRecords(
      this._state.properties
    );
    Object.defineProperty(theme, 'serialize', {
      value: (): SerializedTheme => ({
        scalesJson: JSON.stringify(manifest.tokenMap),
        variableMapJson: JSON.stringify(manifest.variableMap),
        variableCss: manifest.variableCss,
        contextualVarsJson: JSON.stringify(manifest.contextualVars ?? {}),
        ...(declarationScalesJson ? { declarationScalesJson } : {}),
        ...(propertyRecordsJson ? { propertyRecordsJson } : {}),
      }),
      enumerable: false,
      configurable: false,
      writable: false,
    });

    Object.defineProperty(theme, 'varRef', {
      value: (tokenPath: string): string | undefined => {
        const varName = variableMap[tokenPath];
        if (varName) return `var(${varName})`;
        const dotIdx = tokenPath.indexOf('.');
        if (dotIdx === -1) return undefined;
        const scale = tokenPath.slice(0, dotIdx);
        const key = tokenPath.slice(dotIdx + 1);
        const scaleObj = theme[scale];
        if (!isObject(scaleObj)) return undefined;
        const val = walkDotPath(scaleObj as Record<string, unknown>, key);
        const leaf = isObject(val) ? (val as Record<string, unknown>)._ : val;
        return leaf !== undefined ? String(leaf) : undefined;
      },
      enumerable: false,
      configurable: false,
      writable: false,
    });

    return theme as BuiltTheme<T, Emitted, Modes, ModeAliases>;
  }
}

type EmptyTheme = { breakpoints: Record<string, number> };

export function createTheme() {
  return new ThemeBuilder<EmptyTheme, NoEmitted, 'inherit', never>(
    createState()
  );
}

interface SerializedDeclarationScale {
  kind: 'declarations';
  members: string[];
  values: DeclarationScaleValues;
}

function resolveDeclarationScales(
  declarationScales: Record<string, DeclarationScaleValues>,
  theme: Record<string, unknown>,
  tokenMap: Record<string, string>,
  contextual: Record<string, string>
): Record<string, SerializedDeclarationScale> | undefined {
  const names = Object.keys(declarationScales).sort();
  if (names.length === 0) return undefined;
  const serialized: Record<string, SerializedDeclarationScale> = {};
  for (const name of names) {
    if (name in theme) {
      throw new Error(
        `build: '${name}' is both a scalar scale and a declaration scale — a scale is either scalar or declaration-valued.`
      );
    }
    const values = declarationScales[name];
    assertUniformMembers('build', name, values);
    const resolved: DeclarationScaleValues = {};
    for (const key of Object.keys(values).sort()) {
      const record = values[key];
      resolved[key] = sortRecordByKey(
        Object.fromEntries(
          Object.entries(record).map(([member, value]) => [
            member,
            typeof value === 'string'
              ? resolveValueReferences(value, tokenMap, contextual)
              : value,
          ])
        )
      );
    }
    const [firstKey] = Object.keys(resolved);
    serialized[name] = {
      kind: 'declarations',
      members: Object.keys(resolved[firstKey]),
      values: resolved,
    };
  }
  return serialized;
}

const TOKEN_REF_RE = /\{([^}]+)\}/g;

function flattenTheme(
  theme: Record<string, unknown>,
  emittedScales: Set<string>,
  effectiveModes: ModeAliasDefinition
): {
  tokenMap: Record<string, string>;
  variableMap: Record<string, string>;
  variables: Record<string, string>;
  tokenDefinitions: Record<string, TokenDefinition>;
} {
  const tokenMap: Record<string, string> = {};
  const variableMap: Record<string, string> = {};
  const variables: Record<string, string> = {};
  const tokenDefinitions: Record<string, TokenDefinition> = {};

  for (const [scaleName, scaleValue] of Object.entries(theme)) {
    if (scaleName.startsWith('_')) continue;
    if (
      scaleName === 'breakpoints' ||
      scaleName === 'mode' ||
      scaleName === 'modes' ||
      scaleName === 'systemPreference' ||
      scaleName === 'browserColorScheme' ||
      scaleName === 'modeBases'
    )
      continue;
    if (typeof scaleValue === 'function') continue;
    if (!isObject(scaleValue)) continue;

    const flat = flattenToDotPaths(scaleValue as Record<string, unknown>);
    const isEmitted = emittedScales.has(scaleName);

    for (const [dotKey, rawValue] of Object.entries(flat)) {
      const tokenPath = `${scaleName}.${dotKey}`;
      const dashKey = dotToDash(dotKey);
      const varName = `--${scaleName === 'colors' ? 'color' : scaleName}-${dashKey}`;

      tokenDefinitions[tokenPath] = parseTokenDefinition(String(rawValue));

      if (isEmitted) {
        tokenMap[tokenPath] = `var(${varName})`;
        variableMap[tokenPath] = varName;
        variables[varName] = String(rawValue);
      } else {
        tokenMap[tokenPath] = String(rawValue);
      }
    }
  }

  const initialMode = theme.mode as string;
  const initialAliases =
    typeof initialMode === 'string' ? effectiveModes[initialMode] : undefined;
  if (initialAliases) {
    for (const [aliasDotKey, colorRef] of Object.entries(initialAliases)) {
      const dashAlias = dotToDash(aliasDotKey);
      const varName = `--color-${dashAlias}`;
      const paletteVarName = variableMap[`colors.${colorRef}`];
      if (paletteVarName) {
        if (paletteVarName !== varName) {
          variables[varName] = `var(${paletteVarName})`;
        }
      } else {
        const literal = tokenMap[`colors.${colorRef}`];
        if (literal !== undefined) variables[varName] = literal;
        else if (isLiteralColor(colorRef)) variables[varName] = colorRef;
      }
      tokenMap[`colors.${aliasDotKey}`] = `var(${varName})`;
      variableMap[`colors.${aliasDotKey}`] = varName;
    }
  }

  return { tokenMap, variableMap, variables, tokenDefinitions };
}

function sortRecordByKey<Value>(
  record: Record<string, Value>
): Record<string, Value> {
  const sorted: Record<string, Value> = {};
  for (const key of Object.keys(record).sort()) {
    sorted[key] = record[key];
  }
  return sorted;
}

function collectAuthoredModeAliases(
  theme: Record<string, unknown>
): ModeAliasDefinition {
  const authored: ModeAliasDefinition = {};
  if (!isObject(theme.modes) || !isObject(theme.colors)) return authored;
  for (const [modeName, modeAliases] of Object.entries(
    theme.modes as Record<string, unknown>
  )) {
    if (!isObject(modeAliases)) continue;
    const defs: Record<string, string> = {};
    for (const [aliasDotKey, colorRef] of Object.entries(
      flattenToDotPaths(modeAliases as Record<string, unknown>)
    )) {
      if (typeof colorRef !== 'string') continue;
      defs[aliasDotKey] = colorRef;
    }
    authored[modeName] = defs;
  }
  return authored;
}

interface ModeCoverageFill {
  mode: string;
  base: string;
  count: number;
}

function resolveModeCoverage(
  authoredModeAliases: ModeAliasDefinition,
  modeBases: Record<string, string> | undefined,
  inheritedModes: Set<string>,
  inheritedModeAliases: Set<string>
): { effectiveModes: ModeAliasDefinition; coverageFills: ModeCoverageFill[] } {
  const effectiveModes: ModeAliasDefinition = {};
  const coverageFills: ModeCoverageFill[] = [];
  for (const modeName of Object.keys(authoredModeAliases)) {
    const authored = authoredModeAliases[modeName];
    const fills: Record<string, string> = {};
    if (!inheritedModes.has(modeName)) {
      const uncovered = [...inheritedModeAliases]
        .filter((alias) => !(alias in authored))
        .sort();
      if (uncovered.length > 0) {
        const base = modeBases?.[modeName];
        if (base === undefined) {
          throw new Error(
            `build: mode '${modeName}' leaves ${uncovered.length} inherited alias(es) uncovered and declares no base — uncovered: ${uncovered.join(', ')}. Add basedOn: { '${modeName}': '<mode>' } to addColorModes options or override every inherited alias.`
          );
        }
        const stillUncovered: string[] = [];
        for (const alias of uncovered) {
          let cursor: string | undefined = base;
          const seen = new Set<string>([modeName]);
          let resolved: string | undefined;
          while (cursor !== undefined && !seen.has(cursor)) {
            seen.add(cursor);
            resolved = authoredModeAliases[cursor]?.[alias];
            if (resolved !== undefined) break;
            cursor = modeBases?.[cursor];
          }
          if (resolved === undefined) {
            stillUncovered.push(alias);
          } else {
            fills[alias] = resolved;
          }
        }
        if (stillUncovered.length > 0) {
          throw new Error(
            `build: mode '${modeName}' resolves through base '${base}' but the chain never covers: ${stillUncovered.join(', ')}. Cover them in a chained mode or override them directly.`
          );
        }
        coverageFills.push({
          mode: modeName,
          base,
          count: Object.keys(fills).length,
        });
      }
    }
    effectiveModes[modeName] = { ...fills, ...authored };
  }
  return { effectiveModes, coverageFills };
}

function resolveModeValueMaps(
  effectiveModes: ModeAliasDefinition,
  variableMap: Record<string, string>,
  variables: Record<string, string>,
  tokenMap: Record<string, string>,
  contextual: Record<string, string>
): {
  modeVariables: Record<string, Record<string, string>>;
  modeTokens: Record<string, Record<string, string>>;
} {
  const modeVariables: Record<string, Record<string, string>> = {};
  const modeTokens: Record<string, Record<string, string>> = {};
  const resolvedColorValue = (colorRef: string): string => {
    const path = `colors.${colorRef}`;
    const varName = variableMap[path];
    if (varName !== undefined) {
      const declared = variables[varName];
      if (declared !== undefined) return declared;
    } else if (tokenMap[path] !== undefined) {
      return tokenMap[path];
    }
    if (isLiteralColor(colorRef)) {
      return resolveValueReferences(colorRef, tokenMap, contextual);
    }
    return String(colorRef);
  };
  for (const modeName of Object.keys(effectiveModes).sort()) {
    const aliases = effectiveModes[modeName];
    const entries = Object.keys(aliases)
      .map(
        (aliasDotKey) =>
          [`--color-${dotToDash(aliasDotKey)}`, aliasDotKey] as const
      )
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const modeVars: Record<string, string> = {};
    const modeVals: Record<string, string> = {};
    for (const [varName, aliasDotKey] of entries) {
      const value = resolvedColorValue(aliases[aliasDotKey]);
      modeVars[varName] = value;
      modeVals[`colors.${aliasDotKey}`] = value;
    }
    modeVariables[modeName] = modeVars;
    modeTokens[modeName] = modeVals;
  }
  return { modeVariables, modeTokens };
}

function modeDependentDeclarations(
  tokenDefinitions: Record<string, TokenDefinition>,
  effectiveModes: ModeAliasDefinition,
  variableMap: Record<string, string>,
  rootVariables: Record<string, string>
): Record<string, string> {
  const modeAliases = new Set<string>();
  for (const aliases of Object.values(effectiveModes)) {
    for (const alias of Object.keys(aliases)) {
      modeAliases.add(`colors.${alias}`);
    }
  }
  const dependent = new Set(modeAliases);
  let grew = modeAliases.size > 0;
  while (grew) {
    grew = false;
    for (const [path, definition] of Object.entries(tokenDefinitions)) {
      if (dependent.has(path) || definition.kind !== 'reference') continue;
      if (definition.references.some((ref) => dependent.has(ref.path))) {
        dependent.add(path);
        grew = true;
      }
    }
  }
  const declarations: Record<string, string> = {};
  for (const path of dependent) {
    if (modeAliases.has(path)) continue;
    const varName = variableMap[path];
    const value = varName === undefined ? undefined : rootVariables[varName];
    if (value !== undefined) declarations[varName] = value;
  }
  return sortRecordByKey(declarations);
}

function assertNoDroppedReferences(
  tokenDefinitions: Record<string, TokenDefinition>,
  flatTokenMap: Record<string, string>,
  droppedTokenPaths: Map<string, string>,
  extendProvenance: Map<string, number>
): void {
  if (droppedTokenPaths.size === 0) return;
  const known = new Set(Object.keys(flatTokenMap));
  const violations: string[] = [];
  const droppedNamed = new Set<string>();
  for (const [tokenPath, definition] of Object.entries(tokenDefinitions)) {
    if (definition.kind !== 'reference') continue;
    for (const reference of definition.references) {
      if (known.has(reference.path)) continue;
      const scale = droppedTokenPaths.get(reference.path);
      if (scale === undefined) continue;
      const provenanceIndex = extendProvenance.get(tokenPath);
      const origin =
        provenanceIndex === undefined
          ? 'builder state'
          : `extended theme #${provenanceIndex}`;
      violations.push(
        `'${tokenPath}' (${origin}) references '{${reference.path}}', dropped by addScale({ name: '${scale}', replace: true })`
      );
      droppedNamed.add(reference.path);
    }
  }
  if (violations.length > 0) {
    throw new Error(
      `build: dangling token reference(s) after explicit scale replacement — ${violations.join(
        '; '
      )}. Dropped keys: ${[...droppedNamed].sort().join(', ')}.`
    );
  }
}

const UNRESOLVED_REF_RE = /\{[^}]+\}/;

const VAR_REF_NAME_RE = /var\(\s*(--[\w-]+)/g;

function varRefNames(value: string): string[] {
  const names: string[] = [];
  for (const match of value.matchAll(VAR_REF_NAME_RE)) {
    names.push(match[1]);
  }
  return names;
}

function omitUnresolvedDeclarations(
  variables: Record<string, string>,
  modeVariables: Record<string, Record<string, string>>
): {
  emittableVariables: Record<string, string>;
  emittableModeVariables: Record<string, Record<string, string>>;
  omitted: string[];
} {
  const omitted: string[] = [];
  const emittableVariables: Record<string, string> = {};
  const droppedRoot = new Set<string>();
  for (const [varName, value] of Object.entries(variables)) {
    if (UNRESOLVED_REF_RE.test(value)) {
      omitted.push(varName);
      droppedRoot.add(varName);
    } else {
      emittableVariables[varName] = value;
    }
  }
  let rootChanged = true;
  while (rootChanged) {
    rootChanged = false;
    for (const [varName, value] of Object.entries(emittableVariables)) {
      if (varRefNames(value).some((name) => droppedRoot.has(name))) {
        delete emittableVariables[varName];
        droppedRoot.add(varName);
        omitted.push(varName);
        rootChanged = true;
      }
    }
  }

  const emittableModeVariables: Record<string, Record<string, string>> = {};
  for (const [modeName, modeVars] of Object.entries(modeVariables)) {
    const kept: Record<string, string> = {};
    const droppedInMode = new Set<string>();
    const dropFromMode = (varName: string): void => {
      omitted.push(`${varName} ([data-color-mode="${modeName}"])`);
      droppedInMode.add(varName);
    };
    for (const [varName, value] of Object.entries(modeVars)) {
      if (UNRESOLVED_REF_RE.test(value)) {
        dropFromMode(varName);
      } else {
        kept[varName] = value;
      }
    }
    const dangling = (name: string): boolean =>
      (droppedInMode.has(name) || droppedRoot.has(name)) &&
      !(name in kept) &&
      !(name in emittableVariables);
    let modeChanged = true;
    while (modeChanged) {
      modeChanged = false;
      for (const [varName, value] of Object.entries(kept)) {
        if (varRefNames(value).some(dangling)) {
          delete kept[varName];
          dropFromMode(varName);
          modeChanged = true;
        }
      }
    }
    emittableModeVariables[modeName] = kept;
  }
  return { emittableVariables, emittableModeVariables, omitted };
}

function parseTokenDefinition(rawValue: string): TokenDefinition {
  const references: TokenReference[] = [];
  for (const match of rawValue.matchAll(TOKEN_REF_RE)) {
    const ref = match[1];
    const slashIdx = ref.indexOf('/');
    references.push(
      slashIdx === -1
        ? { path: ref }
        : { path: ref.slice(0, slashIdx), opacity: ref.slice(slashIdx + 1) }
    );
  }
  if (references.length === 0) return { kind: 'literal', value: rawValue };
  return { kind: 'reference', value: rawValue, references };
}

const EMITTER_VERSION = 2;

interface SystemEmissionConfig {
  initialMode?: string;
  systemPreference?: SystemPreferenceConfig;
  browserColorScheme?: BrowserColorSchemeConfig;
}

function buildVariableCss(
  rootVariables: Record<string, string>,
  breakpointVariables: Record<string, string>,
  modeVariables: Record<string, Record<string, string>>,
  modeDependents: Record<string, string>,
  systemEmission: SystemEmissionConfig = {}
): string {
  const { initialMode, systemPreference, browserColorScheme } = systemEmission;
  const parts: string[] = [];

  const rootLines: string[] = [];
  for (const [varName, value] of Object.entries(rootVariables)) {
    rootLines.push(`  ${varName}: ${value};`);
  }
  for (const [varName, value] of Object.entries(breakpointVariables)) {
    rootLines.push(`  ${varName}: ${value};`);
  }
  if (browserColorScheme && initialMode) {
    const initialScheme = browserColorScheme[initialMode];
    if (initialScheme) rootLines.push(`  color-scheme: ${initialScheme};`);
  }
  if (rootLines.length > 0) {
    parts.push(`:root {\n${rootLines.join('\n')}\n}`);
  }

  const modeDeclarations = (modeName: string): [string, string][] => {
    const declarations = Object.entries(modeVariables[modeName] ?? {});
    const scheme = browserColorScheme?.[modeName];
    if (scheme) declarations.push(['color-scheme', scheme]);
    return declarations;
  };
  const lines = (declarations: [string, string][], indent: string) =>
    declarations.map(([name, value]) => `${indent}${name}: ${value};`);
  const preferences = systemPreference
    ? (['light', 'dark'] as const)
        .map((scheme) => ({ scheme, mode: systemPreference[scheme] }))
        .filter(({ mode }) => modeDeclarations(mode).length > 0)
    : [];
  const mediaRule = ({ scheme, mode }: (typeof preferences)[number]) =>
    `@media (prefers-color-scheme: ${scheme}) {\n  :root:not([data-color-mode]) {\n${lines(modeDeclarations(mode), '    ').join('\n')}\n  }\n}`;
  const initial = preferences.find(({ mode }) => mode === initialMode);
  const other = preferences.find(({ mode }) => mode !== initialMode);
  const otherNames =
    other && new Set(modeDeclarations(other.mode).map(([name]) => name));
  const foldedMode =
    initial &&
    otherNames &&
    modeDeclarations(initial.mode).every(([name]) => otherNames.has(name))
      ? initial.mode
      : undefined;

  if (foldedMode !== undefined && other) {
    parts.push(
      `[data-color-mode="${foldedMode}"],\n:root:not([data-color-mode]) {\n${lines(modeDeclarations(foldedMode), '  ').join('\n')}\n}`,
      mediaRule(other)
    );
  } else {
    for (const preference of preferences) parts.push(mediaRule(preference));
  }

  for (const modeName of Object.keys(modeVariables)) {
    if (modeName === foldedMode) continue;
    const modeLines = lines(modeDeclarations(modeName), '  ');
    if (modeLines.length > 0) {
      parts.push(
        `[data-color-mode="${modeName}"] {\n${modeLines.join('\n')}\n}`
      );
    }
  }

  const dependentLines: string[] = [];
  for (const [varName, value] of Object.entries(modeDependents)) {
    dependentLines.push(`  ${varName}: ${value};`);
  }
  if (dependentLines.length > 0) {
    parts.push(`[data-color-mode] {\n${dependentLines.join('\n')}\n}`);
  }

  return parts.join('\n\n');
}
