import { compose, defineVars } from '@animus-ui/effect-ui';
import { composeKit, kitVars } from '@animus-ui/effect-ui/kit';
import { Collapsible } from '@effect/ui-kit';

import { ds } from './ds';

export const CardVars = defineVars('card', {
  pad: { syntax: '<length>', inherits: true, initialValue: '16px' },
});

export const Alert = ds
  .styles({
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '{colors.canary.surface}',
  })
  .variant({
    prop: 'intent',
    variants: {
      info: { color: '{colors.canary.ink}' },
      danger: { color: '{colors.canary.danger}' },
    },
  })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { fontSize: '12px' },
      md: { fontSize: '16px' },
      lg: { fontSize: '20px' },
    },
  })
  .states({
    dismissible: { paddingRight: '2rem' },
    unusedState: { opacity: 0.15 },
  })
  .system({ space: true })
  .props({
    gap: { property: 'gap' },
    unusedCustom: { property: 'letterSpacing' },
  })
  .contract({
    when: { intent: 'danger' },
    attrs: { role: 'alert' },
  })
  .asElement('div');

export const ActionButton = ds
  .styles({
    display: 'inline-flex',
    alignItems: 'center',
    borderRadius: '6px',
    _disabled: { opacity: 0.45 },
  })
  .variant({
    prop: 'tone',
    defaultVariant: 'primary',
    variants: {
      primary: { backgroundColor: '{colors.canary.ink}', color: '#ffffff' },
      ghost: { backgroundColor: 'transparent', color: '{colors.canary.ink}' },
      unusedTone: { backgroundColor: '#ef4444' },
    },
  })
  .asElement('button');

export const InteractiveLink = ds
  .styles({
    display: 'inline-flex',
    textDecoration: 'underline',
  })
  .variant({
    prop: 'emphasis',
    defaultVariant: 'normal',
    variants: {
      normal: { fontWeight: 400 },
      strong: { fontWeight: 700 },
      unusedEmphasis: { fontWeight: 900 },
    },
  })
  .contract({
    whenTag: 'a',
    require: { attrs: ['href'] },
  })
  .asPart(['button', 'a']);

const CardRoot = ds
  .styles({
    display: 'grid',
    borderStyle: 'solid',
    borderWidth: '1px',
    [CardVars.pad.name]: '16px',
  })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { padding: '4px' },
      md: { padding: '8px' },
      lg: { padding: CardVars.pad.ref },
    },
  })
  .asElement('section');

const CardTitle = ds
  .styles({ fontWeight: 700 })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { fontSize: '12px' },
      md: { fontSize: '16px' },
      lg: { fontSize: '24px' },
    },
  })
  .asElement('h2');

export const Card = compose(
  { Root: CardRoot, Title: CardTitle },
  { shared: { size: ['Title'] }, vars: CardVars }
);

export const StoredBanner = ds
  .styles({ display: 'flex', borderRadius: '4px' })
  .variant({
    prop: 'tone',
    defaultVariant: 'info',
    variants: {
      info: { color: '{colors.canary.ink}' },
      warn: { color: '{colors.canary.danger}' },
    },
  })
  .states({
    elevated: { borderWidth: '2px' },
  })
  .system({ space: true })
  .props({
    note: { property: 'gap' },
  })
  .asElement('aside');

const DisclosureRoot = ds
  .styles({ display: 'grid', gap: '8px' })
  .variant({
    prop: 'density',
    defaultVariant: 'cozy',
    variants: {
      cozy: { padding: '12px' },
      compact: { padding: '4px' },
      unusedDensity: { padding: '24px' },
    },
  })
  .asElement('div');

const DisclosureTrigger = ds
  .styles({ display: 'inline-flex', alignItems: 'center' })
  .variant({
    prop: 'density',
    defaultVariant: 'cozy',
    variants: {
      cozy: { fontSize: '15px' },
      compact: { fontSize: '13px' },
      unusedDensity: { fontSize: '22px' },
    },
  })
  .asElement('button');

export const Panel = ds
  .styles({
    display: 'block',
    height: kitVars.collapsible.panel.height.ref,
    _open: { opacity: 1 },
    _closed: { opacity: 0 },
  })
  .asElement('div');

export const StatusRow = ds
  .styles({ display: 'flex', alignItems: 'center' })
  .variant({
    prop: 'level',
    defaultVariant: 'ok',
    variants: {
      ok: { color: '{colors.canary.ink}' },
      degraded: { color: '{colors.canary.danger}' },
      unusedLevel: { color: '#94a3b8' },
    },
  })
  .asElement('li');

export const StyledCollapsible = composeKit(Collapsible, {
  root: DisclosureRoot,
  trigger: DisclosureTrigger,
  panel: Panel,
});
