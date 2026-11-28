import { createSystem, createTheme, createTransform } from '@animus-ui/react';

export const theme = createTheme()
  .addColors({ gray: { 100: '#f5f5f5' } })
  .build();

const badGlow = createTransform('badGlow', (value) => ({
  boxShadow: String(value),
}));

export const ds = createSystem()
  .addGroup('fx', {
    glow: {
      property: 'boxShadow',
      transform: badGlow,
    },
  })
  .build(theme)
  .seal();
