import { createSystem, createTheme } from '@animus-ui/core';
import { color, layout, space } from '@animus-ui/core/groups';

import type { ConditionsOf, SelectorsOf } from '@animus-ui/core';

export const theme = createTheme()
  .addBreakpoints({ sm: 768, lg: 1200 })
  .addScale({ name: 'space', values: { 0: '0', 4: '0.25rem', 8: '0.5rem' } })
  .addColors({ ink: '#111', paper: '#fff', brand: { _: '#00f', 500: '#00a' } })
  .build();

export const bundle = createSystem()
  .addGroup('space', space)
  .addGroup('colors', color)
  .addGroup('layout', layout)
  .addProps({ gutter: { property: 'gap', scale: { tight: '2px' } } } as const)
  .addConditions({ _wide: '@media (min-width: 80rem)' })
  .addSelectors({ _peerHover: '.peer:hover ~ &' })
  .build();

export const ds = bundle.seal();

type KitTheme = typeof theme;

declare module '@animus-ui/core' {
  interface Theme extends KitTheme {}
  interface Conditions extends Record<
    ConditionsOf<typeof bundle.system>,
    true
  > {}
  interface Selectors extends Record<SelectorsOf<typeof bundle.system>, true> {}
}
