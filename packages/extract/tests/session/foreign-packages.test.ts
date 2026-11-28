import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { getSharedCss } from '../../session/singleton';
import {
  createAliasedKitApp,
  disposeTempRoots,
  makeSession,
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

test("a package a kit's sources import is judged foreign", async () => {
  const root = createAliasedKitApp('animus-foreign-packages-');
  const write = (path: string, contents: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  write('node_modules/icons/package.json', '{"name":"icons"}');
  write(
    'node_modules/kit/node_modules/bridge/package.json',
    '{"name":"bridge"}'
  );
  write(
    'node_modules/kit/src/Panel.tsx',
    "import { Icon } from 'icons';\nimport { Icon as Mark } from 'bridge';\nexport const Panel = () => <><Icon /><Mark /></>;\n"
  );
  write(
    'node_modules/bridge/package.json',
    '{"name":"bridge","type":"module","exports":"./index.js","dependencies":{"@animus-ui/react":"*"}}'
  );
  write(
    'node_modules/bridge/index.js',
    "export { R } from '../../src/r.js';\n"
  );
  write(
    'src/r.tsx',
    "import { ds } from './system';\nexport const R = ds.styles({ display: 'flex' }).asElement('div');\n"
  );
  write(
    'src/App.tsx',
    "import * as UI from 'bridge';\nexport const App = () => <UI.R />;\n"
  );
  const session = makeSession(root, { strict: true }, { build: 'b' });
  await session.runFullPipeline();
  expect(session.foreignPackages).toEqual(['icons']);
  expect(getSharedCss(session.key)).toMatch(/display: ?flex/);
}, 60000);
