import { describe, expect, it } from 'vitest';

import { builtInExtensionPolicy } from '../pipeline/host-extensions';
import { probeEnginePrerequisites } from './engine-prerequisites';

const prerequisites = probeEnginePrerequisites();
const suite = prerequisites.ok ? describe : describe.skip;

suite('the built-in extension policy', () => {
  it('is the system loader’s order', () => {
    const native = require('../extractor.js');
    expect(JSON.parse(native.builtInExtensionPolicy())).toEqual({
      ...builtInExtensionPolicy(),
      resolverVersion: undefined,
    });
    expect(builtInExtensionPolicy()).toEqual({
      appended: ['.ts', '.tsx', '.js', '.jsx', '.mjs'],
      nodeNext: [
        ['.js', ['.ts', '.tsx', '.jsx']],
        ['.jsx', ['.tsx']],
        ['.mjs', ['.mts']],
        ['.cjs', ['.cts']],
      ],
      alias: [],
      resolverVersion: 'built-in',
    });
  });
});
