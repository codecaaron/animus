import { createSystem, createTheme } from '@animus-ui/core';

export const theme = /* @__PURE__ */ (() =>
  createTheme()
    .addColors({
      canary: { ink: '#123456' },
    })
    .build())();

export const ds = /* @__PURE__ */ (() => createSystem().build().seal())();
