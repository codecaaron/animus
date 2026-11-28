import { createSystem } from '@animus-ui/core';
import * as groups from '@animus-ui/core/groups';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type { NamedTransform } from '@animus-ui/core';

export type _Groups = [
  Assert<
    Equal<
      keyof typeof groups,
      | 'background'
      | 'border'
      | 'color'
      | 'flex'
      | 'grid'
      | 'layout'
      | 'mode'
      | 'positioning'
      | 'shadows'
      | 'space'
      | 'transitions'
      | 'typography'
      | 'vars'
    >
  >,
  Assert<Equal<typeof groups.space.p.property, 'padding'>>,
  Assert<Equal<typeof groups.space.p.scale, 'space'>>,
  Assert<Equal<typeof groups.space.m.negative, true>>,
  Assert<
    Equal<
      typeof groups.space.mx.properties,
      readonly ['marginLeft', 'marginRight']
    >
  >,
  Assert<Equal<typeof groups.color.bg.property, 'backgroundColor'>>,
  Assert<Equal<typeof groups.color.bg.scale, 'colors'>>,
  Assert<Equal<typeof groups.color.bg.currentVar, '--current-bg'>>,
  Assert<Equal<typeof groups.layout.width.transform, NamedTransform>>,
];

// @ts-expect-error
export const unknownGroup: keyof typeof groups = 'spacing';
// @ts-expect-error
export const unknownProp = groups.space.padding;
// @ts-expect-error
groups.space.p.scale = 'space';

const ds = createSystem()
  .addGroup('space', groups.space)
  .addGroup('colors', groups.color)
  .build()
  .seal();

export type _Registered = [
  Assert<Equal<keyof typeof ds.groupRegistry, 'space' | 'colors'>>,
  Assert<
    Equal<'p' | 'bg' extends keyof typeof ds.propRegistry ? true : false, true>
  >,
  Assert<
    Equal<'fontSize' extends keyof typeof ds.propRegistry ? true : false, false>
  >,
];

export const admitted = ds.styles({}).system({ space: true, colors: true });
// @ts-expect-error
export const unregistered = ds.styles({}).system({ typography: true });
// @ts-expect-error
export const misspelled = ds.styles({}).system({ spacing: true });
// @ts-expect-error
export const notTrue = ds.styles({}).system({ space: false });
export const badProperty = createSystem().addGroup('x', {
  // @ts-expect-error
  a: { property: 'paddin' },
});
