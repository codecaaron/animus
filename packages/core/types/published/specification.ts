import { createSystem } from '@animus-ui/core';

import { ds } from './kit';

const flow = createSystem()
  .addProps({
    wrapping: { property: 'columnWrap', scale: { loose: 'wrap' } },
    reading: { property: 'readingFlow', scale: { rows: 'grid-rows' } },
    markers: { property: 'scrollMarkerGroup', scale: { lead: 'before' } },
    fold: { property: 'columnHeight', scale: { page: '20rem' } },
    corners: { property: 'cornerShape', scale: { soft: 'squircle' } },
  } as const)
  .build()
  .seal();

export const specified = ds.styles({
  columnWrap: 'wrap',
  columnHeight: '20rem',
  readingFlow: 'grid-rows',
  scrollMarkerGroup: 'after',
});

export const keywords = flow.styles({
  wrapping: 'nowrap',
  reading: 'source-order',
  markers: 'after',
  fold: 'auto',
  corners: 'bevel',
});

export const tokens = flow.styles({
  wrapping: 'loose',
  reading: 'rows',
  markers: 'lead',
  fold: 'page',
  corners: 'soft',
});

// @ts-expect-error
export const wrapTypo = flow.styles({ wrapping: 'wrapped' });
// @ts-expect-error
export const readingTypo = flow.styles({ reading: 'grid-row' });
// @ts-expect-error
export const markerTypo = flow.styles({ markers: 'inside' });
// @ts-expect-error
export const heightKeyword = flow.styles({ fold: 'balance' });
// @ts-expect-error
export const cornerTypo = flow.styles({ corners: 'rounded' });
// @ts-expect-error
export const propertyTypo = ds.styles({ columnWarp: 'wrap' });
