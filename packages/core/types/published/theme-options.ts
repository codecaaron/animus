import { createTheme } from '@animus-ui/core';

const breakpoints = { sm: 768, lg: 1200 } as const;

const colors = { ink: '#101014', bone: '#f5f2ea', ash: '#8a8a8a' } as const;

const colored = createTheme().addBreakpoints(breakpoints).addColors(colors);

const modes = {
  paper: { fg: 'ink', bg: 'bone', muted: 'ash' },
  midnight: { fg: 'bone', bg: 'ink', muted: 'ash' },
};

export const undeclaredSystemPreferenceMode = colored.addColorModes(
  'paper',
  modes,
  {
    systemPreference: {
      light: 'paper',
      // @ts-expect-error
      dark: 'nocturne',
    },
  }
);

export const systemAsSystemPreferenceMode = colored.addColorModes(
  'paper',
  modes,
  {
    systemPreference: {
      light: 'paper',
      // @ts-expect-error
      dark: 'system',
    },
  }
);

export const missingDarkAxis = colored.addColorModes('paper', modes, {
  // @ts-expect-error
  systemPreference: { light: 'paper' },
});

export const undeclaredBrowserColorSchemeMode = colored.addColorModes(
  'paper',
  modes,
  {
    browserColorScheme: {
      paper: 'light',
      midnight: 'dark',
      // @ts-expect-error
      nocturne: 'dark',
    },
  }
);

const base = colored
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
      // @ts-expect-error
      systemPreference: { light: 'paper', dark: 'midnight' },
      browserColorScheme: { sepia: 'normal' },
    }
  );

const built = colored.addColorModes('paper', modes).build();

// @ts-expect-error
export const builtModes = built.modes;

// @ts-expect-error
export const builtMode = built.mode;

export const contextualVarsBeforeColors = createTheme()
  .addBreakpoints(breakpoints)
  // @ts-expect-error
  .declareContextualVars({ colors: ['bg'] });

export const nestedNonColor = createTheme().addColors({
  // @ts-expect-error
  nested: { deep: { invalid: 123 } },
});

export const onlySchemes = colored.addColorModes('paper', modes, {
  systemPreference: { light: 'paper', dark: 'midnight' },
  browserColorScheme: { paper: 'only light', midnight: 'only dark' },
});

export const unknownScheme = colored.addColorModes('paper', modes, {
  // @ts-expect-error
  browserColorScheme: { paper: 'only normal' },
});
