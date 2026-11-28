import {
  defineVars,
  effectUiKitPropertyDescriptors,
  effectUiKitVarNames,
  kitVars,
} from '@animus-ui/effect-ui';
import { kitVars as subpathKitVars } from '@animus-ui/effect-ui/kit';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type {
  CssPropertyDescriptor,
  CssVarDescriptor,
  CssVarSyntax,
  DefinedVars,
  KitVars,
} from '@animus-ui/effect-ui';

const CardVars = defineVars('card', {
  pad: { syntax: '<length>', inherits: true, initialValue: '16px' },
  accentColor: { syntax: '<color>', inherits: false },
});
const padFallback = CardVars.pad.fallback('8px');
const descriptors = CardVars.$propertyDescriptors();

export type _Defined = [
  Assert<
    Equal<
      typeof CardVars,
      DefinedVars<
        'card',
        {
          readonly pad: {
            readonly syntax: '<length>';
            readonly inherits: true;
            readonly initialValue: '16px';
          };
          readonly accentColor: {
            readonly syntax: '<color>';
            readonly inherits: false;
          };
        }
      >
    >
  >,
  Assert<
    Equal<
      typeof CardVars.pad,
      CssVarDescriptor<'--card-pad', '<length>', true, false>
    >
  >,
  Assert<Equal<typeof CardVars.pad.name, '--card-pad'>>,
  Assert<Equal<typeof CardVars.pad.ref, 'var(--card-pad)'>>,
  Assert<Equal<typeof CardVars.accentColor.name, '--card-accent-color'>>,
  Assert<Equal<typeof CardVars.accentColor.syntax, '<color>'>>,
  Assert<Equal<typeof CardVars.accentColor.inherits, false>>,
  Assert<Equal<typeof CardVars.pad.external, false>>,
  Assert<Equal<typeof padFallback, 'var(--card-pad, 8px)'>>,
  Assert<Equal<typeof CardVars.$scope, 'card'>>,
  Assert<
    Equal<
      typeof CardVars.$names,
      readonly ('--card-pad' | '--card-accent-color')[]
    >
  >,
  Assert<
    Equal<typeof descriptors, Readonly<Record<string, CssPropertyDescriptor>>>
  >,
  Assert<
    Equal<
      CssVarSyntax,
      | '<length>'
      | '<length-percentage>'
      | '<percentage>'
      | '<number>'
      | '<integer>'
      | '<color>'
      | '<angle>'
      | '<time>'
      | '*'
    >
  >,
];

export type _Kit = [
  Assert<Equal<KitVars, typeof kitVars>>,
  Assert<Equal<typeof subpathKitVars, typeof kitVars>>,
  Assert<
    Equal<
      typeof kitVars.collapsible.panel.height,
      CssVarDescriptor<'--collapsible-panel-height', '<length>', true, true>
    >
  >,
  Assert<
    Equal<
      typeof kitVars.collapsible.panel.height.ref,
      'var(--collapsible-panel-height)'
    >
  >,
  Assert<Equal<typeof kitVars.toast.root.index.syntax, '<integer>'>>,
  Assert<
    Equal<typeof kitVars.scrollArea.viewport.overflowXStart.inherits, false>
  >,
  Assert<Equal<typeof kitVars.positioner.transformOrigin.syntax, '*'>>,
  Assert<
    Equal<
      keyof KitVars,
      | 'accordion'
      | 'collapsible'
      | 'dialog'
      | 'drawer'
      | 'positioner'
      | 'scrollArea'
      | 'slider'
      | 'tabs'
      | 'toast'
      | 'virtualKeyboard'
    >
  >,
  Assert<Equal<typeof effectUiKitVarNames, readonly string[]>>,
  Assert<
    Equal<
      typeof effectUiKitPropertyDescriptors,
      Readonly<Record<string, CssPropertyDescriptor>>
    >
  >,
];

// @ts-expect-error
export const unknownVar = CardVars.gap;
// @ts-expect-error
export const unknownKitVar = kitVars.tabs.indicator.depth;
// @ts-expect-error
export const unknownKitFamily = kitVars.menu;
// @ts-expect-error
CardVars.pad.name = '--card-pad';
export const badSyntax = defineVars('card', {
  // @ts-expect-error
  pad: { syntax: '<url>', inherits: true },
});
export const missingInherits = defineVars('card', {
  // @ts-expect-error
  pad: { syntax: '<length>' },
});
// @ts-expect-error
export const badScope = defineVars(1, {});
// @ts-expect-error
export const fallbackArity = CardVars.pad.fallback();
// @ts-expect-error
export const wrongRef: 'var(--card-gap)' = CardVars.pad.ref;
