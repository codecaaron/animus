import { color } from '@animus-ui/core/groups';
import { createSystem, createTheme } from '@animus-ui/react';

export const theme = createTheme()
  .addColors({ gray: { 100: '#f5f5f5', 900: '#171717' } })
  .addColorModes('light', {
    light: { ink: 'gray.900' },
    dark: { ink: 'gray.100' },
  })
  .build();

export const ds = createSystem().addGroup('color', color).build(theme).seal();
