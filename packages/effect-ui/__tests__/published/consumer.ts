import {
  compose,
  createSystem,
  createTheme,
  defineVars,
  type EffectUiBuilderLike,
} from '@animus-ui/effect-ui';
import { createColorModeController } from '@animus-ui/effect-ui/appearance';
import { composeKit, kitVars } from '@animus-ui/effect-ui/kit';
import {
  createClassResolver,
  createComponent,
  createComposedFamily,
} from '@animus-ui/effect-ui/runtime';

interface MockElement<
  Msg,
  R,
  Tag extends string = string,
> extends EffectUiBuilderLike {
  readonly _msg?: Msg;
  readonly _r?: R;
  readonly '~Tag'?: Tag | undefined;
  attr(name: string, value: string | undefined): this;
  class(value: string): this;
  children(text: string): this;
  forward(
    place: (node: MockElement<Msg, R, Tag>) => never
  ): MockElement<Msg, R, Tag>;
}

interface MockTags<Msg, R> {
  readonly div: MockElement<Msg, R, 'div'>;
  readonly h2: MockElement<Msg, R, 'h2'>;
  readonly a: MockElement<Msg, R, 'a'>;
  readonly button: MockElement<Msg, R, 'button'>;
}

export const theme = createTheme()
  .addScale({ name: 'space', values: { sm: '0.5rem', md: '1rem' } })
  .addColors({ accent: '#2563eb' })
  .build();

const ds = createSystem()
  .addSelectors({
    _open: '&[data-open]',
    _closed: '&[data-closed]',
  })
  .addGroup('space', {
    p: { property: 'padding', scale: 'space' },
  })
  .build()
  .seal();

const CardVars = defineVars('card', {
  pad: { syntax: '<length>', inherits: true, initialValue: '16px' },
});

const Alert = ds
  .styles({ display: 'flex', padding: CardVars.pad.ref })
  .variant({
    prop: 'intent',
    variants: {
      info: { color: '{colors.accent}' },
      danger: { color: 'crimson' },
    },
  })
  .states({
    dismissible: { paddingRight: '2rem' },
  })
  .system({ space: true })
  .props({
    gap: { property: 'gap' },
  })
  .contract({
    when: { intent: 'danger' },
    attrs: { role: 'alert' },
  })
  .asElement('div');

const Title = ds
  .styles({ fontWeight: 700, maxHeight: kitVars.collapsible.panel.height.ref })
  .variant({
    prop: 'intent',
    variants: {
      info: { color: '{colors.accent}' },
      danger: { color: 'crimson' },
    },
  })
  .asElement('h2');

const Interactive = ds
  .styles({ display: 'inline-flex' })
  .contract({
    whenTag: 'a',
    require: { attrs: ['href'] },
  })
  .asPart(['button', 'a']);

const Card = compose(
  { Root: Alert, Title },
  { shared: { intent: ['Title'] }, vars: CardVars }
);

export function verifyPublishedContract<Msg, R>(h: MockTags<Msg, R>) {
  // Cascade order: required variant -> state -> system -> custom -> Effect UI builder.
  const valid = Alert(h)
    .intent('danger')
    .dismissible()
    .p('md')
    .gap('12px')
    .class('extra')
    .children('Failure');

  // @ts-expect-error required variant must be set before reaching Effect UI methods
  Alert(h).children('Unset required variant');

  // @ts-expect-error cannot call state after system prop
  Alert(h).intent('info').p('sm').dismissible();

  const composedRoot = Card.Root(h).intent('info').children('Inside card');
  // Shared required variant `intent` discharged on Card.Title
  const composedTitle = Card.Title(h).children('Heading');

  const btnPart = Interactive(h.button).children('Act');
  const linkPart = Interactive(h.a).attr('href', '/home').children('Home');
  // @ts-expect-error <a> requires href
  Interactive(h.a).children('No href');
  // @ts-expect-error <div> is not in ['button', 'a']
  Interactive(h.div);

  return {
    valid,
    composedRoot,
    composedTitle,
    btnPart,
    linkPart,
    composeKit,
    controller: createColorModeController,
    runtime: {
      createComponent,
      createClassResolver,
      createComposedFamily,
    },
  };
}
