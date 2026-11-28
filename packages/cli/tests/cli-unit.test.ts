import {
  CLI_LOCK_HEARTBEAT_INTERVAL_MS,
  collectSessionAssets,
  verifyCommitRecord,
} from '@animus-ui/extract/session';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';

import { runBuild } from '../src/build';
import { resolveCliConfig } from '../src/config';
import {
  EXIT_SIGINT,
  EXIT_SIGTERM,
  installShutdownSignals,
} from '../src/signals';
import { formatCyclePublishFailure } from '../src/watch';
import {
  acquireLock,
  publishArtifacts,
  PublishSwapIncompleteError,
} from '../src/writer';

import type { CliLockRecord } from '@animus-ui/extract/session';

const makeRoot = (): string => mkdtempSync(join(tmpdir(), 'animus-cli-'));

const lockRecord = ({
  pid = process.pid,
  ageMs = 0,
}: { pid?: number; ageMs?: number } = {}): CliLockRecord => {
  const at = new Date(Date.now() - ageMs).toISOString();
  return { pid, startedAt: at, heartbeatAt: at };
};

describe('artifact writer', () => {
  const payloads = {
    stylesCss: ':root{--a:1}\n@layer anm-base{.x{}}',
    systemPropsJs: 'export const p = {};',
    manifestJson: '{"components":{"X":{}}}',
  };

  test('publishes payloads then a commit record that verifies', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    expect(verifyCommitRecord(outDir)).toEqual([]);
    const record = JSON.parse(
      readFileSync(join(outDir, 'commit.json'), 'utf-8')
    );
    expect(record.schema).toBe(1);
    expect(Object.keys(record.payloads).sort()).toEqual([
      'manifest.json',
      'styles.css',
      'system-props.js',
    ]);
  });

  test('double publication is byte-identical (no identity in bytes)', () => {
    const dirA = join(makeRoot(), '.animus');
    const dirB = join(makeRoot(), '.animus');
    publishArtifacts(dirA, payloads);
    publishArtifacts(dirB, payloads);
    for (const name of [
      'styles.css',
      'system-props.js',
      'manifest.json',
      'commit.json',
    ]) {
      expect(readFileSync(join(dirA, name), 'utf-8')).toBe(
        readFileSync(join(dirB, name), 'utf-8')
      );
    }
  });

  test('a tampered payload fails the consistency check naming the file', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    writeFileSync(join(outDir, 'styles.css'), '/* tampered */');
    expect(verifyCommitRecord(outDir).join('\n')).toContain('styles.css');
  });

  test('a record whose payloads is an ARRAY is not a schema-1 record', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    writeFileSync(
      join(outDir, 'commit.json'),
      JSON.stringify({ schema: 1, payloads: [] })
    );
    expect(verifyCommitRecord(outDir).length).toBeGreaterThan(0);
  });

  test('a record whose entry hash is not a string is not a schema-1 record', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    writeFileSync(
      join(outDir, 'commit.json'),
      JSON.stringify({ schema: 1, payloads: { 'styles.css': { hash: 7 } } })
    );
    expect(verifyCommitRecord(outDir).length).toBeGreaterThan(0);
  });

  test('a record of bare `null` fails the check instead of throwing', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    writeFileSync(join(outDir, 'commit.json'), 'null');
    expect(verifyCommitRecord(outDir).length).toBeGreaterThan(0);
  });

  test('a font-preloads payload is recorded, and pruned once it drops out', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, {
      ...payloads,
      fontPreloadsJson: '[{"href":"./assets/f.woff2"}]',
    });
    expect(existsSync(join(outDir, 'font-preloads.json'))).toBe(true);
    expect(verifyCommitRecord(outDir)).toEqual([]);

    publishArtifacts(outDir, payloads);
    expect(existsSync(join(outDir, 'font-preloads.json'))).toBe(false);
    expect(verifyCommitRecord(outDir)).toEqual([]);
  });

  test('session assets are published beside styles.css, recorded, and verified', () => {
    const root = makeRoot();
    const sessionDir = join(root, 'session');
    mkdirSync(join(sessionDir, 'assets'), { recursive: true });
    const fontBytes = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0xff, 0xfe]);
    writeFileSync(join(sessionDir, 'assets', 'font.abc123.woff2'), fontBytes);
    const outDir = join(root, '.animus');
    publishArtifacts(outDir, {
      ...payloads,
      assets: collectSessionAssets(sessionDir),
    });

    expect(
      readFileSync(join(outDir, 'assets', 'font.abc123.woff2')).equals(
        fontBytes
      )
    ).toBe(true);
    const record = JSON.parse(
      readFileSync(join(outDir, 'commit.json'), 'utf-8')
    );
    expect(record.payloads['assets/font.abc123.woff2']?.hash).toBeTruthy();
    expect(verifyCommitRecord(outDir)).toEqual([]);
    expect(
      readdirSync(outDir).filter((name) => name.startsWith('.staging'))
    ).toEqual([]);
  });

  test('a republication prunes published assets the new generation no longer records', () => {
    const root = makeRoot();
    const sessionDir = join(root, 'session');
    const sessionAssets = join(sessionDir, 'assets');
    mkdirSync(sessionAssets, { recursive: true });
    writeFileSync(join(sessionAssets, 'font.old00000.woff2'), 'old');
    const outDir = join(root, '.animus');
    publishArtifacts(outDir, {
      ...payloads,
      assets: collectSessionAssets(sessionDir),
    });

    rmSync(join(sessionAssets, 'font.old00000.woff2'));
    writeFileSync(join(sessionAssets, 'font.new11111.woff2'), 'new');
    publishArtifacts(outDir, {
      ...payloads,
      assets: collectSessionAssets(sessionDir),
    });

    expect(existsSync(join(outDir, 'assets', 'font.new11111.woff2'))).toBe(
      true
    );
    expect(existsSync(join(outDir, 'assets', 'font.old00000.woff2'))).toBe(
      false
    );
    expect(verifyCommitRecord(outDir)).toEqual([]);
  });

  test('publication never deletes assets it did not publish — outDir is not animus-exclusive', () => {
    const root = makeRoot();
    const outDir = join(root, 'public');
    mkdirSync(join(outDir, 'assets'), { recursive: true });
    writeFileSync(join(outDir, 'assets', 'logo.svg'), '<svg/>');
    publishArtifacts(outDir, payloads);
    expect(existsSync(join(outDir, 'assets', 'logo.svg'))).toBe(true);

    const sessionDir = join(root, 'session');
    mkdirSync(join(sessionDir, 'assets'), { recursive: true });
    writeFileSync(join(sessionDir, 'assets', 'font.aaa11111.woff2'), 'a');
    publishArtifacts(outDir, {
      ...payloads,
      assets: collectSessionAssets(sessionDir),
    });
    rmSync(join(sessionDir, 'assets', 'font.aaa11111.woff2'));
    publishArtifacts(outDir, {
      ...payloads,
      assets: collectSessionAssets(sessionDir),
    });
    expect(existsSync(join(outDir, 'assets', 'font.aaa11111.woff2'))).toBe(
      false
    );
    expect(existsSync(join(outDir, 'assets', 'logo.svg'))).toBe(true);
    expect(verifyCommitRecord(outDir)).toEqual([]);
  });

  test('a live lock holder fails loud; a stale lock is stolen', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'lock.json'), JSON.stringify(lockRecord()));
    expect(() => acquireLock(outDir)).toThrow(/owns .*--out-dir/s);
    writeFileSync(
      join(outDir, 'lock.json'),
      JSON.stringify(lockRecord({ pid: 2 ** 30 }))
    );
    const release = acquireLock(outDir);
    release();
    expect(verifyCommitRecord(outDir).length).toBeGreaterThan(0);
  });

  test('a lock that exists but does not decode is never stolen', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'lock.json'), '{"pid":');
    expect(() => acquireLock(outDir)).toThrow(/lock\.json/);
    expect(existsSync(join(outDir, 'lock.json'))).toBe(true);
  });

  test('a holder this process may not signal is live, not stale', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, 'lock.json'),
      JSON.stringify(lockRecord({ pid: 1 }))
    );
    expect(() => acquireLock(outDir)).toThrow(/owns .*--out-dir/s);
  });
});

describe('lock liveness', () => {
  const TWO_DAYS_MS = 48 * 60 * 60 * 1000;
  const ancient = (): string =>
    new Date(Date.now() - TWO_DAYS_MS).toISOString();

  test('a live pid whose heartbeat stopped long ago no longer owns the tree', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    const stopped = lockRecord({ ageMs: TWO_DAYS_MS });
    writeFileSync(join(outDir, 'lock.json'), JSON.stringify(stopped));

    const release = acquireLock(outDir);
    const held = JSON.parse(readFileSync(join(outDir, 'lock.json'), 'utf-8'));
    expect(held.startedAt).not.toBe(stopped.startedAt);
    expect(held.heartbeatAt).not.toBe(stopped.heartbeatAt);
    release();
  });

  test('a live pid with a fresh heartbeat still owns the tree', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, 'lock.json'),
      JSON.stringify({
        pid: process.pid,
        startedAt: ancient(),
        heartbeatAt: new Date().toISOString(),
      })
    );
    expect(() => acquireLock(outDir)).toThrow(/owns .*--out-dir/s);
  });

  test('the holder refreshes its heartbeat, and release stops it', () => {
    const outDir = join(makeRoot(), '.animus');
    const readLock = (): { pid: number; heartbeatAt?: string } =>
      JSON.parse(readFileSync(join(outDir, 'lock.json'), 'utf-8'));
    vi.useFakeTimers();
    try {
      const release = acquireLock(outDir);
      const first = readLock();
      expect(first.pid).toBe(process.pid);
      expect(first.heartbeatAt).toBeTruthy();

      vi.advanceTimersByTime(CLI_LOCK_HEARTBEAT_INTERVAL_MS + 1);
      const refreshed = readLock();
      expect(refreshed.pid).toBe(process.pid);
      expect(refreshed.heartbeatAt! > first.heartbeatAt!).toBe(true);
      expect(
        readdirSync(outDir).filter((name) => name.startsWith('.lock-heartbeat'))
      ).toEqual([]);

      release();
      expect(existsSync(join(outDir, 'lock.json'))).toBe(false);
      vi.advanceTimersByTime(CLI_LOCK_HEARTBEAT_INTERVAL_MS * 3);
      expect(existsSync(join(outDir, 'lock.json'))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  test('a lock record carrying no heartbeat is judged by its pid alone', () => {
    const outDir = join(makeRoot(), '.animus');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, 'lock.json'),
      JSON.stringify({ pid: process.pid, startedAt: ancient() })
    );
    expect(() => acquireLock(outDir)).toThrow(/owns .*--out-dir/s);
  });
});

async function withCapturedStderr(
  fn: () => void | Promise<void>
): Promise<string[]> {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await fn();
    return spy.mock.calls.map((parts) => parts.map(String).join(' '));
  } finally {
    spy.mockRestore();
  }
}

async function projectConfig(root: string) {
  writeFileSync(join(root, 'ds.ts'), 'export const notASystem = 1;\n');
  writeFileSync(
    join(root, 'animus.config.json'),
    JSON.stringify({ system: './ds.ts' })
  );
  return resolveCliConfig({ root }, root);
}

describe('interrupted-writer debris', () => {
  test('acquireLock reaps staging trees left by dead writers, keeping live ones', () => {
    const outDir = join(makeRoot(), '.animus');
    const deadStaging = join(outDir, `.staging-${2 ** 30}`);
    mkdirSync(deadStaging, { recursive: true });
    writeFileSync(join(deadStaging, 'styles.css'), 'abandoned');
    const liveStaging = join(outDir, `.staging-${process.pid}`);
    mkdirSync(liveStaging, { recursive: true });
    writeFileSync(join(outDir, 'styles.css'), 'published');

    const release = acquireLock(outDir);
    try {
      expect(existsSync(deadStaging)).toBe(false);
      expect(existsSync(liveStaging)).toBe(true);
      expect(existsSync(join(outDir, 'styles.css'))).toBe(true);
    } finally {
      release();
    }
  });

  test('a build holds signal handlers while it owns the lock and drops them after', async () => {
    const baseSigint = process.listenerCount('SIGINT');
    const baseSigterm = process.listenerCount('SIGTERM');
    let heldSigint = -1;
    let heldSigterm = -1;
    const config = await projectConfig(makeRoot());
    Object.defineProperty(config.options, 'staticCss', {
      enumerable: true,
      get(): undefined {
        heldSigint = process.listenerCount('SIGINT');
        heldSigterm = process.listenerCount('SIGTERM');
        throw new Error('session construction failed');
      },
    });

    await expect(runBuild(config)).rejects.toThrow(
      'session construction failed'
    );

    expect(heldSigint).toBe(baseSigint + 1);
    expect(heldSigterm).toBe(baseSigterm + 1);
    expect(process.listenerCount('SIGINT')).toBe(baseSigint);
    expect(process.listenerCount('SIGTERM')).toBe(baseSigterm);
  });
});

describe('interrupted publication swap', () => {
  const payloads = {
    stylesCss: ':root{--a:1}\n@layer anm-base{.x{}}',
    systemPropsJs: 'export const p = {};',
    manifestJson: '{"components":{"X":{}}}',
  };

  function tearPublication(
    outDir: string
  ): PublishSwapIncompleteError<unknown> {
    publishArtifacts(outDir, payloads);
    rmSync(join(outDir, 'system-props.js'));
    mkdirSync(join(outDir, 'system-props.js'), { recursive: true });
    writeFileSync(join(outDir, 'system-props.js', 'blocker'), 'x');
    try {
      publishArtifacts(outDir, {
        ...payloads,
        stylesCss: ':root{--a:2}\n@layer anm-base{.x{}}',
      });
    } catch (error) {
      if (error instanceof PublishSwapIncompleteError) return error;
      throw error;
    }
    throw new Error('the publication was expected to fail mid-swap');
  }

  test('a swap that stops after a payload lands says so, naming what landed', () => {
    const outDir = join(makeRoot(), '.animus');
    const error = tearPublication(outDir);
    expect(String(error)).toContain('styles.css');
    expect(String(error)).toMatch(/mix|torn|did not (finish|complete)/i);
    expect(verifyCommitRecord(outDir).length).toBeGreaterThan(0);
  });

  test('a swap that fails before anything lands keeps the previous generation', () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    const before = readFileSync(join(outDir, 'styles.css'), 'utf-8');
    rmSync(join(outDir, 'styles.css'));
    mkdirSync(join(outDir, 'styles.css'), { recursive: true });
    writeFileSync(join(outDir, 'styles.css', 'blocker'), 'x');
    expect(() =>
      publishArtifacts(outDir, {
        ...payloads,
        systemPropsJs: 'export const q=1;',
      })
    ).toThrow();
    expect(readFileSync(join(outDir, 'system-props.js'), 'utf-8')).toBe(
      payloads.systemPropsJs
    );
    expect(before).toBeTruthy();
  });

  test('the next lock acquisition reports the inconsistent set instead of adopting it', async () => {
    const outDir = join(makeRoot(), '.animus');
    tearPublication(outDir);
    const lines = await withCapturedStderr(() => {
      acquireLock(outDir)();
    });
    const said = lines.join('\n');
    expect(said).toContain(outDir);
    expect(said).toMatch(/did not finish|inconsistent/i);
    expect(said).toContain('system-props.js');
  });

  test('a consistent published set is acquired without a word about tearing', async () => {
    const outDir = join(makeRoot(), '.animus');
    publishArtifacts(outDir, payloads);
    const said = await withCapturedStderr(() => {
      acquireLock(outDir)();
    });
    expect(said).toEqual([]);
  });

  test('the watch report drops the last-good claim once the swap has landed bytes', () => {
    const outDir = join(makeRoot(), '.animus');
    const torn = tearPublication(outDir);
    const tornLine = formatCyclePublishFailure(outDir, torn);
    expect(tornLine).not.toContain('last-good artifacts');
    expect(tornLine).toContain(outDir);
    expect(tornLine).toContain('styles.css');

    const rejected = formatCyclePublishFailure(
      outDir,
      new Error('Structural self-check failed')
    );
    expect(rejected).toContain('keeping last-good artifacts');
    expect(rejected).toContain('Structural self-check failed');
  });
});

describe('shutdown signals', () => {
  type Released = [number, string, boolean];

  test('both signals reach the release once, with their exit codes', () => {
    const seen: Released[] = [];
    const remove = installShutdownSignals({
      release: ({ exitCode, signal, abandoned }) =>
        seen.push([exitCode, signal, abandoned]),
    });
    try {
      process.emit('SIGINT');
      process.emit('SIGTERM');
      expect(seen).toEqual([[EXIT_SIGINT, 'SIGINT', false]]);
    } finally {
      remove();
    }
  });

  test('SIGTERM carries its own exit code', () => {
    const seen: Released[] = [];
    const remove = installShutdownSignals({
      release: ({ exitCode, signal, abandoned }) =>
        seen.push([exitCode, signal, abandoned]),
    });
    try {
      process.emit('SIGTERM');
      expect(seen).toEqual([[EXIT_SIGTERM, 'SIGTERM', false]]);
    } finally {
      remove();
    }
  });

  test('removal unregisters both listeners', () => {
    const baseSigint = process.listenerCount('SIGINT');
    const baseSigterm = process.listenerCount('SIGTERM');
    let fired = 0;
    const remove = installShutdownSignals({
      release: () => {
        fired += 1;
      },
    });
    expect(process.listenerCount('SIGINT')).toBe(baseSigint + 1);
    expect(process.listenerCount('SIGTERM')).toBe(baseSigterm + 1);
    remove();
    expect(process.listenerCount('SIGINT')).toBe(baseSigint);
    expect(process.listenerCount('SIGTERM')).toBe(baseSigterm);
    process.emit('SIGINT');
    expect(fired).toBe(0);
  });

  test('a drain that finishes releases once, unabandoned', async () => {
    const seen: Released[] = [];
    const drains: string[] = [];
    const remove = installShutdownSignals({
      drain: async (_exitCode, signal) => {
        drains.push(signal);
      },
      release: ({ exitCode, signal, abandoned }) =>
        seen.push([exitCode, signal, abandoned]),
    });
    try {
      process.emit('SIGINT');
      await vi.waitFor(() => expect(seen).toHaveLength(1));
      expect(drains).toEqual(['SIGINT']);
      expect(seen).toEqual([[EXIT_SIGINT, 'SIGINT', false]]);
    } finally {
      remove();
    }
  });

  test('a signal arriving during the drain abandons it, releases, and exits', async () => {
    const seen: Released[] = [];
    const exits: Array<number | string | null | undefined> = [];
    const exit = vi.spyOn(process, 'exit').mockImplementation(((
      code?: number
    ) => {
      exits.push(code);
      return undefined;
    }) as typeof process.exit);
    let finishDrain = (): void => {};
    const draining = new Promise<void>((resolve) => {
      finishDrain = resolve;
    });
    const remove = installShutdownSignals({
      drain: () => draining,
      release: ({ exitCode, signal, abandoned }) =>
        seen.push([exitCode, signal, abandoned]),
    });
    try {
      process.emit('SIGINT');
      process.emit('SIGTERM');
      expect(seen).toEqual([[EXIT_SIGTERM, 'SIGTERM', true]]);
      expect(exits).toEqual([EXIT_SIGTERM]);
      process.emit('SIGINT');
      expect(seen).toHaveLength(1);
      finishDrain();
      await draining;
      await Promise.resolve();
      expect(seen).toHaveLength(1);
    } finally {
      remove();
      exit.mockRestore();
    }
  });

  test('without a drain, repeat signals stay inert', () => {
    const seen: Released[] = [];
    const remove = installShutdownSignals({
      release: ({ exitCode, signal, abandoned }) =>
        seen.push([exitCode, signal, abandoned]),
    });
    try {
      process.emit('SIGINT');
      process.emit('SIGTERM');
      expect(seen).toEqual([[EXIT_SIGINT, 'SIGINT', false]]);
    } finally {
      remove();
    }
  });
});

describe('config file', () => {
  test.each([
    [
      { outdir: 'custom' },
      'Unknown option "cli.outdir". Did you mean "cli.outDir"?',
    ],
    ['oops', 'Invalid value for "cli"'],
    [['a'], 'Invalid value for "cli"'],
  ])(
    'an unknown key in the cli namespace is an error: %j',
    async (cli, message) => {
      const root = makeRoot();
      writeFileSync(
        join(root, 'animus.config.json'),
        JSON.stringify({ system: './ds.ts', cli })
      );
      await expect(resolveCliConfig({ root }, root)).rejects.toThrow(message);
    }
  );
});
