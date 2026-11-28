import { compose, createSystem } from '../../src/index.js';

import type { EffectUiBuilderLike } from '../../src/types.js';

interface TestHtmlElement<Tag extends string> extends EffectUiBuilderLike {
  readonly tag: Tag;
  readonly '~Tag'?: Tag | undefined;
  attr(name: string, value: string | undefined): this;
  id(id: string): this;
  class(...tokens: readonly (string | false | undefined)[]): this;
  children(...items: readonly string[]): TestHtmlElement<Tag>;
  forward(place: (node: TestHtmlElement<Tag>) => never): TestHtmlElement<Tag>;
}

interface TestVoidElement<Tag extends string> extends EffectUiBuilderLike {
  readonly tag: Tag;
  readonly '~Tag'?: Tag | undefined;
  attr(name: string, value: string | undefined): this;
  id(id: string): this;
  value(value: string): this;
  forward(place: (node: TestVoidElement<Tag>) => never): TestVoidElement<Tag>;
}

interface TestHost {
  readonly div: TestHtmlElement<'div'>;
  readonly h2: TestHtmlElement<'h2'>;
  readonly a: TestHtmlElement<'a'>;
  readonly button: TestHtmlElement<'button'>;
  readonly img: TestVoidElement<'img'>;
  readonly input: TestVoidElement<'input'>;
  readonly section: TestHtmlElement<'section'>;
}

declare const h: TestHost;
declare function acceptDiv(el: TestHtmlElement<'div'>): void;
declare function acceptAnchor(el: TestHtmlElement<'a'>): void;
declare function acceptButton(el: TestHtmlElement<'button'>): void;
declare function acceptImg(el: TestVoidElement<'img'>): void;

const ds = createSystem()
  .addGroup('space', {
    p: { property: 'padding' },
    mb: { property: 'marginBottom' },
  })
  .build()
  .seal();

const Alert = ds
  .styles({ display: 'flex' })
  .variant({
    prop: 'intent',
    variants: {
      info: { color: 'blue' },
      danger: { color: 'red' },
    },
  })
  .variant({
    prop: 'size',
    defaultVariant: 'md',
    variants: {
      sm: { fontSize: '12px' },
      md: { fontSize: '16px' },
    },
  })
  .states({
    dismissible: { paddingRight: '2rem' },
  })
  .system({ space: true })
  .props({
    lineClamp: { property: 'WebkitLineClamp' },
  })
  .asElement('div');

const validAlert: TestHtmlElement<'div'> = Alert(h)
  .intent('danger')
  .size('sm')
  .dismissible(true)
  .p('12px')
  .mb('8px')
  .lineClamp(2)
  .id('alert-1')
  .children('Failure');

acceptDiv(validAlert);

acceptDiv(Alert(h).intent('info'));
acceptDiv(Alert(h).intent('info').p('8px'));

// @ts-expect-error
Alert(h).dismissible();
// @ts-expect-error
Alert(h).p('8px');
// @ts-expect-error
Alert(h).id('oops');
// @ts-expect-error
Alert(h).children('oops');
// @ts-expect-error
acceptDiv(Alert(h));
// @ts-expect-error
acceptDiv(Alert(h).size('sm'));

// @ts-expect-error
Alert(h).intent('danger').dismissible().size('sm');
// @ts-expect-error
Alert(h).intent('danger').p('8px').size('sm');
// @ts-expect-error
Alert(h).intent('danger').p('8px').dismissible();
// @ts-expect-error
Alert(h).intent('danger').lineClamp(2).p('8px');
// @ts-expect-error
Alert(h).intent('danger').children('done').p('8px');

const Field = ds
  .styles({ display: 'block' })
  .system({ space: true })
  .asElement('input');

const validField: TestVoidElement<'input'> = Field(h).p('4px').value('hello');
void validField;
// @ts-expect-error
Field(h).children('nope');

const Interactive = ds
  .styles({ display: 'inline-flex' })
  .variant({
    prop: 'tone',
    defaultVariant: 'solid',
    variants: {
      solid: { color: 'white' },
      ghost: { color: 'black' },
    },
  })
  .contract({
    whenTag: 'a',
    require: { attrs: ['href'] },
  })
  .asPart(['button', 'a']);

acceptButton(Interactive(h.button).tone('ghost').children('Click'));
// @ts-expect-error
acceptAnchor(Interactive(h.a).tone('solid'));
// @ts-expect-error
Interactive(h.a).children('Missing href');
acceptAnchor(
  Interactive(h.a).tone('ghost').attr('href', '/docs').children('Docs')
);
// @ts-expect-error
Interactive(h.div);

const ActionBtn = ds
  .styles({ display: 'inline-flex' })
  .variant({
    prop: 'kind',
    defaultVariant: 'solid',
    variants: {
      solid: { padding: '8px 12px' },
      iconOnly: { padding: '8px' },
    },
  })
  .contract({
    when: { kind: 'iconOnly' },
    require: { anyAttr: ['aria-label', 'aria-labelledby'] },
  })
  .asElement('button');

acceptButton(ActionBtn(h).children('Save'));
acceptButton(ActionBtn(h).kind('solid').children('Save'));
// @ts-expect-error
ActionBtn(h).kind('iconOnly').children('×');
// @ts-expect-error
ActionBtn(h).kind('iconOnly').attr('id', 'btn-1').children('×');
acceptButton(
  ActionBtn(h).kind('iconOnly').attr('aria-label', 'Close').children('×')
);
acceptButton(
  ActionBtn(h).kind('iconOnly').attr('aria-labelledby', 'lbl').children('×')
);

const Picture = ds
  .styles({ display: 'block' })
  .states({
    decorative: { pointerEvents: 'none' },
  })
  .contract({
    require: { attrs: ['alt'] },
    dischargedByState: ['decorative'],
  })
  .asElement('img');

// @ts-expect-error
acceptImg(Picture(h));
acceptImg(Picture(h).attr('alt', 'Hero banner'));
acceptImg(Picture(h).decorative());
// @ts-expect-error
acceptImg(Picture(h).decorative(false));

const CardRoot = ds
  .styles({ display: 'grid' })
  .variant({
    prop: 'size',
    variants: { sm: { padding: '4px' }, lg: { padding: '16px' } },
  })
  .asElement('section');

const CardTitle = ds
  .styles({ fontWeight: 700 })
  .variant({
    prop: 'size',
    variants: { sm: { fontSize: '12px' }, lg: { fontSize: '24px' } },
  })
  .asElement('h2');

const CardBody = ds.styles({ lineHeight: 1.5 }).asElement('div');

const Card = compose(
  { Root: CardRoot, Title: CardTitle, Body: CardBody },
  { shared: { size: ['Title'] } }
);

// @ts-expect-error
CardTitle(h).children('Unset');
const composedTitle: TestHtmlElement<'h2'> =
  Card.Title(h).children('Inherited');
const overriddenTitle: TestHtmlElement<'h2'> = Card.Title(h)
  .size('sm')
  .children('Override');
void composedTitle;
void overriddenTitle;
// @ts-expect-error
Card.Root(h).children('Missing size');

compose(
  { Root: CardRoot, Title: CardTitle, Body: CardBody },
  // @ts-expect-error
  { shared: { typo: ['Title'] } }
);
compose(
  { Root: CardRoot, Title: CardTitle, Body: CardBody },
  // @ts-expect-error
  { shared: { size: ['Body'] } }
);
