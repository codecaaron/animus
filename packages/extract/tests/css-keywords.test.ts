import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import {
  deriveCssKeywords,
  KEYWORD_FILE,
  renderSpecificationProperties,
  SPECIFICATION_TYPES_FILE,
} from '../scripts/css-keywords';

describe('css keywords', () => {
  const derived = deriveCssKeywords();

  test('the specification vocabulary matches @webref/css', () => {
    expect(readFileSync(SPECIFICATION_TYPES_FILE, 'utf8')).toBe(
      renderSpecificationProperties()
    );
  });

  test('the extractor table matches the public strict-type contract', () => {
    expect(JSON.parse(readFileSync(KEYWORD_FILE, 'utf8'))).toEqual(derived);
  });

  test('keeps the per-property keywords the strict types admit', () => {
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
