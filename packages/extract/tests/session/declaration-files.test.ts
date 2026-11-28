import { execFileSync } from 'child_process';
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { getSharedCss } from '../../session/singleton';
import {
  disposeTempRoots,
  makeSession,
  makeTempRoot,
  resetAnimusGlobals,
} from './session-fixtures';

let restoreGlobals: () => void;

beforeEach(() => {
  restoreGlobals = resetAnimusGlobals();
});

afterEach(() => {
  restoreGlobals();
  disposeTempRoots();
});

test.each(['no git', 'git tracking gen/', 'git ignoring gen/'])(
  'a declaration file never turns usage proof off (%s)',
  async (repository) => {
    const root = realpathSync(makeTempRoot('animus-declaration-files-'));
    const write = (path: string, contents: string): void => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), contents);
    };
    mkdirSync(join(root, 'node_modules', '@animus-ui'), { recursive: true });
    for (const name of ['core', 'react', 'properties']) {
      symlinkSync(
        resolve(__dirname, '../../../..', 'packages', name),
        join(root, 'node_modules', '@animus-ui', name)
      );
    }
    write('package.json', '{"name":"app"}');
    write(
      'src/system.ts',
      "import { createSystem, createTheme } from '@animus-ui/react';\nexport const theme = createTheme().build();\nexport const ds = createSystem().build().seal();\n"
    );
    write(
      'src/R.tsx',
      "import { ds } from './system';\nexport const R = ds.styles({}).variant({ prop: 'size', variants: { sm: { padding: '1px' }, lg: { padding: '99px' } } }).asElement('div');\n"
    );
    write(
      'src/App.tsx',
      "import { R } from './R';\nimport './global';\nexport const App = () => <R size=\"sm\" />;\n"
    );
    write(
      'src/global.ts',
      "import '../gen/routes.d.ts';\nimport '../gen/styles.d.css.ts';\nexport {};\n"
    );
    write('gen/routes.d.ts', "export type Size = 'sm' | 'lg';\n");
    write(
      'gen/styles.d.css.ts',
      "declare const sheet: 'lg';\nexport default sheet;\n"
    );
    write('generated/routes.d.ts', 'export {};\n');
    write('env.d.ts', "import './generated/routes.d.ts';\n");
    write(
      'src/theme.d.ts',
      "import '../generated/routes';\ndeclare module '@animus-ui/react' {\n  interface Theme {\n    brand: string;\n  }\n}\n"
    );
    if (repository !== 'no git') {
      write(
        '.gitignore',
        repository === 'git ignoring gen/'
          ? 'node_modules\n.animus\ngen/\n'
          : 'node_modules\n.animus\n'
      );
      execFileSync('git', ['init', '-q'], { cwd: root });
    }
    const warnings: string[] = [];
    const session = makeSession(
      root,
      { exclude: ['generated'] },
      {
        build: `declaration-${repository}`,
        logger: {
          info: () => {},
          warn: (line) => warnings.push(line),
          error: (line) => warnings.push(line),
        },
      }
    );
    const proof = () => ({
      sm: getSharedCss(session.key).includes('padding: 1px'),
      lg: getSharedCss(session.key).includes('padding: 99px'),
      unanalysed: warnings.filter((line) =>
        line.includes('animus.resolve.unanalysed-import')
      ),
    });
    const proven = { sm: true, lg: false, unanalysed: [] };

    await session.runFullPipeline();
    expect(proof()).toEqual(proven);

    write('src/late.d.ts', "import '../gen/routes';\n");
    write('gen/routes.d.ts', "export type Size = 'lg';\n");
    await session.handleWatchUpdate({
      modifiedFiles: new Set([
        join(root, 'src/late.d.ts'),
        join(root, 'gen/routes.d.ts'),
      ]),
    });
    expect(proof()).toEqual(proven);
  },
  60000
);
