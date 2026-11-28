import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { deriveCssKeywords, OUTPUTS } from '../scripts/css-keywords';

describe('css keywords', () => {
  test.each(OUTPUTS)('%s matches the generator', (file, render) => {
    expect(readFileSync(file, 'utf8')).toBe(render());
  });

  test('keeps the per-property keywords the strict types admit', () => {
    const derived = deriveCssKeywords();
    expect(derived.globals).toEqual([
      '-moz-initial',
      'inherit',
      'initial',
      'revert',
      'revert-layer',
      'unset',
    ]);
    expect(derived.properties.margin).toEqual(['auto']);
    expect(derived.properties.color).toEqual(['currentColor', 'transparent']);
    expect(derived.properties.padding).toBeUndefined();
  });
});
