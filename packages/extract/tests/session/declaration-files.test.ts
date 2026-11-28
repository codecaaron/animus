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

test.each(['d.ts', 'd.css.ts'])(
  'a declaration file (.%s) never turns usage proof off',
  async (extension) => {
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
      'import { R } from \'./R\';\nexport const App = () => <R size="sm" />;\n'
    );
    write(`generated/routes.${extension}`, 'export {};\n');
    write(`env.${extension}`, `import './generated/routes.${extension}';\n`);
    write(
      `src/theme.${extension}`,
      "import '../generated/routes';\ndeclare module '@animus-ui/react' {\n  interface Theme {\n    brand: string;\n  }\n}\n"
    );
    const warnings: string[] = [];
    const session = makeSession(
      root,
      { exclude: ['generated'] },
      {
        build: `declaration-${extension}`,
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

    write(`src/late.${extension}`, "import '../generated/routes';\n");
    await session.handleWatchUpdate({
      modifiedFiles: new Set([join(root, `src/late.${extension}`)]),
    });
    expect(proof()).toEqual(proven);
  },
  60000
);
