import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { checkFormatterRun } from './css-keywords.ts';

const ROOT = join(import.meta.dirname, '../../..');
const OUTPUT = join(ROOT, 'packages/extract/pipeline/built-in-asset-types.ts');
const CHECK = join(
  ROOT,
  'packages/extract/pipeline/built-in-asset-types.check.ts'
);

function viteAssetTypes() {
  const require = createRequire(
    join(ROOT, 'packages/vite-plugin/package.json')
  );
  const manifest = require.resolve('vite/package.json');
  const { version } = JSON.parse(readFileSync(manifest, 'utf8'));
  const chunks = join(dirname(manifest), 'dist/node/chunks');
  for (const name of readdirSync(chunks)) {
    const source = readFileSync(join(chunks, name), 'utf8');
    const declared = /const KNOWN_ASSET_TYPES = \[([^\]]*)\]/.exec(source);
    const languages = /const CSS_LANGS_RE = \/\\\.\(([a-z|]+)\)/.exec(source);
    if (declared === null || languages === null) continue;
    const types = [...declared[1].matchAll(/"([^"]+)"/g)].map(
      (match) => match[1]
    );
    return { version, types, stylesheets: languages[1].split('|') };
  }
  throw new Error(
    `vite@${version} declares no KNOWN_ASSET_TYPES and CSS_LANGS_RE in one chunk of ${chunks}`
  );
}

function generated(): string {
  const { version, types, stylesheets } = viteAssetTypes();
  return `export const BUILT_IN_ASSET_SOURCE = 'vite@${version}';

export const BUILT_IN_ASSET_TYPES = ${JSON.stringify(types)} as const;

export const BUILT_IN_STYLESHEET_TYPES = ${JSON.stringify(stylesheets)} as const;
`;
}

if (process.argv.includes('--write')) {
  writeFileSync(OUTPUT, generated());
  checkFormatterRun(
    spawnSync(join(ROOT, 'node_modules/.bin/vp'), ['fmt', OUTPUT], {
      cwd: ROOT,
      encoding: 'utf8',
    })
  );
}

if (process.argv.includes('--check')) {
  writeFileSync(CHECK, generated());
  checkFormatterRun(
    spawnSync(join(ROOT, 'node_modules/.bin/vp'), ['fmt', CHECK], {
      cwd: ROOT,
      encoding: 'utf8',
    })
  );
  const expected = readFileSync(CHECK, 'utf8');
  unlinkSync(CHECK);
  if (readFileSync(OUTPUT, 'utf8') !== expected) {
    process.stderr.write(
      'built-in-asset-types.ts differs from the installed Vite. Regenerate it: ' +
        'node packages/extract/scripts/built-in-asset-types.ts --write\n'
    );
    process.exit(1);
  }
}
