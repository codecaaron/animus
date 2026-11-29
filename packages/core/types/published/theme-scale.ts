import { createTheme } from '@animus-ui/core';

import type { Assert, Equal } from '../../../react/types/published/guards';

type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Hue = `hue${0 | 1 | 2 | 3 | 4}${Digit}`;
type Step = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;

type Palette = { [H in Hue]: { [S in Step]: `#${string}` } };

type Role<Name extends string, Target extends Step> = {
  [H in Hue as `${H}${Name}`]: `${H}.${Target}`;
};

type Roles<
  Fg extends Step,
  Bg extends Step,
  Line extends Step,
  Muted extends Step,
> = Role<'Fg', Fg> & Role<'Bg', Bg> & Role<'Line', Line> & Role<'Muted', Muted>;

type Accents<Accent extends Step> = { [H in Hue]: `${H}.${Accent}` };

declare const palette: Palette;
declare const lightRoles: Roles<900, 50, 200, 600>;
declare const darkRoles: Roles<50, 900, 700, 300>;
declare const dimmedRoles: Roles<100, 800, 600, 400>;
declare const contrastRoles: Roles<900, 50, 900, 800>;
declare const lightAccents: Accents<500>;
declare const darkAccents: Accents<300>;

const built = createTheme()
  .addColors(palette)
  .addColorModes('light', {
    light: {
      ...lightRoles,
      accent: lightAccents,
      surface: { _: 'hue00.50', raised: 'hue00.100', sunken: 'hue00.200' },
    },
    dark: {
      ...darkRoles,
      accent: darkAccents,
      surface: { _: 'hue00.900', raised: 'hue00.800', sunken: 'hue00.700' },
    },
    dimmed: {
      ...dimmedRoles,
      accent: darkAccents,
      surface: { _: 'hue00.800', raised: 'hue00.700', sunken: 'hue00.600' },
    },
    contrast: {
      ...contrastRoles,
      accent: lightAccents,
      surface: {
        _: '#ffffff',
        // @ts-expect-error
        raised: 'hue00.950',
        sunken: 'hue49.900',
      },
    },
  })
  .build();

export type _ScaleAliases = [
  Assert<Equal<(typeof built.colors)['hue49Muted'], string>>,
  Assert<Equal<(typeof built.colors)['accent.hue49'], string>>,
  Assert<Equal<(typeof built.colors)['surface.raised'], string>>,
];
