import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ANIMUS_LAYERS } from '../pipeline/assemble-stylesheet.ts';
import { checkFormatterRun } from './css-keywords.ts';

const ROOT = join(import.meta.dirname, '../../..');

const LAYER_FILE = join(
  ROOT,
  'packages/extract/crates/extractor/src/layer_order.json'
);

if (process.argv.includes('--write')) {
  writeFileSync(LAYER_FILE, `${JSON.stringify(ANIMUS_LAYERS, null, 2)}\n`);
  checkFormatterRun(
    spawnSync(join(ROOT, 'node_modules/.bin/vp'), ['fmt', LAYER_FILE], {
      cwd: ROOT,
      encoding: 'utf8',
    })
  );
}
