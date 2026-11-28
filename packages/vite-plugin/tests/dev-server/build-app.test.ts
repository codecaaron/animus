import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { BuildEnvironment, createBuilder } from 'vite-plus';
import { describe, expect, it } from 'vitest';

import { animusExtract } from '../../src/index';
import { createDevFixture } from './fixture';

import type { Logger, ViteBuilder } from 'vite-plus';

const failing = { client: false };
const failClient = {
  name: 'fail-client',
  transform(this: { environment: { name: string } }) {
    if (failing.client && this.environment.name === 'client') {
      throw new Error('planned client failure');
    }
    return null;
  },
};

const slowSsr = {
  name: 'slow-ssr',
  enforce: 'pre' as const,
  async transform(this: { environment: { name: string } }) {
    if (this.environment.name === 'ssr') {
      await new Promise((settle) => setTimeout(settle, 300));
    }
    return null;
  },
};

interface EnvironmentBuild {
  build: {
    outDir: string;
    ssr?: true;
    rollupOptions: { input: string };
  };
}

interface ParallelBuildConfig {
  root: string;
  configFile: false;
  logLevel: 'silent';
  plugins: Array<
    typeof slowSsr | typeof failClient | ReturnType<typeof animusExtract>
  >;
  environments: { client: EnvironmentBuild; ssr: EnvironmentBuild };
  builder: { buildApp(app: ViteBuilder): Promise<void> };
}

type StartParallelBuild = (
  config: ParallelBuildConfig
) => Promise<{ buildApp(): Promise<void> }>;

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesUnder(join(dir, entry.name))
      : [join(dir, entry.name)]
  );
}

describe('environments built in parallel', () => {
  it('the first environment to close leaves the others their Session', async () => {
    const fixture = createDevFixture();
    try {
      const input = join(fixture.root, 'src', 'main.ts');
      const startParallelBuild = createBuilder as StartParallelBuild;
      const builder = await startParallelBuild({
        root: fixture.root,
        configFile: false,
        logLevel: 'silent',
        plugins: [slowSsr, animusExtract({ system: './src/ds.ts' })],
        environments: {
          client: {
            build: { outDir: 'dist/client', rollupOptions: { input } },
          },
          ssr: {
            build: { outDir: 'dist/ssr', ssr: true, rollupOptions: { input } },
          },
        },
        builder: {
          async buildApp(app) {
            await Promise.all([
              app.build(app.environments.client),
              app.build(app.environments.ssr),
            ]);
          },
        },
      });
      await builder.buildApp();

      const ssrCode = filesUnder(join(fixture.root, 'dist', 'ssr'))
        .filter((file) => file.endsWith('.js'))
        .map((file) => readFileSync(file, 'utf-8'))
        .join('\n');
      expect(ssrCode).toContain('createComponent');
      expect(ssrCode).not.toContain('.styles(');
    } finally {
      fixture.dispose();
    }
  });

  it('reports its extraction once, and the system load by its own time', async () => {
    const fixture = createDevFixture();
    try {
      const lines: string[] = [];
      const input = join(fixture.root, 'src', 'main.ts');
      const startLoggedBuild = createBuilder as (
        config: Omit<ParallelBuildConfig, 'logLevel'> & {
          customLogger: Logger;
        }
      ) => Promise<{ buildApp(): Promise<void> }>;
      const builder = await startLoggedBuild({
        root: fixture.root,
        configFile: false,
        customLogger: recordingLogger(lines),
        plugins: [
          slowSsr,
          animusExtract({ system: './src/ds.ts', verbose: true }),
        ],
        environments: {
          client: {
            build: { outDir: 'dist/client', rollupOptions: { input } },
          },
          ssr: {
            build: { outDir: 'dist/ssr', ssr: true, rollupOptions: { input } },
          },
        },
        builder: {
          async buildApp(app) {
            await Promise.all([
              app.build(app.environments.client),
              app.build(app.environments.ssr),
            ]);
          },
        },
      });
      await builder.buildApp();

      expect(lines.filter((line) => line.includes('Extracted '))).toHaveLength(
        1
      );
      const loads = lines
        .map((line) => /System loaded: .*\((\d+)ms\)/.exec(line)?.[1])
        .filter((ms) => ms !== undefined);
      const systemLoads = new Set(
        lines.map((line) => /system-load\s+(\d+)ms/.exec(line)?.[1])
      );
      expect(loads.length).toBeGreaterThan(0);
      for (const ms of loads) expect(systemLoads).toContain(ms);
    } finally {
      fixture.dispose();
    }
  });

  it('a builder reused while an earlier build still runs builds after it', async () => {
    const fixture = createDevFixture();
    try {
      const builds: Array<Promise<object | void>> = [];
      const builder = await parallelBuilder(fixture.root, async (app) => {
        const started = [
          app.build(app.environments.client),
          app.build(app.environments.ssr),
        ];
        builds.push(...started);
        await Promise.all(started);
      });
      failing.client = true;
      await expect(builder.buildApp()).rejects.toThrow(
        'planned client failure'
      );
      failing.client = false;
      await builder.buildApp();

      const outcomes = await Promise.allSettled(builds);
      expect(outcomes.map((outcome) => outcome.status)).toEqual([
        'rejected',
        'fulfilled',
        'fulfilled',
        'fulfilled',
      ]);
    } finally {
      failing.client = false;
      fixture.dispose();
    }
  });

  it('two environments under one name build one after the other', async () => {
    const fixture = createDevFixture();
    try {
      const builder = await parallelBuilder(fixture.root, async (app) => {
        const twin = new BuildEnvironment('client', app.config);
        await twin.init();
        await Promise.all([
          app.build(app.environments.client),
          app.build(twin),
        ]);
      });

      await expect(builder.buildApp()).resolves.toBeUndefined();
    } finally {
      fixture.dispose();
    }
  });
});

describe('finding lines of a real build', () => {
  it('end with their own code, named once', async () => {
    const fixture = createDevFixture();
    try {
      fixture.write(
        'src/ds.ts',
        `import { createSystem } from '@animus-ui/react';
import { color, space } from '@animus-ui/core/groups';
import './side';

export { tokens } from './theme';

export const ds = createSystem()
  .addGroup('space', space)
  .addGroup('surface', color)
  .addSelectors({ _quoted: '[data-x="&"]' })
  .build()
  .seal();
`
      );
      fixture.write(
        'src/side.ts',
        `import { createSystem } from '@animus-ui/react';

export function later() {
  return createSystem().build().registerGlobalStyles({});
}
`
      );
      fixture.write(
        'src/Probe.ts',
        `import { ds } from './ds';

const held = { '[data-y="&"]': { color: 'blue' } };

export const Probe = ds
  .styles({ '[data-x="&"]': { color: 'red' } })
  .asElement('div');

export const Held = ds.styles(held).asElement('div');
`
      );
      const lines: string[] = [];
      const startLoggedBuild = createBuilder as (config: {
        root: string;
        configFile: false;
        customLogger: Logger;
        plugins: ReturnType<typeof animusExtract>[];
        build: {
          outDir: string;
          write: false;
          rollupOptions: { input: string };
        };
      }) => Promise<{ buildApp(): Promise<void> }>;
      const builder = await startLoggedBuild({
        root: fixture.root,
        configFile: false,
        customLogger: recordingLogger(lines),
        plugins: [animusExtract({ system: './src/ds.ts', verbose: true })],
        build: {
          outDir: 'dist',
          write: false,
          rollupOptions: { input: join(fixture.root, 'src', 'main.ts') },
        },
      });
      await builder.buildApp();

      const findings = lines.filter((line) => /^\[animus\] [⚠ℹ✖] /.test(line));
      const codes = findings.map(
        (line) => / \[(animus\.[a-z.-]+)\]$/.exec(line)?.[1]
      );
      expect(codes).not.toContain(undefined);
      expect(codes).toEqual(
        expect.arrayContaining([
          'animus.selector.unsupported-subject',
          'animus.system.registration-unproved',
        ])
      );
      expect(
        findings.filter((line) => /(Probe|Held): skipped/.test(line))
      ).toHaveLength(2);
      for (const [index, line] of findings.entries()) {
        expect(line.split(codes[index]!), line).toHaveLength(2);
      }
      expect(lines.filter((line) => line.includes('(animus.'))).toEqual([]);
    } finally {
      fixture.dispose();
    }
  });
});

function recordingLogger(lines: string[]): Logger {
  const record = (message: string) => {
    lines.push(message);
  };
  return {
    info: record,
    warn: record,
    warnOnce: record,
    error: record,
    clearScreen: () => {},
    hasErrorLogged: () => false,
    hasWarned: false,
  };
}

function parallelBuilder(
  root: string,
  buildApp: (app: ViteBuilder) => Promise<void> = async (app) => {
    await Promise.all([
      app.build(app.environments.client),
      app.build(app.environments.ssr),
    ]);
  }
) {
  const input = join(root, 'src', 'main.ts');
  const startParallelBuild = createBuilder as StartParallelBuild;
  return startParallelBuild({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [slowSsr, failClient, animusExtract({ system: './src/ds.ts' })],
    environments: {
      client: { build: { outDir: 'dist/client', rollupOptions: { input } } },
      ssr: {
        build: { outDir: 'dist/ssr', ssr: true, rollupOptions: { input } },
      },
    },
    builder: { buildApp },
  });
}
