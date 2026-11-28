import { componentValues, tokenize } from '@animus-ui/properties';

import { ANIMUS_LAYERS } from './assemble-stylesheet';
import { contentHash } from './content-hash';

export type StylesheetDelivery = 'single' | 'split';

export const STYLESHEET_SLICES = [
  'foundation',
  'components',
  'utilities',
] as const;

export type StylesheetSlice = (typeof STYLESHEET_SLICES)[number];

const SLICE_OPENED_BY_LAYER: ReadonlyMap<string, number> = new Map(
  ANIMUS_LAYERS.slice(1).map((layer, index, layers) => [
    layer,
    index < layers.indexOf('anm-system') ? 1 : 2,
  ])
);

export function splitStylesheet(
  css: string
): Array<{ slice: StylesheetSlice; css: string }> {
  const cuts = [0, css.length, css.length, css.length];
  let open = 0;
  const values = componentValues(tokenize(css)).filter(
    (value) => value.kind === 'block' || value.token.type !== 'whitespace'
  );
  for (const [index, value] of values.entries()) {
    const name = values[index + 1];
    const block = values[index + 2];
    if (
      value.kind !== 'token' ||
      value.token.type !== 'at-keyword' ||
      value.token.value !== 'layer' ||
      name?.kind !== 'token' ||
      name.token.type !== 'ident' ||
      block?.kind !== 'block' ||
      block.open.type !== '{'
    ) {
      continue;
    }
    const slice = SLICE_OPENED_BY_LAYER.get(name.token.value) ?? 0;
    if (slice > open) {
      cuts.fill(value.start, open + 1, slice + 1);
      open = slice;
    }
  }
  return STYLESHEET_SLICES.map((slice, index) => ({
    slice,
    css: css.slice(cuts[index], cuts[index + 1]),
  }));
}

export function stylesheetSliceFiles(
  css: string,
  stem: string
): Array<{ name: string; css: string }> {
  return splitStylesheet(css)
    .filter((slice) => slice.css !== '')
    .map((slice) => ({
      name: `${stem}.${slice.slice}.${contentHash(slice.css).slice(0, 8)}.css`,
      css: slice.css,
    }));
}
