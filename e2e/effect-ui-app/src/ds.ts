import { createSystem, createTheme } from '@animus-ui/effect-ui';

export const theme = /* @__PURE__ */ (() =>
  createTheme()
    .addScale({
      name: 'space',
      values: {
        sm: '0.5rem',
        md: '1rem',
        lg: '1.5rem',
      },
    })
    .addColors({
      canary: {
        ink: '#123456',
        danger: '#b91c1c',
        surface: '#f8fafc',
      },
    })
    .build())();

export const ds = /* @__PURE__ */ (() =>
  createSystem()
    .addSelectors({
      _open: '&[data-open]',
      _closed: '&[data-closed]',
    })
    .addGroup('space', {
      p: { property: 'padding', scale: 'space' },
      m: { property: 'margin', scale: 'space' },
    })
    .build()
    .seal())();
