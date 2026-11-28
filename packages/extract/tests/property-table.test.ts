import {
  UNITLESS_PROPERTIES,
  ZERO_LENGTH_PROPERTIES,
} from '@animus-ui/properties';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const TABLE = join(
  import.meta.dirname,
  '../crates/extractor/src/property_table.json'
);

test('property_table.json holds the unitless and single-length properties of @animus-ui/properties', () => {
  const table = JSON.parse(readFileSync(TABLE, 'utf8'));
  expect(table.unitless).toEqual([...UNITLESS_PROPERTIES].sort());
  expect(table.zeroLengths).toEqual([...ZERO_LENGTH_PROPERTIES].sort());
});
