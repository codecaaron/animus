import { createElement } from 'react';

import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import { ds } from './test-system';

afterEach(() => {
  vi.restoreAllMocks();
});

it.each([
  ['true', true],
  ["'true'", 'true'],
  ['[true]', [true]],
] as const)(
  'a contract condition %s on a boolean variant sets its attributes for a true or "true" prop alone',
  (_, condition) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Flagged = ds
      .styles({})
      .variant({ prop: 'flag', variants: { true: {}, false: {} } })
      .contract({ when: { flag: condition }, attrs: { title: 'On' } })
      .asElement('span');
    const render = (flag?: boolean | 'true' | 'false') =>
      renderToString(createElement(Flagged, { flag }));
    expect(render(true)).toContain('title="On"');
    expect(render('true')).toContain('title="On"');
    expect(render(false)).not.toContain('title=');
    expect(render('false')).not.toContain('title=');
    expect(render()).not.toContain('title=');
  }
);
