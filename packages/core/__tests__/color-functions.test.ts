import { expect, it } from 'vitest';

import { createTheme } from '../src';

it('admits light-dark() and contrast-color() as colour values and emits them unchanged', () => {
  const theme = createTheme()
    .addColors({
      fg: 'light-dark(#101014, #f5f2ea)',
      onBrand: 'contrast-color(#2563eb)',
    })
    .addColorModes('paper', {
      paper: { ink: 'light-dark(#111, #eee)' },
      midnight: { ink: 'contrast-color(oklch(0.5 0.1 200))' },
    })
    .build();

  const css = theme.manifest.variableCss;
  expect(css).toContain('--color-fg: light-dark(#101014, #f5f2ea);');
  expect(css).toContain('--color-onBrand: contrast-color(#2563eb);');
  expect(css).toContain('--color-ink: light-dark(#111, #eee);');
  expect(css).toContain('--color-ink: contrast-color(oklch(0.5 0.1 200));');
});
