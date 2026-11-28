import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { build } from 'vite-plus';
import { afterEach, expect, test } from 'vitest';

import { animusExtract } from '../../src/index';

import type { Logger } from 'vite-plus';

const REPO_ROOT = resolve(__dirname, '../../../..');

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function probeApp(ds: string) {
  const app = realpathSync(mkdtempSync(join(tmpdir(), 'animus-probe-root-')));
  roots.push(app);
  const write = (path: string, source: string): void => {
    mkdirSync(dirname(join(app, path)), { recursive: true });
    writeFileSync(join(app, path), source);
  };
  mkdirSync(join(app, 'node_modules/@animus-ui'), { recursive: true });
  for (const name of ['core', 'react']) {
    symlinkSync(
      join(REPO_ROOT, 'packages', name),
      join(app, 'node_modules/@animus-ui', name),
      'dir'
    );
  }
  write('package.json', JSON.stringify({ name: 'app', type: 'module' }));
  write('src/ds.ts', ds);
  write('probe/tokens.ts', 'export const pad = { padding: 4 };\n');
  write(
    'probe/card.tsx',
    "import { ds } from '../src/ds';\nimport { pad } from './tokens';\nexport const Card = ds.styles({ ...pad }).asElement('div');\n"
  );
  write(
    'probe/main.tsx',
    "import { ds } from '../src/ds';\nimport { Card } from './card';\nexport const used = [ds, Card];\n"
  );
  return { app, probe: join(app, 'probe') };
}

const SYSTEM = `import { createSystem, createTheme } from '@animus-ui/react';
export const theme = createTheme().build();
export const ds = createSystem().build().seal();
`;

interface ProbeBuild {
  root: string;
  configFile: false;
  customLogger: Logger;
  plugins: ReturnType<typeof animusExtract>[];
  build: {
    outDir: string;
    lib: { entry: string; formats: ['es'] };
  };
}

interface BuildOutput {
  output: Array<{ fileName: string; source?: string | Uint8Array }>;
}

async function buildProbe(
  ds: string
): Promise<{ css: string; warnings: string }> {
  const { app, probe } = probeApp(ds);
  const warnings: string[] = [];
  const record = (message: string) => warnings.push(message);
  const runBuild = build as (
    config: ProbeBuild
  ) => Promise<BuildOutput | BuildOutput[]>;
  const built = await runBuild({
    root: probe,
    configFile: false,
    customLogger: {
      info: () => {},
      warn: record,
      warnOnce: record,
      error: record,
      clearScreen: () => {},
      hasErrorLogged: () => false,
      hasWarned: false,
    },
    plugins: [animusExtract({ system: join(app, 'src/ds.ts') })],
    build: {
      outDir: join(app, 'out'),
      lib: { entry: 'main.tsx', formats: ['es'] },
    },
  });
  const css = [built]
    .flat()[0]
    .output.filter((file) => file.fileName.endsWith('.css'))
    .map((file) => String(file.source))
    .join('');
  return { css, warnings: warnings.join('\n') };
}

test('a system file outside the root opens nothing, and its writes are seen', async () => {
  const plain = await buildProbe(SYSTEM);
  expect(plain.css).toContain('padding:4px');
  expect(plain.warnings).not.toContain('animus.resolve.unanalysed-import');
  expect(plain.warnings).not.toContain('stage-evaluation-failed');

  const writing = await buildProbe(
    `${SYSTEM}import { pad } from '../probe/tokens';\npad.padding = 9;\n`
  );
  expect(writing.css).not.toContain('padding:4px');
});
