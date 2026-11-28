import { createSystem } from '@animus-ui/core';

import { ds } from './kit';

const strict = createSystem()
  .addProps({
    breaks: { property: 'pageBreakInside', scale: { soft: 'avoid' } },
  } as const)
  .build()
  .seal();

export const closed = ds.styles({
  pageBreakInside: 'var(--page-break)',
  pageBreakBefore: 'var(--page-break) !important',
  pageBreakAfter: 'env(--page-break)',
});

// @ts-expect-error
export const strictVariable = strict.styles({ breaks: 'var(--page-break)' });
// @ts-expect-error
export const keywordTypo = ds.styles({ pageBreakInside: 'avoidd' });
// @ts-expect-error
export const unclosed = ds.styles({ pageBreakInside: 'var(--page-break' });
