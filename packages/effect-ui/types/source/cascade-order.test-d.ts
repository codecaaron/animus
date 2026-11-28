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

// 1. Component with a REQUIRED variant (`intent`, no defaultVariant) + optional variant + state + system + custom prop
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

// Valid full cascade chain: variants -> states -> system -> custom -> Html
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

// Valid skipping intermediate layers once required variant is satisfied
acceptDiv(Alert(h).intent('info'));
acceptDiv(Alert(h).intent('info').p('8px'));

// Unrepresentable state: `intent` is required — cannot skip to states, system, custom, HTML, or render!
// @ts-expect-error required variant 'intent' is not set yet
Alert(h).dismissible();
// @ts-expect-error required variant 'intent' is not set yet
Alert(h).p('8px');
// @ts-expect-error required variant 'intent' is not set yet
Alert(h).id('oops');
// @ts-expect-error required variant 'intent' is not set yet
Alert(h).children('oops');
// @ts-expect-error required variant 'intent' is not set yet
acceptDiv(Alert(h));
// Setting only an optional variant still keeps `intent` required!
// @ts-expect-error required variant 'intent' is still missing
acceptDiv(Alert(h).size('sm'));

// Out-of-cascade-order calls are compile-time errors:
// @ts-expect-error variants cannot be called after states
Alert(h).intent('danger').dismissible().size('sm');
// @ts-expect-error variants cannot be called after system props
Alert(h).intent('danger').p('8px').size('sm');
// @ts-expect-error states cannot be called after system props
Alert(h).intent('danger').p('8px').dismissible();
// @ts-expect-error system props cannot be called after custom props
Alert(h).intent('danger').lineClamp(2).p('8px');
// @ts-expect-error Animus methods cannot be called after .children()
Alert(h).intent('danger').children('done').p('8px');

// 2. Void element preserves Html.VoidElement (has .value(), no .children())
const Field = ds
  .styles({ display: 'block' })
  .system({ space: true })
  .asElement('input');

const validField: TestVoidElement<'input'> = Field(h).p('4px').value('hello');
void validField;
// @ts-expect-error void element has no children()
Field(h).children('nope');

// 3. `.asPart(tags?)` — polymorphic & tag-union View.Part decorator with tag-bound contract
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

// `h.button` unlocks immediately (whenTag: 'a' does not match)
acceptButton(Interactive(h.button).tone('ghost').children('Click'));
// `h.a` requires `href` before unlocking Html.Element<'a'>
// @ts-expect-error missing required 'href' attribute when bound to <a>
acceptAnchor(Interactive(h.a).tone('solid'));
// @ts-expect-error cannot call .children() before discharging 'href'
Interactive(h.a).children('Missing href');
// Discharging `href` unlocks full Html.Element<'a'>
acceptAnchor(
  Interactive(h.a).tone('ghost').attr('href', '/docs').children('Docs')
);
// Disallowed tag rejected at compile time
// @ts-expect-error 'div' is not in ['button', 'a']
Interactive(h.div);

// 4. Variant-bound contract (`kind: 'iconOnly'` requires `aria-label` or `aria-labelledby`)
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
// @ts-expect-error iconOnly requires aria-label or aria-labelledby
ActionBtn(h).kind('iconOnly').children('×');
// @ts-expect-error setting unrelated attr does not discharge aria-label
ActionBtn(h).kind('iconOnly').attr('id', 'btn-1').children('×');
// Either aria-label or aria-labelledby discharges the contract
acceptButton(
  ActionBtn(h).kind('iconOnly').attr('aria-label', 'Close').children('×')
);
acceptButton(
  ActionBtn(h).kind('iconOnly').attr('aria-labelledby', 'lbl').children('×')
);

// 5. State-discharged contract (`decorative()` discharges `alt`)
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

// @ts-expect-error alt is required unless decorative() is active
acceptImg(Picture(h));
acceptImg(Picture(h).attr('alt', 'Hero banner'));
acceptImg(Picture(h).decorative());
// @ts-expect-error decorative(false) does not discharge alt
acceptImg(Picture(h).decorative(false));

// 6. Strict compose() typing + required-variant discharging on shared child slots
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

// Standalone CardTitle still requires `.size(...)`
// @ts-expect-error standalone CardTitle requires 'size'
CardTitle(h).children('Unset');
// Inside Card, shared `size` is discharged on Card.Title while explicit override stays valid
const composedTitle: TestHtmlElement<'h2'> =
  Card.Title(h).children('Inherited');
const overriddenTitle: TestHtmlElement<'h2'> = Card.Title(h)
  .size('sm')
  .children('Override');
void composedTitle;
void overriddenTitle;
// Root still requires `size`
// @ts-expect-error Card.Root still requires 'size'
Card.Root(h).children('Missing size');

// Invalid compose shared configs are compile-time errors:
compose(
  { Root: CardRoot, Title: CardTitle, Body: CardBody },
  // @ts-expect-error 'typo' is not a variant on Root
  { shared: { typo: ['Title'] } }
);
compose(
  { Root: CardRoot, Title: CardTitle, Body: CardBody },
  // @ts-expect-error CardBody does not declare variant 'size'
  { shared: { size: ['Body'] } }
);
