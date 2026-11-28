import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  UNITLESS_PROPERTIES,
  VENDOR_PREFIXES,
} from '../../properties/src/unitless.ts';
import { ZERO_LENGTH_PROPERTIES } from '../../properties/src/zero-lengths.ts';

const ROOT = join(import.meta.dirname, '../../..');

const PROPERTY_TABLE_FILE = join(
  ROOT,
  'packages/extract/crates/extractor/src/property_table.json'
);

function propertyTable() {
  return {
    unitless: [...UNITLESS_PROPERTIES].sort(),
    vendorPrefixes: VENDOR_PREFIXES,
    zeroLengths: [...ZERO_LENGTH_PROPERTIES].sort(),
  };
}

if (process.argv.includes('--write')) {
  const table = propertyTable();
  writeFileSync(PROPERTY_TABLE_FILE, `${JSON.stringify(table, null, 2)}\n`);
  const formatted = spawnSync(
    join(ROOT, 'node_modules/.bin/vp'),
    ['fmt', PROPERTY_TABLE_FILE],
    { cwd: ROOT, encoding: 'utf8' }
  );
  if (formatted.error || formatted.status !== 0) {
    const ended = formatted.error?.message ?? `status ${formatted.status}`;
    throw new Error(
      `property-table: vp fmt failed (${ended})\n${formatted.stdout ?? ''}${formatted.stderr ?? ''}`
    );
  }
}
