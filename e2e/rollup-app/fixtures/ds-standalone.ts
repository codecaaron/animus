import { createSystem, createTheme } from '@animus-ui/react';

export const theme = createTheme()
  .addColors({ gray: { 100: '#f5f5f5' } })
  .build();

export const ds = createSystem()
  .addGroup('color', {
    color: { property: 'color', scale: 'colors' },
  })
  .build(theme)
  .seal();
