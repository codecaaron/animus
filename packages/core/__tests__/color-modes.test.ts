import { expect, it } from 'vitest';

import { createTheme } from '../src';

const palette = () => createTheme().addColors({ ink: '#111', paper: '#fff' });

const modes = { light: { bg: 'paper' }, dark: { bg: 'ink' } } as const;

it('rejects an initial mode that neither the call nor an extended theme declares', () => {
  const base = palette().addColorModes('light', modes).build();
  expect(() => palette().addColorModes('ligth' as 'light', modes)).toThrowError(
    "initial mode 'ligth' is not a declared mode"
  );
  expect(() =>
    createTheme()
      .extend(base)
      .addColorModes(
        'dark',
        { sepia: { bg: 'ink' } },
        { basedOn: { sepia: 'light' } }
      )
  ).not.toThrow();
  expect(() =>
    createTheme()
      .extend(base)
      .addColorModes(
        'sepai' as 'sepia',
        { sepia: { bg: 'ink' } },
        { basedOn: { sepia: 'light' } }
      )
  ).toThrowError("initial mode 'sepai' is not a declared mode");
});

it('classifies the system pair for color-scheme when only systemPreference is set, and pins every other mode to normal', () => {
  const systemPreference = { light: 'light', dark: 'dark' } as const;
  const own = palette()
    .addColorModes(
      'dark',
      { ...modes, sepia: { bg: 'paper' } },
      { systemPreference }
    )
    .build().manifest.variableCss;
  const library = palette()
    .addColorModes('dark', modes, { systemPreference })
    .build();
  const inherited = createTheme()
    .extend(library)
    .addColorModes(
      'dark',
      { sepia: { bg: 'paper' } },
      {
        basedOn: { sepia: 'light' },
      }
    )
    .build().manifest.variableCss;
  for (const css of [own, inherited]) {
    expect(css).toMatch(/:root \{[^}]*color-scheme: dark;/);
    expect(css).toMatch(
      /\[data-color-mode="light"\] \{[^}]*color-scheme: light;/
    );
    expect(css).toMatch(
      /prefers-color-scheme: light\) \{\s*:root:not\(\[data-color-mode\]\) \{[^}]*color-scheme: light;/
    );
    expect(css).toMatch(
      /\[data-color-mode="sepia"\] \{[^}]*color-scheme: normal;/
    );
  }
});

it('leaves color-scheme unset when systemPreference maps both preferences to one mode', () => {
  const css = palette()
    .addColorModes(
      'light',
      { light: { bg: 'paper' }, brand: { bg: 'ink' } },
      { systemPreference: { light: 'light', dark: 'light' } }
    )
    .build().manifest.variableCss;
  expect(css).not.toMatch(/^\s*color-scheme:/m);
});

it("emits 'only light' and 'only dark' and checks them as light and dark against systemPreference", () => {
  const systemPreference = { light: 'light', dark: 'dark' } as const;
  const css = palette()
    .addColorModes('light', modes, {
      systemPreference,
      browserColorScheme: { light: 'only light', dark: 'only dark' },
    })
    .build().manifest.variableCss;
  expect(css).toMatch(/:root \{[^}]*color-scheme: only light;/);
  expect(css).toMatch(
    /\[data-color-mode="dark"\] \{[^}]*color-scheme: only dark;/
  );
  expect(() =>
    palette().addColorModes('light', modes, {
      systemPreference,
      browserColorScheme: { light: 'only dark', dark: 'only dark' },
    })
  ).toThrowError("classified 'only dark'; expected 'light'");
});

it('rejects a mode alias target that is not a colour leaf or a group default addressed by its name', () => {
  const grouped = () =>
    createTheme().addColors({
      ink: '#111',
      gray: { _: '#888', 100: '#eee' },
      blue: { 500: '#00f' },
    });
  expect(() =>
    grouped().addColorModes('a', { a: { bg: 'gray', fg: 'blue.500' } })
  ).not.toThrow();
  expect(() =>
    grouped().addColorModes('a', { a: { bg: 'gray._' as 'gray' } })
  ).toThrowError("mode 'a' alias 'bg' targets 'gray._'");
  expect(() =>
    grouped().addColorModes('a', { a: { surface: { _: 'blue' as 'gray' } } })
  ).toThrowError("mode 'a' alias 'surface' targets 'blue'");
});
