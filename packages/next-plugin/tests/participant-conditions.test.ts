import {
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { join, resolve } from 'path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import { ExtractionSession } from '../../extract/session/extraction-session';
import { getSharedCss, sessionKey } from '../../extract/session/singleton';
import {
  disposeTempRoots,
  makeTempRoot,
  resetAnimusGlobals,
} from '../../extract/tests/session/session-fixtures';
import { AnimusWebpackPlugin } from '../src/plugin';

const REPO_ROOT = resolve(__dirname, '../../..');

type PluginCompiler = Parameters<AnimusWebpackPlugin['apply']>[0];
type RunHandler = Parameters<PluginCompiler['hooks']['run']['tapPromise']>[1];

let restoreGlobals: () => void;

beforeEach(() => {
  restoreGlobals = resetAnimusGlobals();
});

afterEach(() => {
  restoreGlobals();
  disposeTempRoots();
});

function createProject(systemImport: string): string {
  const root = realpathSync(makeTempRoot('animus-conditions-'));
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, 'node_modules', '@animus-ui'), { recursive: true });
  for (const name of ['core', 'react', 'properties']) {
    symlinkSync(
      join(REPO_ROOT, 'packages', name),
      join(root, 'node_modules', '@animus-ui', name)
    );
  }
  writeFileSync(join(root, 'package.json'), '{"name":"app"}');
  const kit = join(root, 'node_modules', '@kits', 'ui');
  mkdirSync(join(kit, 'src'), { recursive: true });
  writeFileSync(
    join(kit, 'package.json'),
    JSON.stringify({
      name: '@kits/ui',
      exports: {
        '.': {
          animus: { browser: './src/browser.ts', node: './src/node.ts' },
          browser: './dist/browser.mjs',
          node: './dist/node.mjs',
        },
        './definition': {
          animus: './src/definition.ts',
          default: './dist/definition.mjs',
        },
      },
    })
  );
  const kitSystem = (group: string) =>
    `import { createSystem } from '@animus-ui/react';
import { ${group} } from '@animus-ui/core/groups';

export const ds = createSystem().addGroup('${group}', ${group}).build().seal();
`;
  writeFileSync(
    join(kit, 'src', 'browser.ts'),
    kitSystem('color') + "export const brand = '#111111';\n"
  );
  writeFileSync(
    join(kit, 'src', 'node.ts'),
    kitSystem('space') + "export const brand = '#222222';\n"
  );
  writeFileSync(
    join(kit, 'src', 'definition.ts'),
    kitSystem('color') + "export const brand = '#333333';\n"
  );
  mkdirSync(join(kit, 'dist'), { recursive: true });
  for (const name of ['browser', 'node', 'definition']) {
    writeFileSync(join(kit, 'dist', `${name}.mjs`), 'export const ds = {};\n');
  }
  writeFileSync(
    join(root, 'src', 'system.ts'),
    `import { createSystem, createTheme } from '@animus-ui/react';
import { layout } from '@animus-ui/core/groups';
import { ds as kit, brand } from '${systemImport}';

export const tokens = createTheme().addColors({ brand: { 500: brand } }).build();

export const ds = createSystem({ includes: [kit] }).addGroup('layout', layout).build().seal();
`
  );
  writeFileSync(join(root, 'src', 'App.tsx'), 'export const App = 1;\n');
  return root;
}

function createCompiler(root: string, name: string, condition: string) {
  const run: RunHandler[] = [];
  const watchRun: RunHandler[] = [];
  const watchClose: Array<() => void> = [];
  const compiler: PluginCompiler = {
    hooks: {
      run: { tapPromise: (_name: string, fn: RunHandler) => void run.push(fn) },
      watchRun: {
        tapPromise: (_name: string, fn: RunHandler) => void watchRun.push(fn),
      },
      watchClose: {
        tap: (_name: string, fn: () => void) => void watchClose.push(fn),
      },
      compilation: { tap: () => {} },
      thisCompilation: { tap: () => {} },
    },
    context: root,
    options: {
      name,
      resolve: { conditionNames: ['webpack', 'production', condition] },
    },
    webpack: {
      Compilation: { PROCESS_ASSETS_STAGE_ADDITIONAL: -100 },
      sources: { RawSource: class {} },
      NormalModule: {
        getCompilationHooks: () => ({ needBuild: { tapAsync: () => {} } }),
      },
    },
  };
  return {
    compiler,
    run: () => run[0](compiler),
    watchRun: (modified?: string[]) => {
      compiler.modifiedFiles = modified ? new Set(modified) : undefined;
      return watchRun[0](compiler);
    },
    watchClose: () => watchClose.forEach((fn) => fn()),
  };
}

type Side = 'client' | 'server';

async function runBuild(
  root: string,
  order: readonly [Side, Side]
): Promise<{ css: string } | { rejected: unknown }> {
  const plugins = {
    client: new AnimusWebpackPlugin(
      { system: './src/system.ts' },
      { build: 'b' }
    ),
    server: new AnimusWebpackPlugin(
      { system: './src/system.ts' },
      { build: 'b' }
    ),
  };
  const compilers = {
    client: createCompiler(root, 'client', 'browser'),
    server: createCompiler(root, 'server', 'node'),
  };
  for (const side of ['client', 'server'] as const) {
    plugins[side].apply(compilers[side].compiler);
  }
  await compilers[order[0]].run();
  try {
    await compilers[order[1]].run();
  } catch (rejected) {
    return { rejected };
  }
  return { css: getSharedCss(sessionKey('b', root)) };
}

const ORDERS = [
  ['client', 'server'],
  ['server', 'client'],
] as const;

describe('one agreed system authority', () => {
  test("a build's system never depends on which participant arrives first", async () => {
    for (const order of ORDERS) {
      resetAnimusGlobals();
      const outcome = await runBuild(
        createProject('@kits/ui/definition'),
        order
      );
      expect(outcome, order.join(' then ')).toEqual({
        css: expect.stringContaining('#333333'),
      });
    }
    for (const order of ORDERS) {
      resetAnimusGlobals();
      const outcome = await runBuild(createProject('@kits/ui'), order);
      expect('rejected' in outcome, order.join(' then ')).toBe(true);
      if (!('rejected' in outcome)) continue;
      expect(outcome.rejected).toMatchObject({
        code: 'SessionConfigurationConflict',
      });
      expect(String(outcome.rejected)).toContain('browser]');
      expect(String(outcome.rejected)).toContain('node]');
    }
  }, 60000);

  test('a failed reload leaves the committed authority', async () => {
    const root = createProject('@kits/ui/definition');
    const participant = (condition: string) => {
      const session = new ExtractionSession(
        { system: './src/system.ts' },
        { build: 'b' }
      );
      session.rootDir = root;
      session.conditions = ['webpack', 'development', condition];
      return session;
    };
    const owner = participant('browser');
    const other = participant('node');
    await owner.runFullPipeline();
    await other.agreeWithSystemAuthority();

    const systemPath = join(root, 'src', 'system.ts');
    writeFileSync(
      systemPath,
      readFileSync(systemPath, 'utf-8').replace(
        '@kits/ui/definition',
        '@kits/ui'
      )
    );
    const brokenPath = join(root, 'src', 'Broken.tsx');
    writeFileSync(brokenPath, 'export const Broken = (;\n');
    await expect(
      owner.handleWatchUpdate({
        modifiedFiles: new Set([systemPath, brokenPath]),
        removedFiles: new Set(),
      })
    ).rejects.toThrow();

    expect(getSharedCss(owner.key)).toContain('#333333');
    await expect(other.agreeWithSystemAuthority()).resolves.toBeUndefined();
  }, 60000);

  test('a reload discards every other context proof', async () => {
    const root = createProject('@kits/ui');
    const manifestPath = join(
      root,
      'node_modules',
      '@kits',
      'ui',
      'package.json'
    );
    const exportsTo = (node: string) =>
      writeFileSync(
        manifestPath,
        JSON.stringify({
          name: '@kits/ui',
          exports: {
            '.': {
              animus: { browser: './src/definition.ts', node },
              default: './dist/definition.mjs',
            },
          },
        })
      );
    exportsTo('./src/definition.ts');
    const participant = (condition: string) => {
      const session = new ExtractionSession(
        { system: './src/system.ts' },
        { build: 'b' }
      );
      session.rootDir = root;
      session.conditions = ['webpack', 'development', condition];
      return session;
    };
    const owner = participant('browser');
    const other = participant('node');
    await owner.runFullPipeline();
    await other.agreeWithSystemAuthority();

    exportsTo('./src/node.ts');
    const systemPath = join(root, 'src', 'system.ts');
    writeFileSync(systemPath, readFileSync(systemPath, 'utf-8'));
    await owner.handleWatchUpdate({
      modifiedFiles: new Set([systemPath, manifestPath]),
      removedFiles: new Set(),
    });

    expect(getSharedCss(owner.key)).toContain('#333333');
    await expect(other.agreeWithSystemAuthority()).rejects.toThrow(
      'SessionConfigurationConflict'
    );
  }, 60000);

  test('a participant attaching again writes through the current publisher', async () => {
    const root = createProject('@kits/ui/definition');
    const client = createCompiler(root, 'client', 'browser');
    const server = createCompiler(root, 'server', 'node');
    for (const side of [client, server]) {
      new AnimusWebpackPlugin(
        { system: './src/system.ts' },
        { build: 'b' }
      ).apply(side.compiler);
    }
    await client.watchRun();
    await server.watchRun();
    client.watchClose();

    const definition = join(
      root,
      'node_modules',
      '@kits',
      'ui',
      'src',
      'definition.ts'
    );
    writeFileSync(
      definition,
      readFileSync(definition, 'utf-8').replace('#333333', '#444444')
    );
    await server.watchRun([definition]);
    expect(getSharedCss(sessionKey('b', root))).toContain('#444444');

    await client.watchRun();
    const appPath = join(root, 'src', 'App.tsx');
    writeFileSync(appPath, 'export const App = 2;\n');
    await client.watchRun([appPath]);

    const css = getSharedCss(sessionKey('b', root));
    expect(css).toContain('#444444');
    expect(css).not.toContain('#333333');
  }, 60000);
});
