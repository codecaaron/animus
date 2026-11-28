import {
  bindEffectUiSystem,
  compose,
  createSystem,
  defineVars,
} from '@animus-ui/effect-ui';
import { composeKit } from '@animus-ui/effect-ui/kit';

import type {
  Assert,
  Equal,
  IsAny,
} from '../../../react/types/published/guards';
import type { MockTags } from './host';
import type {
  ContractRule,
  EffectUiSystemInstance,
  RemainingObligations,
  RequiredVariantKeys,
  SlotKindOf,
  SlotTagOf,
  SlotVariantsOf,
} from '@animus-ui/effect-ui';

const ds = createSystem()
  .addSelectors({ _open: '&[data-open]' })
  .addConditions({ _wide: '@media (min-width: 80rem)' })
  .addGroup('space', { p: { property: 'padding', scale: { sm: '4px' } } })
  .addProps({ gutter: { property: 'gap', scale: { tight: '2px' } } })
  .build()
  .seal();

const chain = ds
  .styles({ display: 'flex', _open: { opacity: 1 }, _wide: { p: 'sm' } })
  .variant({
    prop: 'intent',
    variants: { info: { color: 'blue' }, danger: { color: 'crimson' } },
  })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: { md: {}, lg: {} },
  })
  .compound({ intent: 'danger', size: ['md', 'lg'] }, { fontWeight: 700 })
  .states({ busy: { cursor: 'wait' }, pressed: { opacity: 0.8 } })
  .system({ space: true, gutter: true })
  .props({ rounding: { property: 'borderRadius' } });

const Alert = chain
  .contract({ when: { intent: 'danger' }, attrs: { role: 'alert' } })
  .contract({
    whenTag: 'a',
    require: { attrs: ['href'] },
    dischargedByState: ['busy'],
  })
  .asElement('div');
const Link = chain.asPart(['a', 'button']);
const flagChain = ds
  .styles({})
  .variant({ prop: 'flag', variants: { true: {}, false: {} } });
const Flagged = flagChain
  .contract({ when: { flag: true }, require: { attrs: ['title'] } })
  .asElement('div');
const FlaggedText = flagChain
  .contract({ when: { flag: 'true' }, require: { attrs: ['title'] } })
  .asElement('div');
const alertClass = chain.asClass();
type AlertClassProps = NonNullable<Parameters<typeof alertClass>[0]>;

type LinkRule = {
  readonly whenTag: 'a';
  readonly require: { readonly attrs: readonly ['href'] };
  readonly dischargedByState: readonly ['busy'];
};
type Rule = ContractRule<{ intent: 'info' | 'danger' }, 'busy' | 'pressed'>;

export type _Contracts = [
  Assert<
    Equal<
      RequiredVariantKeys<{
        intent: { variants: { info: {}; danger: {} } };
        size: { defaultVariant: 'md'; variants: { md: {}; lg: {} } };
      }>,
      'intent'
    >
  >,
  Assert<
    Equal<
      RemainingObligations<readonly [LinkRule], 'a', {}, never, never>,
      { readonly attrs: 'href'; readonly states: 'busy' }
    >
  >,
  Assert<
    Equal<
      RemainingObligations<readonly [LinkRule], 'a', {}, 'href', never>,
      never
    >
  >,
  Assert<
    Equal<
      RemainingObligations<readonly [LinkRule], 'a', {}, never, 'busy'>,
      never
    >
  >,
  Assert<
    Equal<
      RemainingObligations<readonly [LinkRule], 'button', {}, never, never>,
      never
    >
  >,
  Assert<
    Equal<
      NonNullable<Rule['when']>,
      { readonly intent?: 'info' | 'danger' | readonly ('info' | 'danger')[] }
    >
  >,
  Assert<
    Equal<
      NonNullable<Rule['dischargedByState']>,
      readonly ('busy' | 'pressed')[]
    >
  >,
];

export type _Slots = [
  Assert<
    Equal<
      SlotVariantsOf<typeof Alert>,
      { intent: 'info' | 'danger'; size: 'md' | 'lg' }
    >
  >,
  Assert<Equal<SlotTagOf<typeof Alert>, 'div'>>,
  Assert<Equal<SlotKindOf<typeof Alert>, 'element'>>,
  Assert<Equal<SlotTagOf<typeof Link>, 'a' | 'button'>>,
  Assert<Equal<SlotKindOf<typeof Link>, 'part'>>,
];

export type _ClassProps = [
  Assert<Equal<IsAny<AlertClassProps>, false>>,
  Assert<Equal<AlertClassProps['intent'], 'info' | 'danger' | undefined>>,
  Assert<Equal<AlertClassProps['size'], 'md' | 'lg' | undefined>>,
  Assert<Equal<AlertClassProps['busy'], boolean | undefined>>,
  Assert<
    Equal<
      'p' | 'gutter' | 'rounding' extends keyof AlertClassProps ? true : false,
      true
    >
  >,
];

const bound = bindEffectUiSystem(ds);
export type _Bound = Assert<
  Equal<
    typeof bound,
    EffectUiSystemInstance<typeof ds.propRegistry, typeof ds.groupRegistry>
  >
>;
// @ts-expect-error
export const unboundRegistry = bindEffectUiSystem({ propRegistry: {} });

const Title = ds
  .styles({})
  .variant({ prop: 'intent', variants: { info: {}, danger: {} } })
  .asElement('h2');
const Vars = defineVars('alert', {
  gap: { syntax: '<length>', inherits: true },
});
const Family = compose(
  { Root: Alert, Title },
  { shared: { intent: ['Title'] }, vars: Vars }
);
export type _Family = Assert<Equal<typeof Family.$vars, typeof Vars>>;
export const sharedUnknownSlot = compose(
  { Root: Alert, Title },
  // @ts-expect-error
  { shared: { intent: ['Body'] } }
);
export const sharedUndeclared = compose(
  { Root: Alert, Title },
  // @ts-expect-error
  { shared: { size: ['Title'] } }
);
export const sharedUnknownAxis = compose(
  { Root: Alert, Title },
  // @ts-expect-error
  { shared: { tone: ['Title'] } }
);
// @ts-expect-error
export const noRoot = compose({ Title }, { shared: {} });

declare function headless(
  h: { el(tag: string): MockTags<never, never>['div'] },
  options: { view: (parts: { Root: () => object }) => object }
): object;
export const kit = composeKit(headless, { Root: Alert });
export const kitDischarged = composeKit(
  headless,
  { Root: Alert },
  { discharges: { Root: ['role'] } }
);
// @ts-expect-error
composeKit(headless, { Root: Alert }, { discharges: { Body: ['role'] } });
// @ts-expect-error
export const kitNotASlot = composeKit(headless, { Root: 'div' });

export function verify<Msg, R>(h: MockTags<Msg, R>) {
  const accepted = [
    Alert(h).intent('danger').busy().pressed(false).p('sm').gutter('tight'),
    Alert(h).intent('info').size('lg').rounding('4px'),
    Link(h.button).intent('info'),
    Link(h.a).intent('info').attr('href', '/'),
    Family.Title(h).children('Heading'),
    alertClass({ intent: 'info', busy: true, p: 'sm' }),
    Flagged(h).flag(false).children('Off'),
    Flagged(h).flag('false').children('Off'),
    Flagged(h).flag(true).attr('title', 'On').children('On'),
    FlaggedText(h).flag(false).children('Off'),
    FlaggedText(h).flag('true').attr('title', 'On').children('On'),
  ];

  // @ts-expect-error
  Flagged(h).flag(true).children('On');
  // @ts-expect-error
  Flagged(h).flag('true').children('On');
  // @ts-expect-error
  FlaggedText(h).flag(true).children('On');
  // @ts-expect-error
  FlaggedText(h).flag('true').children('On');

  // @ts-expect-error
  Alert(h).intent('info').loading();
  // @ts-expect-error
  Alert(h).intent('warning');
  // @ts-expect-error
  Alert(h).intent('info').busy('yes');
  // @ts-expect-error
  Alert(h).intent('info').p('lg');
  // @ts-expect-error
  Alert(h).intent('info').tone('calm');
  // @ts-expect-error
  Alert(h).intent('info').busy().intent('danger');
  // @ts-expect-error
  Alert(h).p('sm').children('No intent');
  // @ts-expect-error
  Link(h.div);
  // @ts-expect-error
  alertClass({ intent: 'warning' });
  // @ts-expect-error
  alertClass({ loading: true });

  return accepted;
}

// @ts-expect-error
export const stylesKey = ds.styles({ colr: 'red' });
// @ts-expect-error
export const stylesToken = ds.styles({ p: 'lg' });
export const variantKey = ds.styles({}).variant({
  // @ts-expect-error
  variants: { info: { colr: 'red' } },
});
// @ts-expect-error
export const statesKey = ds.styles({}).states({ busy: { colr: 'red' } });
export const compoundUnknownAxis = ds
  .styles({})
  .variant({ prop: 'intent', variants: { info: {}, danger: {} } })
  // @ts-expect-error
  .compound({ tone: 'info' }, { fontWeight: 700 });
export const compoundUnknownOption = ds
  .styles({})
  .variant({ prop: 'intent', variants: { info: {}, danger: {} } })
  // @ts-expect-error
  .compound({ intent: 'warning' }, { fontWeight: 700 });
export const compoundKey = ds
  .styles({})
  .variant({ prop: 'intent', variants: { info: {}, danger: {} } })
  // @ts-expect-error
  .compound({ intent: 'info' }, { colr: 'red' });
// @ts-expect-error
export const unknownGroup = ds.styles({}).system({ typography: true });
// @ts-expect-error
export const contractAxis = chain.contract({ when: { tone: 'danger' } });
// @ts-expect-error
export const contractOption = chain.contract({ when: { intent: 'warning' } });
// @ts-expect-error
export const contractState = chain.contract({ dischargedByState: ['loading'] });
// @ts-expect-error
export const contractKey = chain.contract({ requires: { attrs: ['href'] } });
export const contractRequirement = chain.contract({
  // @ts-expect-error
  require: { attr: ['href'] },
});
export const contractKeyBesideValid = chain.contract({
  require: { attrs: ['href'] },
  // @ts-expect-error
  requires: { attrs: ['href'] },
});
export const contractRequirementBesideValid = chain.contract({
  // @ts-expect-error
  require: { attrs: ['href'], anyAttrs: ['title'] },
});
export const selectorPrefix = createSystem().addSelectors({
  // @ts-expect-error
  peerHover: '.peer:hover ~ &',
});
export const conditionPrefix = createSystem().addConditions({
  // @ts-expect-error
  tall: '@media (min-height: 60rem)',
});
