import { chainSourceMap } from '@animus-ui/extract/pipeline';
import { SourceMap } from 'node:module';
import { beforeAll, describe, expect, test } from 'vitest';

import {
  analyzeProject,
  clearAnalysisCache,
  transformFile,
} from './run-pipeline';

const SYSTEM = {
  path: 'fixtures/source-map-system.ts',
  source: `import { createSystem } from '@animus-ui/react';
export const ds = createSystem().build().seal();
`,
};

const FILE = {
  path: 'fixtures/source-map.tsx',
  source: `import { ds } from './source-map-system';

export const Card = ds
  .styles({
    display: 'flex',
    padding: '8px',
  })
  .variant({
    prop: 'tone',
    variants: {
      calm: { color: 'blue' },
      loud: { color: 'red' },
    },
  })
  .asElement('div');

export function describeCard(tone) {
  return \`card:\${tone}\`;
}
`,
};

function position(code: string, needle: string) {
  const offset = code.indexOf(needle);
  const before = code.slice(0, offset).split('\n');
  return { line: before.length - 1, column: before[before.length - 1]!.length };
}

describe('a transformed module source map', () => {
  beforeAll(() => {
    clearAnalysisCache();
    analyzeProject(JSON.stringify([SYSTEM, FILE]));
  });

  test('maps a statement after a rewritten builder chain back to its original line', () => {
    const plain = transformFile(FILE.path, FILE.source);
    const mapped = transformFile(FILE.path, FILE.source, FILE.path);
    expect(mapped.code).toBe(plain.code);
    expect(mapped.code).not.toContain('.variant(');

    const statement = 'return `card:';
    const generated = position(mapped.code, statement);
    const original = position(FILE.source, statement);
    expect(generated.line).toBeLessThan(original.line);

    const entry = new SourceMap(mapped.map!).findEntry(
      generated.line,
      generated.column
    );
    expect(entry).toMatchObject({
      originalSource: FILE.path,
      originalLine: original.line,
      originalColumn: original.column,
    });
  });
});

describe('a map composed with an incoming map', () => {
  const ours = {
    version: 3,
    file: 'a.js',
    sources: ['a.js'],
    names: [],
    mappings: 'AAAA,UACA',
  };

  test('keeps the incoming source root and ignore lists', () => {
    const chained = chainSourceMap(ours, {
      version: 3,
      sourceRoot: '../src/',
      sources: ['a.ts', 'vendor.ts'],
      names: [],
      mappings: 'AAAA;MACA',
      ignoreList: [1],
      x_google_ignoreList: [1],
    });
    expect(chained).toMatchObject({
      sourceRoot: '../src/',
      sources: ['a.ts', 'vendor.ts'],
      ignoreList: [1],
      x_google_ignoreList: [1],
    });
  });

  test('leaves code the incoming map does not cover unmapped', () => {
    const chained = chainSourceMap(ours, {
      version: 3,
      sources: ['a.ts'],
      names: [],
      mappings: 'AAAA;MACA',
    });
    expect(chained.mappings).toBe('AAAA,U');
  });
});
