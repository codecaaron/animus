import { createElement, Fragment } from 'react';
import type { ReactElement } from 'react';
import { preload } from 'react-dom';

import preloads from 'virtual:animus/font-preloads';

export function AnimusFontPreloads(): null {
  for (const { href, type, fetchpriority } of preloads) {
    preload(href, {
      as: 'font',
      type,
      crossOrigin: '',
      fetchPriority: fetchpriority,
    });
  }
  return null;
}

export function AnimusFontPreloadLinks(): ReactElement {
  return createElement(
    Fragment,
    null,
    ...preloads.map(({ href, type, fetchpriority }) =>
      createElement('link', {
        key: href,
        rel: 'preload',
        href,
        as: 'font',
        type,
        fetchPriority: fetchpriority,
        crossOrigin: '',
      })
    )
  );
}
