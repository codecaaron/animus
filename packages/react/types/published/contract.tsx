import type { ComponentPropsWithRef } from 'react';

import { ds } from './kit';

import type { Assert, Equal, RequiredKeys } from './guards';

const IconButton = ds
  .styles({ display: 'inline-flex' })
  .variant({
    prop: 'kind',
    defaultVariant: 'solid',
    variants: { solid: { padding: '8px 12px' }, iconOnly: { padding: '8px' } },
  })
  .contract({
    when: { kind: 'iconOnly' },
    require: { anyAttr: ['aria-label', 'aria-labelledby'] },
  })
  .asElement('button');

const Glyph = ds
  .styles({ display: 'inline-flex' })
  .variant({
    prop: 'kind',
    defaultVariant: 'iconOnly',
    variants: { labelled: {}, iconOnly: {} },
  })
  .contract({
    when: { kind: 'iconOnly' },
    require: { attrs: ['aria-label'] },
  })
  .asElement('span');

const Picture = ds
  .styles({ display: 'block' })
  .states({ decorative: { pointerEvents: 'none' } })
  .contract({ require: { attrs: ['alt'] }, dischargedByState: ['decorative'] })
  .asElement('img');

const Link = ds
  .styles({ color: 'ink' })
  .contract({ whenTag: 'a', require: { attrs: ['href'] } })
  .asElement('a');

const ExtendedPicture = Picture.extend()
  .styles({ opacity: 0.9 })
  .asElement('img');

const Plain = ds.styles({ display: 'flex' }).asElement('div');

const Flagged = ds
  .styles({})
  .variant({ prop: 'flag', variants: { true: {}, false: {} } })
  .contract({ when: { flag: true }, require: { attrs: ['title'] } })
  .asElement('span');

const FlaggedText = ds
  .styles({})
  .variant({ prop: 'flag', variants: { true: {}, false: {} } })
  .contract({ when: { flag: 'true' }, require: { attrs: ['title'] } })
  .asElement('span');

export const accepted = (
  <>
    <IconButton>Save</IconButton>
    <IconButton kind="solid">Save</IconButton>
    <IconButton kind="iconOnly" aria-label="Close">
      ×
    </IconButton>
    <IconButton kind="iconOnly" aria-labelledby="close-label">
      ×
    </IconButton>
    <Glyph kind="labelled">Label</Glyph>
    <Glyph aria-label="Star">★</Glyph>
    <Picture alt="Hero banner" />
    <Picture decorative />
    <ExtendedPicture alt="Hero banner" />
    <Link href="/docs">Docs</Link>
    <Link as="button">Not a link</Link>
    <Plain>Plain</Plain>
    <Flagged />
    <Flagged flag={false} />
    <Flagged flag="false" />
    <Flagged flag title="On" />
    <FlaggedText />
    <FlaggedText flag={false} />
    <FlaggedText flag="true" title="On" />
  </>
);

// @ts-expect-error
export const flaggedUntitled = <Flagged flag />;
// @ts-expect-error
export const flaggedTextUntitled = <Flagged flag="true" />;
// @ts-expect-error
export const textFlaggedUntitled = <FlaggedText flag />;
// @ts-expect-error
export const textFlaggedTextUntitled = <FlaggedText flag="true" />;

// @ts-expect-error
export const iconOnlyUnlabelled = <IconButton kind="iconOnly">×</IconButton>;
export const iconOnlyUndefinedLabel = (
  // @ts-expect-error
  <IconButton kind="iconOnly" aria-label={undefined}>
    ×
  </IconButton>
);
// @ts-expect-error
export const defaultIconOnly = <Glyph>★</Glyph>;
// @ts-expect-error
export const explicitIconOnly = <Glyph kind="iconOnly">★</Glyph>;
// @ts-expect-error
export const noAlt = <Picture />;
// @ts-expect-error
export const notDecorative = <Picture decorative={false} />;
// @ts-expect-error
export const extendedNoAlt = <ExtendedPicture />;
// @ts-expect-error
export const anchorNoHref = <Link>Docs</Link>;

export const ruleKey = ds
  .styles({})
  // @ts-expect-error
  .contract({ requires: { attrs: ['href'] } });
export const requirementKey = ds.styles({}).contract({
  // @ts-expect-error
  require: { attrs: ['href'], anyAttrs: ['title'] },
});
export const conditionAxis = ds
  .styles({})
  .variant({ prop: 'kind', variants: { solid: {} } })
  // @ts-expect-error
  .contract({ when: { tone: 'solid' } });

export type _NoContract = Assert<
  Equal<RequiredKeys<ComponentPropsWithRef<typeof Plain>>, never>
>;
