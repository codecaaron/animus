import { BUILT_IN_CONDITIONS, BUILT_IN_SELECTORS } from '@animus-ui/react';
import { describe, expect, it } from 'vitest';

import { probeEnginePrerequisites } from './engine-prerequisites';

const prerequisites = probeEnginePrerequisites();
const suite = prerequisites.ok ? describe : describe.skip;

suite('the built-in aliases', () => {
  it('are the system package’s, entry for entry', () => {
    const native = require('../extractor.js');
    const table = JSON.parse(native.builtInAliases());
    expect(table.selectors).toEqual(
      Object.fromEntries(
        Object.entries(BUILT_IN_SELECTORS).map(([name, { selector }]) => [
          name,
          selector,
        ])
      )
    );
    expect(table.conditions).toEqual(BUILT_IN_CONDITIONS);
  });
});
