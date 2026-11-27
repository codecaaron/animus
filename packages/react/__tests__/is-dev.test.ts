import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const sourceRoot = resolve(import.meta.dirname, '../src');

// Contract: the React runtime's dev flag is core's, defined in React's own
// runtime chunk. A gate reading a flag imported from another package cannot
// fold in a consumer's production bundle, so this package carries its own
// copy of core's module; core's tests pin what the module computes, and this
// one pins that the copy has not drifted and that only the runtime chunk's
// modules, under src/runtime, import it.
describe("the React runtime's dev flag", () => {
  test("is core's module, byte for byte", () => {
    expect(readFileSync(resolve(sourceRoot, 'runtime/is-dev.ts'), 'utf8')).toBe(
      readFileSync(
        resolve(sourceRoot, '../../core/src/runtime/is-dev.ts'),
        'utf8'
      )
    );
  });

  test('only src/runtime modules import is-dev', () => {
    const importers = readdirSync(sourceRoot, { recursive: true })
      .map(String)
      .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'))
      .filter((file) =>
        /from\s+['"][./]+(?:runtime\/)?is-dev(?:\.js)?['"]/.test(
          readFileSync(resolve(sourceRoot, file), 'utf8')
        )
      )
      .map((file) => relative(sourceRoot, resolve(sourceRoot, file)));
    expect(importers.length).toBeGreaterThan(0);
    expect(importers.filter((file) => !file.startsWith('runtime/'))).toEqual(
      []
    );
  });
});
