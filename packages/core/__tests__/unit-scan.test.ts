import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

import { applyUnitFallback } from '../src/runtime/resolveClasses';

const CASES: [string, string][] = JSON.parse(
  readFileSync(
    join(import.meta.dirname, '../../properties/unit-scan-cases.json'),
    'utf8'
  )
);

test('the extractor and the run time add units to the same numbers', () => {
  for (const [written, rendered] of CASES) {
    expect(applyUnitFallback(written, ['margin']), written).toBe(rendered);
  }
});
