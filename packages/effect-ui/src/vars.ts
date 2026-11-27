/**
 * Typed CSS custom properties for `@animus-ui/effect-ui`:
 * - `defineVars(scope, defs)` for family-scoped design-system CSS variables
 * - `kitVars` for all 46 runtime CSS custom properties written by `@effect/ui-kit`
 */

export type CssVarSyntax =
  | '<length>'
  | '<length-percentage>'
  | '<percentage>'
  | '<number>'
  | '<integer>'
  | '<color>'
  | '<angle>'
  | '<time>'
  | '*';

export interface CssVarDescriptor<
  Name extends `--${string}` = `--${string}`,
  Syntax extends CssVarSyntax = CssVarSyntax,
  Inherits extends boolean = boolean,
  External extends boolean = boolean,
> {
  readonly name: Name;
  readonly ref: `var(${Name})`;
  readonly syntax: Syntax;
  readonly inherits: Inherits;
  readonly external: External;
  readonly initialValue?: string | undefined;
  fallback<const Fallback extends string>(
    value: Fallback
  ): `var(${Name}, ${Fallback})`;
}

export interface CssVarDefinitionInput {
  readonly syntax: CssVarSyntax;
  readonly inherits: boolean;
  readonly initialValue?: string | undefined;
}

export interface CssPropertyDescriptor {
  readonly syntax: CssVarSyntax;
  readonly inherits: boolean;
  readonly initialValue?: string | undefined;
}

function buildPropertyDescriptor(
  syntax: CssVarSyntax,
  inherits: boolean,
  initialValue?: string
): CssPropertyDescriptor {
  if (initialValue !== undefined) {
    return { syntax, inherits, initialValue };
  }
  return { syntax, inherits };
}

function makeVarRef<
  const Name extends `--${string}`,
  const Syntax extends CssVarSyntax,
  const Inherits extends boolean,
  const External extends boolean,
>(
  name: Name,
  syntax: Syntax,
  inherits: Inherits,
  external: External,
  initialValue?: string
): CssVarDescriptor<Name, Syntax, Inherits, External> {
  const ref: `var(${Name})` = `var(${name})`;
  const fallback = <const Fallback extends string>(
    value: Fallback
  ): `var(${Name}, ${Fallback})` => `var(${name}, ${value})`;
  if (initialValue !== undefined) {
    return Object.freeze({
      name,
      ref,
      syntax,
      inherits,
      external,
      initialValue,
      fallback,
    });
  }
  return Object.freeze({
    name,
    ref,
    syntax,
    inherits,
    external,
    fallback,
  });
}

function kitVar<
  const Name extends `--${string}`,
  const Syntax extends CssVarSyntax,
  const Inherits extends boolean = true,
>(
  name: Name,
  syntax: Syntax,
  inherits?: Inherits,
  initialValue?: string
): CssVarDescriptor<Name, Syntax, Inherits, true> {
  // SAFETY: when `inherits` is omitted, `Inherits` defaults to `true`,
  // matching `inherits ?? true`.
  const resolvedInherits = (inherits ?? true) as Inherits;
  return makeVarRef(name, syntax, resolvedInherits, true, initialValue);
}

type ToKebab<S extends string> = S extends `${infer Head}${infer Tail}`
  ? Head extends Uppercase<Head>
    ? Head extends Lowercase<Head>
      ? `${Head}${ToKebab<Tail>}`
      : `-${Lowercase<Head>}${ToKebab<Tail>}`
    : `${Head}${ToKebab<Tail>}`
  : S;

function toKebabCase(input: string): string {
  return input.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export interface AnyDefinedVars {
  readonly $scope: string;
  readonly $names: readonly `--${string}`[];
  $propertyDescriptors(): Readonly<Record<string, CssPropertyDescriptor>>;
}

export type DefinedVars<
  Scope extends string,
  Defs extends Readonly<Record<string, CssVarDefinitionInput>>,
> = {
  readonly [K in keyof Defs & string]: CssVarDescriptor<
    `--${Scope}-${ToKebab<K>}`,
    Defs[K]['syntax'],
    Defs[K]['inherits'],
    false
  >;
} & {
  readonly $scope: Scope;
  readonly $names: readonly `--${Scope}-${ToKebab<keyof Defs & string>}`[];
  $propertyDescriptors(): Readonly<Record<string, CssPropertyDescriptor>>;
};

/**
 * Declares typed, family-scoped CSS custom properties (`--{scope}-{name}`).
 *
 * Each property carries `.name` (declaration key), `.ref` (`var(--...)`),
 * `.fallback(...)`, and `@property` syntax/inheritance metadata so writers
 * and readers across a `compose()` family stay in sync without React Context.
 */
export function defineVars<
  const Scope extends string,
  const Defs extends Readonly<Record<string, CssVarDefinitionInput>>,
>(scope: Scope, defs: Defs): DefinedVars<Scope, Defs> {
  const entries: Record<string, CssVarDescriptor> = {};
  const names: string[] = [];
  const descriptors: Record<string, CssPropertyDescriptor> = {};

  for (const [key, def] of Object.entries(defs)) {
    // SAFETY: template literal always begins with `--`.
    const cssName = `--${scope}-${toKebabCase(key)}` as `--${string}`;
    names.push(cssName);
    entries[key] = makeVarRef(
      cssName,
      def.syntax,
      def.inherits,
      false,
      def.initialValue
    );
    const bareName = cssName.slice(2);
    descriptors[bareName] = buildPropertyDescriptor(
      def.syntax,
      def.inherits,
      def.initialValue
    );
  }

  const frozenNames = Object.freeze(names);
  const frozenDescriptors = Object.freeze(descriptors);

  // SAFETY: `entries` populates every key of `Defs` with the exact
  // `CssVarDescriptor` shape, plus `$scope`, `$names`, and `$propertyDescriptors`.
  return Object.freeze({
    ...entries,
    $scope: scope,
    $names: frozenNames,
    $propertyDescriptors: () => frozenDescriptors,
  }) as DefinedVars<Scope, Defs>;
}

/**
 * Typed manifest of all runtime CSS custom properties emitted by `@effect/ui-kit`,
 * organized by component and part, with CSS `@property` syntax & inheritance metadata.
 *
 * All entries are marked `external: true` (host-written by `@effect/ui-kit`).
 */
export const kitVars = Object.freeze({
  accordion: Object.freeze({
    panel: Object.freeze({
      height: kitVar('--accordion-panel-height', '<length>'),
      width: kitVar('--accordion-panel-width', '<length>'),
    }),
  }),
  collapsible: Object.freeze({
    panel: Object.freeze({
      height: kitVar('--collapsible-panel-height', '<length>'),
      width: kitVar('--collapsible-panel-width', '<length>'),
    }),
  }),
  dialog: Object.freeze({
    popup: Object.freeze({
      nestedDialogs: kitVar('--nested-dialogs', '<number>', true, '0'),
    }),
  }),
  drawer: Object.freeze({
    popup: Object.freeze({
      nestedDrawers: kitVar('--nested-drawers', '<number>', true, '0'),
      height: kitVar('--drawer-height', '<length>'),
      frontmostHeight: kitVar('--drawer-frontmost-height', '<length>'),
      keyboardInset: kitVar('--drawer-keyboard-inset', '<length>', true, '0px'),
      snapPointOffset: kitVar('--drawer-snap-point-offset', '<length>'),
      swipeMovementX: kitVar('--drawer-swipe-movement-x', '<length>'),
      swipeMovementY: kitVar('--drawer-swipe-movement-y', '<length>'),
      swipeProgress: kitVar('--drawer-swipe-progress', '<number>', true, '0'),
      swipeStrength: kitVar('--drawer-swipe-strength', '<number>', true, '0'),
    }),
  }),
  positioner: Object.freeze({
    anchorWidth: kitVar('--anchor-width', '<length>'),
    anchorHeight: kitVar('--anchor-height', '<length>'),
    availableWidth: kitVar('--available-width', '<length>'),
    availableHeight: kitVar('--available-height', '<length>'),
    transformOrigin: kitVar('--transform-origin', '*'),
    width: kitVar('--positioner-width', '<length>'),
    height: kitVar('--positioner-height', '<length>'),
    popupWidth: kitVar('--popup-width', '<length>'),
    popupHeight: kitVar('--popup-height', '<length>'),
    arrowX: kitVar('--ui-kit-arrow-x', '<length>'),
    arrowY: kitVar('--ui-kit-arrow-y', '<length>'),
  }),
  scrollArea: Object.freeze({
    root: Object.freeze({
      cornerWidth: kitVar('--scroll-area-corner-width', '<length>'),
      cornerHeight: kitVar('--scroll-area-corner-height', '<length>'),
    }),
    viewport: Object.freeze({
      overflowXStart: kitVar(
        '--scroll-area-overflow-x-start',
        '<length>',
        false,
        '0px'
      ),
      overflowXEnd: kitVar(
        '--scroll-area-overflow-x-end',
        '<length>',
        false,
        '0px'
      ),
      overflowYStart: kitVar(
        '--scroll-area-overflow-y-start',
        '<length>',
        false,
        '0px'
      ),
      overflowYEnd: kitVar(
        '--scroll-area-overflow-y-end',
        '<length>',
        false,
        '0px'
      ),
    }),
    scrollbar: Object.freeze({
      thumbWidth: kitVar('--scroll-area-thumb-width', '<length>'),
      thumbHeight: kitVar('--scroll-area-thumb-height', '<length>'),
    }),
  }),
  slider: Object.freeze({
    thumb: Object.freeze({
      position: kitVar('--slider-thumb-position', '<percentage>'),
    }),
    indicator: Object.freeze({
      start: kitVar('--slider-indicator-start', '<percentage>'),
      size: kitVar('--slider-indicator-size', '<percentage>'),
    }),
  }),
  tabs: Object.freeze({
    indicator: Object.freeze({
      left: kitVar('--active-tab-left', '<length>'),
      right: kitVar('--active-tab-right', '<length>'),
      top: kitVar('--active-tab-top', '<length>'),
      bottom: kitVar('--active-tab-bottom', '<length>'),
      width: kitVar('--active-tab-width', '<length>'),
      height: kitVar('--active-tab-height', '<length>'),
    }),
  }),
  toast: Object.freeze({
    root: Object.freeze({
      height: kitVar('--toast-height', '<length>'),
      frontmostHeight: kitVar('--toast-frontmost-height', '<length>'),
      index: kitVar('--toast-index', '<integer>', true, '0'),
      offsetY: kitVar('--toast-offset-y', '<length>', true, '0px'),
    }),
  }),
  virtualKeyboard: Object.freeze({
    inset: kitVar('--keyboard-inset', '<length>', true, '0px'),
  }),
});

export type KitVars = typeof kitVars;

interface KitVarGroup {
  readonly [key: string]: CssVarDescriptor | KitVarGroup;
}

function isVarDescriptor(
  value: CssVarDescriptor | KitVarGroup
): value is CssVarDescriptor {
  return 'name' in value && 'ref' in value && 'syntax' in value;
}

function collectDescriptors(node: KitVarGroup, out: CssVarDescriptor[]): void {
  for (const value of Object.values(node)) {
    if (isVarDescriptor(value)) {
      out.push(value);
    } else {
      collectDescriptors(value, out);
    }
  }
}

const ALL_KIT_VAR_DESCRIPTORS: readonly CssVarDescriptor[] = (() => {
  const list: CssVarDescriptor[] = [];
  collectDescriptors(kitVars, list);
  return Object.freeze(list);
})();

/** Every CSS custom property name written by `@effect/ui-kit` (unprefixed `--*`). */
export const effectUiKitVarNames: readonly string[] = Object.freeze(
  ALL_KIT_VAR_DESCRIPTORS.map((entry) => entry.name)
);

/**
 * `@property` descriptors for `@effect/ui-kit` CSS variables (keyed by bare name
 * without `--`), suitable for `createTheme().declareContextualVars(...)`.
 */
export const effectUiKitPropertyDescriptors: Readonly<
  Record<string, CssPropertyDescriptor>
> = Object.freeze(
  Object.fromEntries(
    ALL_KIT_VAR_DESCRIPTORS.map((entry) => [
      entry.name.slice(2),
      buildPropertyDescriptor(entry.syntax, entry.inherits, entry.initialValue),
    ])
  )
);
