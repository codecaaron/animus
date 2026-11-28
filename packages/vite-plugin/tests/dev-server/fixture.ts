import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';

import { REPO_ROOT } from '../../../extract/tests/engine-prerequisites';

export function themeSource(brandHex: string): string {
  return `import { createTheme } from '@animus-ui/react';

export const tokens = createTheme()
  .addColors({ brand: { 500: '${brandHex}' } })
  .addColorModes('light', {
    light: { primary: 'brand.500' },
    dark: { primary: 'brand.500' },
  })
  .addScale({
    name: 'space',
    values: { 0: '0', 4: '0.25rem', 8: '0.5rem', 16: '1rem' },
  })
  .build();
`;
}

export function paletteSource(brandHex: string): string {
  return `export const BRAND_500 = '${brandHex}';\n`;
}

export function themeViaPaletteSource(): string {
  return `import { createTheme } from '@animus-ui/react';
import { BRAND_500 } from './palette';

export const tokens = createTheme()
  .addColors({ brand: { 500: BRAND_500 } })
  .addColorModes('light', {
    light: { primary: 'brand.500' },
    dark: { primary: 'brand.500' },
  })
  .addScale({
    name: 'space',
    values: { 0: '0', 4: '0.25rem', 8: '0.5rem', 16: '1rem' },
  })
  .build();
`;
}

export function brokenThemeSource(): string {
  return `import { createTheme } from '@animus-ui/react';

export const tokens = createTheme(
`;
}

export function systemSource(
  marker: string,
  extraGroups: string[] = []
): string {
  const groups = ['color', ...extraGroups, 'space'].sort().join(', ');
  const added = extraGroups
    .map((group) => `\n  .addGroup('${group}', ${group})`)
    .join('');
  return `import { createSystem } from '@animus-ui/react';
import { ${groups} } from '@animus-ui/core/groups';

export { tokens } from './theme';

// ${marker}
export const ds = createSystem()
  .addGroup('space', space)
  .addGroup('surface', color)${added}
  .build()
  .seal();
`;
}

export function componentSource(
  name: string,
  tag: string,
  padding: string
): string {
  return `import { ds } from './ds';

export const ${name} = ds
  .styles({ padding: '${padding}', bg: 'primary' })
  .asElement('${tag}');
`;
}

export function variantComponentSource(
  paddings: Record<string, string>
): string {
  const options = Object.entries(paddings)
    .map(([option, padding]) => `${option}: { padding: '${padding}' }`)
    .join(', ');
  return `import { ds } from './ds';

export const Button = ds
  .styles({ bg: 'primary' })
  .variant({ prop: 'size', variants: { ${options} } })
  .asElement('button');
`;
}

export function systemComponentSource(groups: string[] = ['space']): string {
  const optIn = groups.map((group) => `${group}: true`).join(', ');
  return `import { ds } from './ds';

export const Box = ds
  .styles({ bg: 'primary' })
  .system({ ${optIn} })
  .asElement('div');
`;
}

export function usageSource(paddingStep: number): string {
  return `import { Box } from './Box';

export const App = () => <Box p={${paddingStep}} />;
`;
}

const INDEX_HTML = `<!doctype html>
<html>
  <head>
    <title>animus dev-server fixture</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`;

const MAIN_SOURCE = `import { Button } from './Button';
import { Sentinel } from './Sentinel';

export const roots = [Button, Sentinel];
`;

export interface DevFixture {
  readonly root: string;
  write(relativePath: string, source: string | Buffer): void;
  remove(relativePath: string): void;
  writeSentinel(padding: string): void;
  dispose(): void;
}

export const INITIAL_BRAND_HEX = '#3b82f6';
export const INITIAL_BUTTON_PADDING = '8px';
export const INITIAL_USAGE_STEP = 4;

export function createDevFixture(): DevFixture {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'animus-dev-server-')));

  const write = (relativePath: string, source: string | Buffer): void => {
    const absolute = join(root, relativePath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, source);
  };

  mkdirSync(join(root, 'node_modules/@animus-ui'), { recursive: true });
  for (const name of ['core', 'react']) {
    symlinkSync(
      join(REPO_ROOT, 'packages', name),
      join(root, 'node_modules/@animus-ui', name),
      'dir'
    );
  }

  write(
    'package.json',
    `${JSON.stringify(
      {
        name: 'animus-dev-server-fixture',
        private: true,
        version: '0.0.0',
        type: 'module',
      },
      null,
      2
    )}\n`
  );
  write('index.html', INDEX_HTML);
  write('src/theme.ts', themeSource(INITIAL_BRAND_HEX));
  write('src/ds.ts', systemSource('initial'));
  write('src/Button.ts', componentSource('Button', 'button', '8px'));
  write('src/Sentinel.ts', componentSource('Sentinel', 'aside', '1px'));
  write('src/Box.ts', systemComponentSource());
  write('src/Usage.tsx', usageSource(INITIAL_USAGE_STEP));
  write('src/main.ts', MAIN_SOURCE);

  return {
    root,
    write,
    remove: (relativePath: string) => rmSync(join(root, relativePath)),
    writeSentinel: (padding: string) =>
      write('src/Sentinel.ts', componentSource('Sentinel', 'aside', padding)),
    dispose: () => rmSync(root, { recursive: true, force: true }),
  };
}
