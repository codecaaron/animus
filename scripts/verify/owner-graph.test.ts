import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import viteConfig from '../../vite.config';
import {
  type PackageManifest,
  type RootTask,
  type TaskGraphConfig,
  readManifest,
} from './manifest-model';
import {
  discoverWorkspaceManifests,
  resolveDistDependencyClosure,
} from './workspace-graph';

type Owner = {
  directory: string;
  manifest: PackageManifest;
  worker: boolean;
};

const ROOT = resolve(import.meta.dirname, '../..');
const temporaryDirectories: string[] = [];
const consumerTargets = [
  'next',
  'showcase',
  'svelte',
  'vite',
  'vinext',
  'react-router',
] as const;
const workerTargets = ['showcase', 'vite', 'vinext', 'react-router'] as const;
const compatibilityAssertionTasks = {
  'verify:assert:react-router':
    'vp run @animus-ui/react-router-app#verify:assert',
  'verify:assert:vinext': 'vp run @animus-ui/vinext-app#verify:assert',
} as const;

function currentSurfaceFiles(): string[] {
  const directoryRoots = ['.github', 'docs', 'e2e', 'packages', 'scripts'];
  const fileRoots = ['AGENTS.md', 'CLAUDE.md', 'README.md', 'package.json'];
  // Archived plans, legacy source, and in-flight spec artifacts are evidence
  // inputs, not current executable or contributor surfaces.
  const excludedTrees = ['docs/superpowers', 'legacy', 'openspec/changes'];
  // Entry criterion: the directory holds no current contributor or
  // executable surface. PRUNE_DIRS in scripts/verify/topology.ts answers a
  // different question — no authored source for an import walk — so the two
  // lists differ on purpose; merging them changes what this gate scans.
  const ignoredDirectories = new Set([
    '.animus',
    '.next',
    '.receipts',
    '.react-router',
    '.vite',
    '.wrangler',
    'build',
    'dist',
    'node_modules',
    'target',
    'tmp',
  ]);
  const includedExtensions = /\.(?:c?js|jsonc?|mdx?|mjs|sh|tsx?|ya?ml)$/;
  // These files mention retired names only as negative contracts or receipt
  // fixtures; they neither invoke nor document executable commands.
  const nonCallerContractFiles = new Set([
    'packages/_assertions/__tests__/receipt.test.ts',
    'scripts/verify/owner-graph.test.ts',
  ]);
  const files: string[] = [];

  function visit(relativePath: string): void {
    if (
      excludedTrees.some(
        (tree) => relativePath === tree || relativePath.startsWith(`${tree}/`)
      )
    ) {
      return;
    }
    const absolutePath = join(ROOT, relativePath);
    if (!existsSync(absolutePath)) return;

    const entries = readdirSync(absolutePath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!ignoredDirectories.has(entry.name)) {
          visit(join(relativePath, entry.name));
        }
        continue;
      }
      if (!entry.isFile()) continue;

      const path = join(relativePath, entry.name);
      if (
        includedExtensions.test(entry.name) &&
        !nonCallerContractFiles.has(path)
      ) {
        files.push(path);
      }
    }
  }

  for (const path of fileRoots) {
    if (existsSync(join(ROOT, path))) files.push(path);
  }
  for (const directory of directoryRoots) {
    visit(directory);
  }

  return files;
}

function temporaryDirectory(prefix: string): string {
  const directory = mkdtempSync(resolve(tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

function discoverOwners(): Owner[] {
  const directories = [
    'packages/showcase',
    ...readdirSync(join(ROOT, 'e2e'), { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          entry.name !== 'packed-app' &&
          existsSync(join(ROOT, 'e2e', entry.name, 'package.json'))
      )
      .map((entry) => `e2e/${entry.name}`),
  ];

  return directories.map((directory) => ({
    directory,
    manifest: readManifest(join(ROOT, directory, 'package.json')),
    worker: existsSync(join(ROOT, directory, 'wrangler.jsonc')),
  }));
}

function rootTasks(): Record<string, RootTask> {
  // SAFETY: `vite.config.ts` declares `run.tasks`; TaskGraphConfig models that
  // slice with every level optional, so the read below cannot assume presence.
  const config = viteConfig as TaskGraphConfig;

  return config.run?.tasks ?? {};
}

function sequentialCommands(command: string | undefined): string[] {
  return (command ?? '')
    .split(/\s*&&\s*/)
    .map((entry) => entry.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('workspace dependency closure', () => {
  it('derives every reachable dist-bearing production workspace dependency', () => {
    const workspace = discoverWorkspaceManifests(ROOT);
    const expected = new Map<string, string[]>([
      [
        '@animus-ui/showcase',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/next-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/next-plugin',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
        ],
      ],
      [
        '@animus-ui/next16-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/next-plugin',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
        ],
      ],
      [
        '@animus-ui/vite-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/svelte-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/effect-ui-app',
        [
          '@animus-ui/core',
          '@animus-ui/effect-ui',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/vinext-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/react-router-app',
        [
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
          '@animus-ui/vite-plugin',
        ],
      ],
      [
        '@animus-ui/rollup-app',
        [
          '@animus-ui/cli',
          '@animus-ui/core',
          '@animus-ui/extract',
          '@animus-ui/properties',
          '@animus-ui/react',
          '@animus-ui/test-ds',
          '@animus-ui/unplugin',
        ],
      ],
    ]);

    for (const [owner, packageNames] of expected) {
      expect(
        resolveDistDependencyClosure(workspace, owner)
          .map((entry) => entry.name)
          .sort()
      ).toEqual(packageNames);
    }
  });

  it('recognizes a nested export as a dist-bearing package entry', () => {
    const workspace = discoverWorkspaceManifests(ROOT);
    const extract = workspace.get('@animus-ui/extract');

    expect(extract?.distEntries).toContain('./dist/index.cjs');
  });
});

describe('root verification graph', () => {
  it('offers non-gating TypeScript coverage over the unit target set', () => {
    const tasks = rootTasks();
    const unitCommand = tasks['verify:unit:ts']?.command;
    const coverageCommand = tasks['verify:coverage:ts']?.command;
    // Both need a fresh native engine, which the targets probe files through.
    const napiGate = 'bash scripts/verify/with-fresh-napi.sh ';
    const unitRunner = `${napiGate}bunx vp test run `;
    const unitTargets = unitCommand?.replace(unitRunner, '');
    const coverageExclusionArguments = [
      '**/dist/**',
      'legacy/**',
      'packages/extract/index*.js',
      '**/__tests__/**',
      '**/tests/**',
      '**/__fixtures__/**',
    ]
      .map((pattern) => `--coverage.exclude='${pattern}'`)
      .join(' ');

    expect(unitCommand?.startsWith(unitRunner)).toBe(true);
    expect(coverageCommand).toBe(
      `${napiGate}bunx vitest run ${unitTargets} --coverage.enabled --coverage.provider=v8 --coverage.reporter=text --coverage.reporter=lcov --coverage.reportsDirectory=coverage/ts ${coverageExclusionArguments}`
    );
    expect(tasks.verify?.dependsOn).not.toContain('verify:coverage:ts');
    expect(tasks['verify:full']?.command).not.toContain('verify:coverage:ts');
  });

  it('keeps the root verify claim fast and owns Worker contracts exactly once', () => {
    const tasks = rootTasks();
    const fastLeaves = tasks.verify?.dependsOn ?? [];

    expect(fastLeaves).toEqual([
      'verify:lint',
      'verify:compile',
      'verify:types',
      'verify:unit:ts',
      'verify:unit:rust',
      'verify:clippy',
      'verify:canary',
      'verify:workers:contracts',
    ]);
    expect(
      fastLeaves.filter((task) => task === 'verify:workers:contracts')
    ).toHaveLength(1);
    expect(fastLeaves).not.toContain('verify:integration');
    expect(fastLeaves.some((task) => task.startsWith('verify:build:'))).toBe(
      false
    );
  });

  it('makes verify:full the ordered complete local claim over workspace owners', () => {
    const tasks = rootTasks();
    const full = tasks['verify:full'];
    const commands = sequentialCommands(full?.command);

    expect(full?.dependsOn).toBeUndefined();
    expect(commands).toEqual([
      'vp run build:extractor',
      'vp run build:ts',
      'vp run verify',
      "vp run --fail-if-no-match -F './e2e/*' -F '!animus-packed-app' -F './packages/showcase' verify",
      'vp run verify:parity',
      'vp run verify:integration',
      'vp run verify:hygiene:rust',
      'vp run verify:packed',
    ]);

    const command = full?.command ?? '';
    for (const owner of discoverOwners()) {
      expect(command).not.toContain(owner.manifest.name);
    }
    for (const alias of [
      'verify:next',
      'verify:showcase',
      'verify:vite',
      'verify:vinext',
      'verify:react-router',
      'verify:build:',
      'verify:assert:',
      'verify:dry-run:',
    ]) {
      expect(command).not.toContain(alias);
    }
  });

  it('has no local CI projection or private before/after stages', () => {
    const taskNames = Object.keys(rootTasks());

    expect(taskNames).not.toContain('verify:ci');
    expect(taskNames.filter((task) => task.startsWith('_verify:'))).toEqual([]);
  });

  it('documents every Change-Type Map command as copy-pasteable', () => {
    const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
    const changeMap = agents
      .split('### Change-Type Map')[1]
      ?.split('### Cache Tiers')[0];
    expect(changeMap).toBeDefined();

    const commands = (changeMap ?? '')
      .split('\n')
      .map((line) => line.match(/^\|\s*`[^`]+`[^|]*\|\s*`([^`]+)`\s*\|$/)?.[1])
      .filter((command): command is string => command !== undefined);
    expect(commands.length).toBeGreaterThan(20);
    for (const command of commands) {
      for (const segment of command.split(' && ')) {
        expect(segment, command).toMatch(/^(?:vp run|bunx vp test run)\b/);
      }
    }
  });

  it('has no live obsolete consumer orchestration references', () => {
    const tasks = rootTasks();
    const taskNames = Object.keys(tasks);
    const consumerTaskPattern = new RegExp(
      `^(?:verify(?::(?:build|assert|dry-run))?|build):(?:${consumerTargets.join('|')})$`
    );
    const remainingConsumerTasks = taskNames
      .filter((task) => consumerTaskPattern.test(task))
      .sort();

    expect(remainingConsumerTasks).toEqual(
      Object.keys(compatibilityAssertionTasks).sort()
    );
    for (const [task, command] of Object.entries(compatibilityAssertionTasks)) {
      expect(tasks[task]?.command).toBe(command);
      expect(tasks[task]?.dependsOn).toBeUndefined();
    }

    const wrapperPaths = consumerTargets.flatMap((target) => [
      `scripts/verify/build-${target}.sh`,
      `scripts/verify/assert-${target}.sh`,
    ]);
    for (const path of wrapperPaths) {
      expect(existsSync(join(ROOT, path)), path).toBe(false);
    }

    const consumerPattern = consumerTargets.join('|');
    const workerPattern = workerTargets.join('|');
    const retiredFamilyPatterns = [
      new RegExp(
        `(?:^|[^#\\w-])verify:build:(?:${consumerPattern}|\\*)(?![\\w-])`
      ),
      new RegExp(
        `(?:^|[^#\\w-])verify:assert:(?:${consumerPattern}|\\*)(?![\\w-])`
      ),
      new RegExp(
        `(?:^|[^#\\w-])verify:dry-run:(?:${workerPattern}|\\*)(?![\\w-])`
      ),
      new RegExp(
        `(?:^|[^#\\w-])_verify:dry-run:(?:${workerPattern}|\\*):after-build(?![\\w-])`
      ),
      new RegExp(`(?:^|[^#\\w-])verify:(?:${consumerPattern})(?![\\w-])`),
      new RegExp(
        `(?:bunx\\s+)?vp\\s+run\\s+build:(?:${workerPattern}|\\*)(?![\\w-])`
      ),
      new RegExp(
        `scripts/verify/(?:build|assert)-(?:${consumerPattern}|\\*)\\.sh(?![\\w-])`
      ),
    ];
    const references = currentSurfaceFiles().flatMap((path) => {
      const lines = readFileSync(join(ROOT, path), 'utf8').split('\n');
      return lines.flatMap((line, index) =>
        retiredFamilyPatterns.some((pattern) => pattern.test(line))
          ? [`${path}:${index + 1}: ${line.trim()}`]
          : []
      );
    });

    expect(references).toEqual([]);
  });

  // 31 since verify:bench, the speed gate the owner asked for as a task.
  it('keeps the root graph at or below the 31-task anti-reproliferation budget (G1)', () => {
    expect(Object.keys(rootTasks()).length).toBeLessThanOrEqual(31);
  });

  it('presents exactly four ordinary contributor workflow shapes', () => {
    const agents = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');
    const ordinaryWorkflows = agents
      .split('#### Ordinary Workflows')[1]
      ?.split('#### Atomic Diagnostics')[0];
    expect(ordinaryWorkflows).toBeDefined();

    const commands = (ordinaryWorkflows ?? '')
      .split('\n')
      .map((line) => line.match(/^\|[^|]+\|\s*`([^`]+)`\s*\|/)?.[1])
      .filter((command): command is string => command !== undefined);

    expect(commands).toHaveLength(4);
    expect(
      commands.filter((command) => command === 'vp run verify')
    ).toHaveLength(1);
    expect(
      commands.filter((command) => command === 'vp run verify:full')
    ).toHaveLength(1);
    expect(
      commands.filter((command) => /^vp run @[^#]+#verify$/.test(command))
    ).toHaveLength(1);
    expect(
      commands.filter(
        (command) =>
          command.startsWith('vp run --fail-if-no-match -F ') &&
          command.endsWith(' verify')
      )
    ).toHaveLength(1);
  });
});

describe('package-owned consumer verification', () => {
  it('consumer owner claims are complete', () => {
    const owners = discoverOwners();
    const fakeRoot = temporaryDirectory('animus-owner-graph-fake-vp-');
    const fakeBin = join(fakeRoot, 'bin');
    const callLog = join(fakeRoot, 'calls.log');
    mkdirSync(fakeBin, { recursive: true });
    writeFileSync(
      join(fakeBin, 'vp'),
      `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$VP_CALLS"
if [ "\${VP_FAIL_TASK:-}" = "\${2:-}" ]; then
  exit 19
fi
`
    );
    chmodSync(join(fakeBin, 'vp'), 0o755);

    const PREFIXED_OWNERS = ['@animus-ui/next-app', '@animus-ui/vite-app'];
    expect(owners.map((owner) => owner.manifest.name).sort()).toEqual([
      '@animus-ui/effect-ui-app',
      '@animus-ui/next-app',
      '@animus-ui/next16-app',
      '@animus-ui/react-router-app',
      '@animus-ui/rollup-app',
      '@animus-ui/showcase',
      '@animus-ui/svelte-app',
      '@animus-ui/vinext-app',
      '@animus-ui/vite-app',
    ]);

    for (const owner of owners) {
      const scripts = owner.manifest.scripts ?? {};
      expect(scripts['verify:build'], owner.manifest.name).toBeDefined();
      expect(scripts['verify:assert'], owner.manifest.name).toBeDefined();
      expect(scripts.verify, owner.manifest.name).toBeDefined();

      if (owner.worker) {
        expect(scripts['verify:dry-run'], owner.manifest.name).toBeDefined();
      } else {
        expect(scripts['verify:dry-run'], owner.manifest.name).toBeUndefined();
      }
      // These owners build a prefixed variant (prefixed-variant/).
      if (PREFIXED_OWNERS.some((name) => name === owner.manifest.name)) {
        expect(scripts['verify:prefixed'], owner.manifest.name).toBeDefined();
      }

      writeFileSync(callLog, '');
      const result = spawnSync('bash', ['-c', scripts.verify ?? ''], {
        cwd: join(ROOT, owner.directory),
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
          VP_CALLS: callLog,
        },
      });
      const expectedCalls = [`run ${owner.manifest.name}#verify:build`];
      if (scripts['verify:tsc']) {
        expectedCalls.push(`run ${owner.manifest.name}#verify:tsc`);
      }
      expectedCalls.push(`run ${owner.manifest.name}#verify:assert`);
      if (owner.worker) {
        expectedCalls.push(`run ${owner.manifest.name}#verify:dry-run`);
      }
      // A prefixed variant's build and assertions run with its owner's own.
      if (scripts['verify:prefixed']) {
        expectedCalls.push(`run ${owner.manifest.name}#verify:prefixed`);
      }

      expect(result.status, owner.manifest.name).toBe(0);
      expect(readFileSync(callLog, 'utf8').trim().split('\n')).toEqual(
        expectedCalls
      );
      expect(scripts.verify).not.toContain('verify:workers:contracts');
    }

    const worker = owners.find(
      (owner) => owner.manifest.name === '@animus-ui/vite-app'
    );
    expect(worker).toBeDefined();
    writeFileSync(callLog, '');
    const failed = spawnSync(
      'bash',
      ['-c', worker?.manifest.scripts?.verify ?? ''],
      {
        cwd: join(ROOT, worker?.directory ?? ''),
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${fakeBin}:${process.env.PATH ?? ''}`,
          VP_CALLS: callLog,
          VP_FAIL_TASK: '@animus-ui/vite-app#verify:assert',
        },
      }
    );
    expect(failed.status).toBe(19);
    expect(readFileSync(callLog, 'utf8').trim().split('\n')).toEqual([
      'run @animus-ui/vite-app#verify:build',
      'run @animus-ui/vite-app#verify:tsc',
      'run @animus-ui/vite-app#verify:assert',
    ]);
  });

  it('every consumer build runs through build-consumer, which clears it first', () => {
    const buildConsumer = 'bash ../../scripts/verify/build-consumer.sh';

    for (const owner of discoverOwners()) {
      const scripts = owner.manifest.scripts ?? {};
      expect(scripts['verify:build'], owner.manifest.name).toBe(buildConsumer);

      if (scripts['verify:prefixed']) {
        expect(
          sequentialCommands(scripts['verify:prefixed']),
          owner.manifest.name
        ).toContain(`${buildConsumer} build:prefixed prefixed-variant`);
      }
    }
  });

  it('verification claims exclude mutating cleanup', () => {
    const forbidden = [
      /(^|[\s:#])clean(?=[:\s&]|$)/,
      /(^|[\s:#])hygiene(?=[:\s&]|$)/,
      /check:fix/,
      /--fix(?:\s|$)/,
    ];

    for (const owner of discoverOwners()) {
      const scripts = owner.manifest.scripts ?? {};
      const chain = [
        scripts.verify,
        scripts['verify:build'],
        scripts['verify:assert'],
        scripts['verify:dry-run'],
        scripts.build,
        scripts['cf:dry-run'],
      ]
        .filter((command): command is string => command !== undefined)
        .join('\n');

      for (const pattern of forbidden) {
        expect(chain, `${owner.manifest.name}: ${pattern}`).not.toMatch(
          pattern
        );
      }
      expect(chain).not.toContain('verify:workers:contracts');
    }
  });

  it('assertion preflight names the package build without creating output', () => {
    const output = 'e2e/vite-app/.owner-graph-absent-output';
    const outputPath = join(ROOT, output);
    expect(existsSync(outputPath)).toBe(false);

    const result = spawnSync(
      'bash',
      [
        '../../scripts/verify/assert-consumer.sh',
        output,
        'e2e/vite-app/scripts/assert-build.ts',
      ],
      {
        cwd: join(ROOT, 'e2e/vite-app'),
        encoding: 'utf8',
      }
    );

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(
      `ERROR: ${output} missing. Run: vp run @animus-ui/vite-app#verify:build`
    );
    expect(existsSync(outputPath)).toBe(false);
  });
});
