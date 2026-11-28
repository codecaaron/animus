import { createTheme } from '@animus-ui/core';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type {
  ContextualVarRegistration,
  SerializedTheme,
  ThemeManifest,
} from '@animus-ui/core';

const colored = createTheme()
  .addBreakpoints({ sm: 768, lg: 1200 })
  .addColors({ ink: '#101014', bone: '#f5f2ea', brand: { 500: '#2563eb' } });

const built = colored
  .addColorModes('paper', {
    paper: { fg: 'ink', surface: { _: 'bone', raised: 'ink' } },
    midnight: { fg: 'bone', surface: { _: 'ink', raised: 'bone' } },
  })
  .addScale({ name: 'space', values: { 4: '0.25rem', 8: '0.5rem' } })
  .addScale({ name: 'radii', emit: true, values: { sm: '2px', lg: '8px' } })
  .declareContextualVars(
    { colors: ['accent'] },
    { accent: { syntax: '<color>', inherits: true } }
  )
  .build();

const manifest = built.manifest;
const serialized = built.serialize();
const ref = built.varRef('colors.ink');

export type _Built = [
  Assert<
    Equal<
      keyof typeof built.colors,
      | 'ink'
      | 'bone'
      | 'brand.500'
      | 'fg'
      | 'surface'
      | 'surface.raised'
      | 'accent'
    >
  >,
  Assert<Equal<typeof built.colors.ink, '#101014'>>,
  Assert<Equal<typeof built.colors.fg, string>>,
  Assert<Equal<typeof built.colors.accent, `var(--${string})`>>,
  Assert<Equal<keyof typeof built.space, 4 | 8>>,
  Assert<Equal<keyof typeof built.radii, 'sm' | 'lg'>>,
  Assert<Equal<typeof built.breakpoints, { sm: number; lg: number }>>,
  Assert<Equal<typeof built.__emitted, { colors: true; radii: true }>>,
  Assert<Equal<typeof manifest, ThemeManifest>>,
  Assert<Equal<typeof serialized, SerializedTheme>>,
  Assert<Equal<typeof ref, string | undefined>>,
  Assert<
    Equal<
      keyof SerializedTheme,
      | 'scalesJson'
      | 'variableMapJson'
      | 'variableCss'
      | 'contextualVarsJson'
      | 'declarationScalesJson'
      | 'propertyRecordsJson'
    >
  >,
  Assert<Equal<ThemeManifest['modes'], Record<string, Record<string, string>>>>,
  Assert<Equal<ThemeManifest['manifestVersion'], 2 | undefined>>,
  Assert<
    Equal<
      ContextualVarRegistration,
      { syntax: string; inherits: boolean; initialValue?: string }
    >
  >,
];

export const refs = [
  built.varRef('colors.surface'),
  built.varRef('colors.brand.500'),
  built.varRef('space.4'),
  built.varRef('radii.sm'),
];

// @ts-expect-error
export const refUnknownToken = built.varRef('colors.missing');
// @ts-expect-error
export const refUnknownScale = built.varRef('sizes.sm');
// @ts-expect-error
export const refStructuralKey = built.varRef('breakpoints.sm');

// @ts-expect-error
export const colorValue = createTheme().addColors({ ink: 12 });
// @ts-expect-error
export const breakpointValue = createTheme().addBreakpoints({ sm: '768px' });
export const structuralScale = createTheme().addScale({
  // @ts-expect-error
  name: 'breakpoints',
  values: { sm: 1 },
});
export const scaleOption = createTheme().addScale({
  name: 'space',
  values: { 4: '4px' },
  // @ts-expect-error
  emitted: true,
});
export const scaleValue = createTheme().addScale({
  name: 'z',
  // @ts-expect-error
  values: { a: [] },
});
// @ts-expect-error
export const extendUnknownScale = colored.extendScale('space', () => ({}));
export const extended = colored.extendScale('colors', (tokens) => ({
  shadow: tokens.ink,
}));
export type _Extended = Assert<
  Equal<ReturnType<typeof extended.build>['colors']['shadow'], '#101014'>
>;
export const contextualUnknownScale = colored.declareContextualVars({
  // @ts-expect-error
  space: ['gap'],
});
export const registrationMissingInherits = colored.declareContextualVars(
  { colors: ['accent'] },
  // @ts-expect-error
  { accent: { syntax: '<color>' } }
);
export const registrationName = colored.declareContextualVars(
  { colors: ['accent'] },
  // @ts-expect-error
  { other: { syntax: '<color>', inherits: true } }
);
export const basedOnUnknownMode = colored.addColorModes(
  'paper',
  { paper: { fg: 'ink' } },
  // @ts-expect-error
  { basedOn: { nocturne: 'paper' } }
);
export const declarationMember = createTheme().addDeclarationScale({
  name: 'looks',
  // @ts-expect-error
  values: { loud: { backgroundColor: true } },
});
export const modeUnknownToken = colored.addColorModes('paper', {
  // @ts-expect-error
  paper: { fg: 'nope' },
});
export const modeNonStringAlias = colored.addColorModes('paper', {
  // @ts-expect-error
  paper: { fg: 12 },
});
export const modeNestedUnknownToken = colored.addColorModes('paper', {
  // @ts-expect-error
  paper: { surface: { _: 'nope' } },
});
export const modeUnknownInitial = colored.addColorModes(
  // @ts-expect-error
  'nocturne',
  { paper: { fg: 'ink' } }
);
export const basedOnUnknownBase = colored.addColorModes(
  'paper',
  { paper: { fg: 'ink' }, midnight: { fg: 'bone' } },
  // @ts-expect-error
  { basedOn: { midnight: 'nocturne' } }
);
const moded = colored.addColorModes('paper', {
  paper: { fg: 'ink', surface: { _: 'bone', raised: 'ink' } },
  midnight: { fg: 'bone', surface: { _: 'ink', raised: 'bone' } },
});
export const modeOnPalette = moded.addColorModes('paper', {
  paper: { line: 'brand.500' },
  midnight: { line: 'ink' },
});
export const modeOnModeAlias = moded.addColorModes('paper', {
  // @ts-expect-error
  paper: { line: 'fg' },
  midnight: { line: 'ink' },
});
export const modeOnNestedModeAlias = moded.addColorModes('paper', {
  paper: { line: 'ink' },
  // @ts-expect-error
  midnight: { line: 'surface.raised' },
});
export const modeAccepted = colored
  .addColorModes(
    'paper',
    {
      paper: { fg: 'brand.500', glow: 'light-dark(#fff, #000)' },
      midnight: { fg: '#f5f2ea', glow: 'contrast-color(#2563eb)' },
    },
    { basedOn: { midnight: 'paper' } }
  )
  .addColorModes(
    'midnight',
    { sepia: { fg: 'bone' } },
    { basedOn: { sepia: 'midnight' } }
  );

const inheriting = createTheme().extend(built);
export const inheritedInitial = inheriting.addColorModes('midnight', {
  paper: { line: 'ink' },
  midnight: { line: 'bone' },
});
export const inheritedUnknownInitial = inheriting.addColorModes(
  // @ts-expect-error
  'papr',
  { paper: { line: 'ink' } }
);
export const inheritedAliasTarget = inheriting.addColorModes('paper', {
  // @ts-expect-error
  paper: { line: 'fg' },
  midnight: { line: 'ink' },
});
export const inheritedUncovered = inheriting.addColorModes('paper', {
  // @ts-expect-error
  sepia: { line: 'ink' },
});
export const inheritedCovered = inheriting.addColorModes('paper', {
  sepia: { fg: 'ink', surface: { _: 'bone', raised: 'ink' } },
});
export const inheritedBasedOn = inheriting.addColorModes(
  'paper',
  { sepia: { line: 'ink' } },
  { basedOn: { sepia: 'midnight' } }
);
export const fromUnknownInitial = createTheme()
  .from(built)
  // @ts-expect-error
  .addColorModes('papr', { paper: { line: 'ink' } });

const uneven = createTheme()
  .addColors({ ink: '#101014', bone: '#f5f2ea' })
  .addColorModes('light', {
    light: { bg: 'bone', fg: 'ink', surface: { _: 'bone', raised: 'ink' } },
    dark: { bg: 'ink', surface: 'ink' },
  })
  .build();
export type _UnevenAliases = Assert<
  Equal<
    keyof typeof uneven.colors,
    'ink' | 'bone' | 'bg' | 'fg' | 'surface' | 'surface.raised'
  >
>;
export const unevenUncovered = createTheme()
  .extend(uneven)
  .addColorModes('light', {
    // @ts-expect-error
    hc: { bg: 'ink', surface: 'ink' },
  });
export const unevenNestedUncovered = createTheme()
  .extend(uneven)
  .addColorModes('light', {
    // @ts-expect-error
    hc: { bg: 'ink', fg: 'bone', surface: 'ink' },
  });
export const unevenCovered = createTheme()
  .extend(uneven)
  .addColorModes('light', {
    hc: { bg: 'ink', fg: 'bone', surface: { _: 'ink', raised: 'bone' } },
  });

declare const untypedSource: any;
export const untypedInherited = createTheme()
  .extend(untypedSource)
  .addColorModes('dark', { hc: { bg: '#000' } }, { basedOn: { hc: 'dark' } });
declare const olderSource: Omit<typeof uneven, '__colorModes'>;
export const olderInherited = createTheme()
  .extend(olderSource)
  .addColorModes('dark', { hc: { bg: '#000' } }, { basedOn: { hc: 'dark' } });
