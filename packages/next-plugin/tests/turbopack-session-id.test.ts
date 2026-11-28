import { mkdirSync, symlinkSync } from 'fs';
import { join } from 'path';
import { afterEach, expect, test } from 'vitest';

import {
  disposeTempRoots,
  makeTempRoot,
} from '../../extract/tests/session/session-fixtures';
import { turbopackSessionId } from '../src/turbopack-config';

afterEach(() => {
  disposeTempRoots();
});

test('the session id is the same for the same root, distDir, phase and engine build, and differs when any of them differs', () => {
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
    engineBuild: 'engine-a',
  };
  const id = turbopackSessionId(base);

  expect(turbopackSessionId({ ...base })).toBe(id);
  expect(turbopackSessionId({ ...base, rootDir: linkedRoot })).toBe(id);
  expect(turbopackSessionId({ ...base, distDir: './.next/' })).toBe(id);
  for (const changed of [
    { rootDir: otherRoot },
    { distDir: 'build' },
    { phase: 'phase-development-server' },
    { engineBuild: 'engine-b' },
  ]) {
    expect(turbopackSessionId({ ...base, ...changed })).not.toBe(id);
  }
});
