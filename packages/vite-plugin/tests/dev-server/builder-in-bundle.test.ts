import { cpSync, mkdirSync, symlinkSync } from 'fs';
import { join } from 'path';
import { createBuilder } from 'vite-plus';
import { describe, expect, it, vi } from 'vitest';

import {
  probeEnginePrerequisites,
  REPO_ROOT,
} from '../../../extract/tests/engine-prerequisites';
import { animusExtract } from '../../src/index';
import { createDevFixture } from './fixture';

import type { DevFixture } from './fixture';
import type { Logger } from 'vite-plus';

vi.setConfig({ testTimeout: 60_000 });

const SHIPPED = 'animus.bundle.system-builder-shipped';

const forbidBuilderRoot = {
  name: 'forbid-runtime-builder-root',
  enforce: 'pre' as const,
  resolveId(id: string): null {
    if (id === '@animus-ui/react' || id === '@animus-ui/core') {
      throw new Error('the builder root is compile-time only');
    }
    return null;
  },
};

interface LoggedBuildConfig {
  root: string;
  configFile: false;
  customLogger: Logger;
  resolve: { alias: Array<{ find: RegExp; replacement: string }> };
  plugins: Array<ReturnType<typeof animusExtract> | typeof forbidBuilderRoot>;
  environments: {
    client: { build: { outDir: string; rollupOptions: { input: string } } };
  };
}

interface BuildCase {
  runtimeRead?: string;
  verbose?: boolean;
  guard?: boolean;
  alias?: LoggedBuildConfig['resolve']['alias'];
  setup?: (fixture: DevFixture) => void;
}

async function buildLog(build: BuildCase = {}): Promise<string[]> {
  const fixture = createDevFixture();
  try {
    fixture.write(
      'package.json',
      '{"name":"animus-builder-fixture","private":true,"type":"module","sideEffects":false}\n'
    );
    fixture.write(
      'src/main.ts',
      `import { Button } from './Button';\nimport { Sentinel } from './Sentinel';\n${build.runtimeRead ?? ''}\n\nObject.assign(globalThis, { roots: [Button, Sentinel] });\n`
    );
    build.setup?.(fixture);
    const lines: string[] = [];
    const record = (message: string) => {
      lines.push(message);
    };
    const startBuild = createBuilder as (
      config: LoggedBuildConfig
    ) => Promise<{ buildApp(): Promise<void> }>;
    const builder = await startBuild({
      root: fixture.root,
      configFile: false,
      customLogger: {
        info: record,
        warn: record,
        warnOnce: record,
        error: record,
        clearScreen: () => {},
        hasErrorLogged: () => false,
        hasWarned: false,
      },
      resolve: { alias: build.alias ?? [] },
      plugins: [
        ...(build.guard ? [forbidBuilderRoot] : []),
        animusExtract({
          system: './src/ds.ts',
          verbose: build.verbose ?? true,
        }),
      ],
      environments: {
        client: {
          build: {
            outDir: 'dist',
            rollupOptions: { input: join(fixture.root, 'src', 'main.ts') },
          },
        },
      },
    });
    await builder.buildApp();
    return lines.filter((line) => line.includes(SHIPPED));
  } finally {
    fixture.dispose();
  }
}

function withKitCopy(fixture: DevFixture): void {
  const copy = join(fixture.root, 'src/kit/node_modules/@animus-ui/core');
  const system = join(REPO_ROOT, 'packages/core');
  mkdirSync(copy, { recursive: true });
  cpSync(join(system, 'dist'), join(copy, 'dist'), { recursive: true });
  cpSync(join(system, 'package.json'), join(copy, 'package.json'));
  symlinkSync(join(system, 'node_modules'), join(copy, 'node_modules'));
  fixture.write(
    'src/kit/index.ts',
    "import { createTheme } from '@animus-ui/core';\n\nexport const kitTheme = createTheme().addColors({ foreign: 'purple' }).build();\n"
  );
}

const READS_SYSTEM =
  "import { ds } from './ds';\n\nObject.assign(globalThis, { system: ds });";

const prerequisites = probeEnginePrerequisites();
const suite = prerequisites.ok ? describe : describe.skip;

suite('a production client build and the system builder', () => {
  it('reports a bundle that ships the builder, at info, with its import chain', async () => {
    const lines = await buildLog({ runtimeRead: READS_SYSTEM });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /ℹ \S+\.js: bundle: ships the system builder \(Animus's createSystem\)\. It is reached through src\/main\.ts → src\/ds\.ts: /
    );
    expect(lines[0]).toContain(
      'Where runtime code reads a value it builds, the builder ships with it; to drop it, import what runtime code reads from a module that holds the values as data. Where nothing reads one, a module\'s statements keep it: a package without "sideEffects" (false, or a list of the files that have side effects), a system built through a `let` rather than one `const`, `.asClass()` resolvers or components in the module that builds the system, or an import of that module that `verbatimModuleSyntax` keeps after extraction has replaced every read of it'
    );
  });

  it('reports nothing where the bundle drops the builder', async () => {
    expect(await buildLog()).toEqual([]);
  });

  it('a client import guard on the builder root fails no build', async () => {
    expect(await buildLog({ guard: true, verbose: false })).toEqual([]);
    expect(await buildLog({ guard: true })).toEqual([]);
  });

  it("reports the builder of a kit's own copy of the system package", async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { kitTheme } from './kit/index';\n\nObject.assign(globalThis, { kitTheme });",
      setup: withKitCopy,
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /ships the theme builder .* reached through src\/main\.ts → src\/kit\/index\.ts: /
    );
  });

  it('reports the builder of a system package resolved to its source', async () => {
    const lines = await buildLog({
      runtimeRead: READS_SYSTEM,
      alias: [
        {
          find: /^@animus-ui\/react$/,
          replacement: join(REPO_ROOT, 'packages/react/src/index.ts'),
        },
      ],
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /ships the system builder .* reached through src\/main\.ts → src\/ds\.ts: /
    );
  });

  it('a chain skips an importer the bundle tree-shook', async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { unused } from './shaken';\nimport { read } from './reader';\n\nexport const dead = () => unused;\nObject.assign(globalThis, { read });",
      setup: (fixture) => {
        fixture.write(
          'src/shaken.ts',
          "import { ds } from './ds';\n\nexport const unused = ds;\n"
        );
        fixture.write(
          'src/holder.ts',
          "import { ds } from './ds';\n\nexport const held = ds;\n"
        );
        fixture.write(
          'src/reader.ts',
          "import { held } from './holder';\n\nexport const read = () => held;\n"
        );
      },
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /reached through src\/main\.ts → src\/reader\.ts → src\/holder\.ts → src\/ds\.ts: /
    );
  });

  it('names the theme builder alone where only a theme is read', async () => {
    const themeOnly = await buildLog({
      runtimeRead:
        "import { tokens } from './theme';\n\nObject.assign(globalThis, { tokens });",
    });
    expect(themeOnly).toHaveLength(1);
    expect(themeOnly[0]).toMatch(
      /ships the theme builder \(Animus's createTheme\)\. It is reached through src\/main\.ts → src\/theme\.ts: /
    );

    const both = await buildLog({
      runtimeRead: `${READS_SYSTEM}\nimport { tokens } from './theme';\n\nObject.assign(globalThis, { tokens });`,
    });
    expect(both).toHaveLength(1);
    expect(both[0]).toMatch(
      /ships the system and theme builders \(Animus's createSystem and createTheme\)\./
    );
  });

  it('gives each shipped builder its own chain', async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { read } from './reader';\nimport { tokens } from './theme';\n\nObject.assign(globalThis, { read, tokens });",
      setup: (fixture) =>
        fixture.write(
          'src/reader.ts',
          "import { ds } from './ds';\n\nexport const read = () => ds;\n"
        ),
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /The system builder is reached through src\/main\.ts → src\/reader\.ts → src\/ds\.ts; the theme builder is reached through src\/main\.ts → src\/theme\.ts: one import path to each/
    );
  });

  it("keeps each chunk's chain with its own package copy", async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { tokens } from './theme';\n\nObject.assign(globalThis, { tokens });\nvoid import('./kit/index').then((kit) => Object.assign(globalThis, { kitTheme: kit.kitTheme }));",
      setup: withKitCopy,
    });

    expect(lines).toHaveLength(2);
    expect(lines).toContainEqual(
      expect.stringMatching(/reached through src\/main\.ts → src\/theme\.ts: /)
    );
    expect(lines).toContainEqual(
      expect.stringMatching(
        /reached through src\/main\.ts → src\/kit\/index\.ts: /
      )
    );
  });

  it('a holder the bundle tree-shook explains nothing', async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { unusedTheme } from './shaken-builder';\nimport { kitTheme } from './kit/index';\n\nexport const dead = () => unusedTheme;\nObject.assign(globalThis, { kitTheme });",
      setup: (fixture) => {
        withKitCopy(fixture);
        fixture.write(
          'src/kit/index.ts',
          "import * as animus from '@animus-ui/react';\n\nexport const kitTheme = animus.createTheme().addColors({ foreign: 'purple' }).build();\n"
        );
        fixture.write(
          'src/shaken-builder.ts',
          "import { createTheme } from '@animus-ui/react';\n\nexport const unusedTheme = () => createTheme().build();\n"
        );
      },
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /reached through src\/main\.ts → src\/kit\/index\.ts: /
    );
  });

  it('a type-only import of a builder holds nothing', async () => {
    const lines = await buildLog({
      runtimeRead:
        "import { read } from './reader';\nimport { marker } from './z-decoy';\n\nObject.assign(globalThis, { read, marker });",
      setup: (fixture) => {
        fixture.write(
          'src/reader.ts',
          "import { ds } from './ds';\n\nexport const read = () => ds;\n"
        );
        fixture.write(
          'src/z-decoy.ts',
          "import type { createSystem } from '@animus-ui/react';\n\nexport type Unused = ReturnType<typeof createSystem>;\nexport const marker = Object.assign(globalThis, { decoy: true });\n"
        );
      },
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /reached through src\/main\.ts → src\/reader\.ts → src\/ds\.ts: /
    );
  });
});
