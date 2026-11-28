import {
  chmodSync,
  cpSync,
  mkdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { createRequire } from 'module';
import { dirname, join, resolve } from 'path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import {
  disposeTempRoots,
  makeTempRoot,
  resetAnimusGlobals,
} from '../../extract/tests/session/session-fixtures';
import {
  ANIMUS_TURBOPACK_RULE_GLOB,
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

const seam = vi.hoisted(() => ({ codeDirs: null as string[] | null }));

vi.mock('../src/turbopack-config', async (importOriginal) => {
  const actual: typeof import('../src/turbopack-config') =
    await importOriginal();
  return {
    ...actual,
    turbopackCodeDirs: (pluginDir: string) =>
      seam.codeDirs ?? actual.turbopackCodeDirs(pluginDir),
  };
});

let restoreGlobals: () => void;

beforeEach(() => {
  restoreGlobals = resetAnimusGlobals();
});

afterEach(() => {
  seam.codeDirs = null;
  vi.restoreAllMocks();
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
  symlinkSync(
    dirname(
      createRequire(join(PLUGIN_SRC, 'index.js')).resolve('next/package.json')
    ),
    join(root, 'node_modules', 'next')
  );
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

function animusRule(config: { turbopack: TurbopackOptions }) {
  const rule = config.turbopack.rules?.[ANIMUS_TURBOPACK_RULE_GLOB];
  return rule === undefined || Array.isArray(rule) || rule === false
    ? undefined
    : rule;
}

function loaderOptions(config: {
  turbopack: TurbopackOptions;
}): TurbopackLoaderOptions | undefined {
  const loader = animusRule(config)?.loaders?.[0];
  return typeof loader === 'object' ? loader.options : undefined;
}

const SESSION_OPTIONS = {
  system: './src/system.ts',
  turbopack: { mode: 'on' as const },
};

async function sessionIdOf(root: string): Promise<string | undefined> {
  const options = loaderOptions(
    await withAnimus({ ...SESSION_OPTIONS, root })({})('phase-production-build')
  );
  return typeof options?.sessionId === 'string' ? options.sessionId : undefined;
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

test("the session identity changes when the plugin's or the extractor's JavaScript changes", async () => {
  const root = createApp();
  const parent = makeTempRoot('animus-code-identity-');
  seam.codeDirs = turbopackCodeDirs(PLUGIN_SRC).map((dir, index) => {
    const copy = join(parent, String(index));
    cpSync(dir, copy, { recursive: true });
    return copy;
  });
  const [pluginCopy, extractCopy] = seam.codeDirs;

  const original = await sessionIdOf(root);
  expect(original).toBeDefined();
  writeFileSync(join(pluginCopy, 'types-only.d.ts'), 'export {};\n');
  mkdirSync(join(pluginCopy, 'folder.js'));
  expect(await sessionIdOf(root)).toBe(original);
  writeFileSync(join(pluginCopy, 'edited.js'), 'export const a = 1;\n');
  const pluginEdited = await sessionIdOf(root);
  expect(pluginEdited).not.toBe(original);
  writeFileSync(join(extractCopy, 'edited.js'), 'export const a = 1;\n');
  expect(await sessionIdOf(root)).not.toBe(pluginEdited);
}, 60000);

test('an unreadable code file gives the process a session of its own, reported once', async () => {
  const root = createApp();
  const parent = makeTempRoot('animus-code-unreadable-');
  seam.codeDirs = turbopackCodeDirs(PLUGIN_SRC).map((dir, index) => {
    const copy = join(parent, String(index));
    cpSync(dir, copy, { recursive: true });
    return copy;
  });
  const locked = join(seam.codeDirs[0], 'locked.js');
  writeFileSync(locked, 'export const a = 1;\n');
  chmodSync(locked, 0);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

  const first = await sessionIdOf(root);
  const second = await sessionIdOf(root);
  chmodSync(locked, 0o644);

  expect(first).toBeDefined();
  expect(second).toBe(first);
  expect(
    warn.mock.calls.filter(([line]) =>
      String(line).includes("could not fingerprint Animus's own code")
    )
  ).toHaveLength(1);
}, 60000);

test('the Turbopack rule for Next 16 runs the loader on installed files that define components', async () => {
  const root = createApp();
  const condition = animusRule(
    await withAnimus({ ...SESSION_OPTIONS, root })({})('phase-production-build')
  )?.condition;
  const branches =
    condition !== undefined &&
    typeof condition === 'object' &&
    'any' in condition
      ? condition.any
      : [];
  const content = branches.flatMap((branch) =>
    typeof branch === 'object' &&
    'content' in branch &&
    branch.content instanceof RegExp
      ? [branch.content]
      : []
  );
  expect(content).toHaveLength(1);
  expect(content[0].test("ds.styles({}).asElement('div')")).toBe(true);
  expect(content[0].test('export const a = 1;')).toBe(false);
}, 60000);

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
  expect(phases.filter((phase) => analysesIn(phase)).sort()).toEqual([
    'phase-analyze',
    'phase-development-server',
    'phase-production-build',
  ]);
  const next = (command: string) => [
    'node',
    '/app/node_modules/next/dist/bin/next',
    command,
  ];
  expect(analysesIn('phase-analyze', next('analyze'))).toBe(true);
  expect(analysesIn('phase-production-build', next('analyze'))).toBe(false);
  expect(analysesIn('phase-production-build', next('typegen'))).toBe(false);
  expect(analysesIn('phase-production-build', next('build'))).toBe(true);
  expect(
    analysesIn('phase-development-server', [
      'node',
      '/app/node_modules/next/dist/telemetry/detached-flush.js',
      'dev',
    ])
  ).toBe(false);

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
