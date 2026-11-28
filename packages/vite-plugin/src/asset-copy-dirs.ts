import { isLockHolderAlive } from '@animus-ui/extract/session';
import { execFileSync } from 'child_process';
import { readdirSync, rmSync, statSync } from 'fs';
import { join } from 'path';

const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;
const START_TIME_TOLERANCE_MS = 2000;

const processStartMs = Math.round(Date.now() - process.uptime() * 1000);

export function processCopyDir(): string {
  return `${process.pid}-${processStartMs}`;
}

function startTimeOf(pid: number): number | null | 'unavailable' {
  if (process.platform === 'win32') return 'unavailable';
  try {
    const started = Date.parse(
      execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    );
    return Number.isNaN(started) ? null : started;
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return 'unavailable';
    }
    return null;
  }
}

function ownerLive(copyRoot: string, entry: string): boolean {
  const match = /^(\d+)-(\d+)$/.exec(entry);
  if (match === null) return false;
  const pid = Number(match[1]);
  const startMs = Number(match[2]);
  if (!isLockHolderAlive(pid)) return false;
  let ageMs: number;
  try {
    ageMs = Date.now() - statSync(join(copyRoot, entry)).mtimeMs;
  } catch {
    return false;
  }
  if (ageMs < ABANDONED_AFTER_MS) return true;
  const started = startTimeOf(pid);
  if (started === 'unavailable') return true;
  return (
    started !== null && Math.abs(started - startMs) <= START_TIME_TOLERANCE_MS
  );
}

const sweptCopyRoots = new Set<string>();

export function sweepAbandonedCopyDirs(copyRoot: string): void {
  if (sweptCopyRoots.has(copyRoot)) return;
  sweptCopyRoots.add(copyRoot);
  let entries: string[];
  try {
    entries = readdirSync(copyRoot);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry === processCopyDir() || ownerLive(copyRoot, entry)) continue;
    rmSync(join(copyRoot, entry), { recursive: true, force: true });
  }
}
