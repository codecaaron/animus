import { color, space } from '@animus-ui/core/groups';
import { createSystem, createTheme } from '@animus-ui/react';

export const theme = createTheme()
  .addColors({
    brand: { 600: '#0b5fff' },
    gray: { 100: '#f5f5f5', 900: '#171717' },
    accent: '#0b5fff',
  })
  .addColorModes('light', {
    light: { ink: 'gray.900', paper: 'gray.100' },
    dark: { ink: 'gray.100', paper: 'gray.900' },
  })
  .build();

export const ds = createSystem()
  .addGroup('color', color)
  .addGroup('space', space)
  .build(theme)
  .seal();
