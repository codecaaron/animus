import {
  cpSync,
  mkdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { createRequire } from 'module';
import { dirname, join, resolve } from 'path';
import { afterEach, beforeEach, expect, test } from 'vitest';

import {
  disposeTempRoots,
  makeTempRoot,
  resetAnimusGlobals,
} from '../../extract/tests/session/session-fixtures';
import {
  ANIMUS_TURBOPACK_RULE_GLOB,
  codeIdentity,
  resolveTurbopackLoaderPath,
  turbopackCodeDirs,
  turbopackSessionId,
} from '../src/turbopack-config';
import { analysesIn, withAnimus } from '../src/with-animus';

import type {
  TurbopackLoaderOptions,
  TurbopackOptions,
} from 'next/dist/server/config-shared';

const REPO_ROOT = resolve(__dirname, '../../..');
const PLUGIN_SRC = resolve(__dirname, '../src');

let restoreGlobals: () => void;

beforeEach(() => {
  restoreGlobals = resetAnimusGlobals();
});

afterEach(() => {
  restoreGlobals();
  disposeTempRoots();
});

function createApp(): string {
  const root = realpathSync(makeTempRoot('animus-turbopack-session-'));
  const write = (path: string, contents: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  mkdirSync(join(root, 'node_modules', '@animus-ui'), { recursive: true });
  for (const name of ['core', 'react', 'properties']) {
    symlinkSync(
      join(REPO_ROOT, 'packages', name),
      join(root, 'node_modules', '@animus-ui', name)
    );
  }
  write('package.json', '{"name":"app"}');
  write(
    'src/system.ts',
    "import { createSystem, createTheme } from '@animus-ui/react';\nexport const theme = createTheme().build();\nexport const ds = createSystem().build().seal();\n"
  );
  write(
    'src/R.tsx',
    "import { ds } from './system';\nexport const R = ds.styles({}).variant({ prop: 'size', variants: { sm: { padding: '1px' }, lg: { padding: '99px' } } }).asElement('div');\n"
  );
  write(
    'src/App.tsx',
    'import { R } from \'./R\';\nexport const App = () => <R size="sm" />;\n'
  );
  return root;
}

function loaderOptions(config: {
  turbopack: TurbopackOptions;
}): TurbopackLoaderOptions | undefined {
  const rule = config.turbopack.rules?.[ANIMUS_TURBOPACK_RULE_GLOB];
  if (rule === undefined || Array.isArray(rule) || rule === false) {
    return undefined;
  }
  const loader = rule.loaders?.[0];
  return typeof loader === 'object' ? loader.options : undefined;
}

test('the session id is the same for the same root, distDir, phase, code and configuration, and differs when any of them differs', () => {
  const parent = makeTempRoot('animus-session-id-');
  const rootDir = join(parent, 'app');
  const otherRoot = join(parent, 'other');
  const linkedRoot = join(parent, 'linked');
  mkdirSync(rootDir);
  mkdirSync(otherRoot);
  symlinkSync(rootDir, linkedRoot);
  const base = {
    rootDir,
    distDir: '.next',
    phase: 'phase-production-build',
    code: 'code-a',
    configuration: 'configuration-a',
  };
  const id = turbopackSessionId(base);

  expect(turbopackSessionId({ ...base })).toBe(id);
  expect(turbopackSessionId({ ...base, rootDir: linkedRoot })).toBe(id);
  expect(turbopackSessionId({ ...base, distDir: './.next/' })).toBe(id);
  for (const changed of [
    { rootDir: otherRoot },
    { distDir: 'build' },
    { phase: 'phase-development-server' },
    { code: 'code-b' },
    { configuration: 'configuration-b' },
  ]) {
    expect(turbopackSessionId({ ...base, ...changed })).not.toBe(id);
  }
});

test("the session identity changes when the plugin's or the extractor's JavaScript changes", () => {
  const dirs = turbopackCodeDirs(PLUGIN_SRC);
  expect(dirs).toEqual([
    dirname(resolveTurbopackLoaderPath(PLUGIN_SRC)),
    dirname(
      createRequire(join(PLUGIN_SRC, 'index.js')).resolve(
        '@animus-ui/extract/session'
      )
    ),
  ]);

  const parent = makeTempRoot('animus-code-identity-');
  const copies = dirs.map((dir, index) => {
    const copy = join(parent, String(index));
    cpSync(dir, copy, { recursive: true });
    return copy;
  });
  const before = codeIdentity(copies);
  writeFileSync(join(copies[0], 'types-only.d.ts'), 'export {};\n');
  expect(codeIdentity(copies)).toBe(before);
  for (const copy of copies) {
    const edited = join(copy, 'edited.js');
    writeFileSync(edited, 'export const a = 1;\n');
    const withFile = codeIdentity(copies);
    expect(withFile).not.toBe(before);
    writeFileSync(edited, 'export const a = 2;\n');
    expect(codeIdentity(copies)).not.toBe(withFile);
  }
});

test('two withAnimus calls in one process with the same options share one analysis', async () => {
  const root = createApp();
  const options = {
    system: './src/system.ts',
    root,
    turbopack: { mode: 'on' as const },
  };
  const phase = 'phase-production-build';
  const [first, second, other] = await Promise.all([
    withAnimus(options)({})(phase),
    withAnimus(options)({})(phase),
    withAnimus({ ...options, prefix: 'x' })({})(phase),
  ]);

  expect(loaderOptions(first)).toBeDefined();
  expect(loaderOptions(second)).toBe(loaderOptions(first));
  expect(loaderOptions(other)?.sessionId).not.toBe(
    loaderOptions(first)?.sessionId
  );
}, 60000);

test('the config analyses in every phase that compiles', async () => {
  const phases = Object.entries(
    createRequire(join(PLUGIN_SRC, 'index.js'))('next/constants') as Record<
      string,
      string
    >
  )
    .filter(([name]) => name.startsWith('PHASE_'))
    .map(([, phase]) => phase);
  expect(phases.filter(analysesIn).sort()).toEqual([
    'phase-analyze',
    'phase-development-server',
    'phase-production-build',
  ]);

  const root = createApp();
  const configure = withAnimus({
    system: './src/system.ts',
    root,
    turbopack: { mode: 'on' },
  })({});
  expect(loaderOptions(await configure('phase-analyze'))).toBeDefined();
  expect(loaderOptions(await configure('phase-production-server'))).toBe(
    undefined
  );
}, 60000);
