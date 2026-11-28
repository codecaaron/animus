import { createTheme } from '@animus-ui/core';

const breakpoints = { sm: 768, lg: 1200 } as const;

const colors = { ink: '#101014', bone: '#f5f2ea', ash: '#8a8a8a' } as const;

const modes = {
  paper: { fg: 'ink', bg: 'bone', muted: 'ash' },
  midnight: { fg: 'bone', bg: 'ink', muted: 'ash' },
};

export const undeclaredSystemPreferenceMode = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes, {
    systemPreference: {
      light: 'paper',
      // @ts-expect-error — an undeclared mode is also a build error
      dark: 'nocturne',
    },
  });

export const systemAsSystemPreferenceMode = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes, {
    systemPreference: {
      light: 'paper',
      // @ts-expect-error — 'system' is never a declared mode name
      dark: 'system',
    },
  });

export const missingDarkAxis = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes, {
    // @ts-expect-error — the option type forbids the missing dark axis
    systemPreference: { light: 'paper' },
  });

export const undeclaredBrowserColorSchemeMode = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes, {
    browserColorScheme: {
      paper: 'light',
      midnight: 'dark',
      // @ts-expect-error — an undeclared mode is also a build error
      nocturne: 'dark',
    },
  });

const base = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes, {
    systemPreference: { light: 'paper', dark: 'midnight' },
    browserColorScheme: { paper: 'light', midnight: 'dark' },
  })
  .build();

export const earlierCallModes = createTheme()
  .from(base)
  .addColorModes(
    'paper',
    { sepia: { fg: 'ash', bg: 'bone' } },
    {
      // @ts-expect-error — the option type is local to one addColorModes call
      systemPreference: { light: 'paper', dark: 'midnight' },
      browserColorScheme: { sepia: 'normal' },
    }
  );

const built = createTheme()
  .addBreakpoints(breakpoints)
  .addColors(colors)
  .addColorModes('paper', modes)
  .build();

// @ts-expect-error — modes is runtime-only, not on BuiltTheme type
export const builtModes = built.modes;

// @ts-expect-error — mode is runtime-only, not on BuiltTheme type
export const builtMode = built.mode;

export const contextualVarsBeforeColors = createTheme()
  .addBreakpoints(breakpoints)
  // @ts-expect-error — type correctly rejects: colors not added yet
  .declareContextualVars({ colors: ['bg'] });

export const nestedNonColor = createTheme().addColors({
  // @ts-expect-error — addColors rejects a nested non-color value
  nested: { deep: { invalid: 123 } },
});
