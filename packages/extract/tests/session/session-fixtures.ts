import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { createRequire } from 'module';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';

import { ExtractionSession } from '../../session/extraction-session';
import { SESSION_REGISTRY_KEY } from '../../session/singleton';

import type {
  EngineApi,
  ManifestComponentDescriptor,
  ProjectManifest,
} from '../../pipeline';
import type {
  SessionHost,
  SessionOptions,
} from '../../session/extraction-session';
import type { SessionKey } from '../../session/singleton';

export const requireResolveSpecifier: NonNullable<
  EngineApi['resolveSpecifier']
> = (specifier, fromDir, _conditions, workspaces) => {
  try {
    return {
      path: createRequire(import.meta.url).resolve(specifier, {
        paths: [fromDir],
      }),
    };
  } catch {
    const packageDir = workspaces?.[specifier];
    if (packageDir === undefined) return {};
    try {
      const manifest = JSON.parse(
        readFileSync(join(packageDir, 'package.json'), 'utf-8')
      );
      return {
        path: join(packageDir, manifest.main || manifest.module || 'index.ts'),
      };
    } catch {
      return {};
    }
  }
};

export function latestSessionKey(): SessionKey {
  const holder = globalThis as typeof globalThis & {
    [SESSION_REGISTRY_KEY]?: { sessions: Map<string, { key: SessionKey }> };
  };
  const states = [...(holder[SESSION_REGISTRY_KEY]?.sessions.values() ?? [])];
  const latest = states[states.length - 1];
  if (latest === undefined)
    throw new Error('no participant has joined a build');
  return latest.key;
}

export function resetAnimusGlobals(): () => void {
  const saved = Object.getOwnPropertyDescriptor(
    globalThis,
    SESSION_REGISTRY_KEY
  );
  Reflect.deleteProperty(globalThis, SESSION_REGISTRY_KEY);
  return () => {
    Reflect.deleteProperty(globalThis, SESSION_REGISTRY_KEY);
    if (saved !== undefined)
      Object.defineProperty(globalThis, SESSION_REGISTRY_KEY, saved);
  };
}

export const SYSTEM_CONFIG = {
  propConfig: '{"props":{}}',
  groupRegistry: '{"groups":{}}',
  scalesJson: '{"space":{}}',
  variableMapJson: '{"map":{}}',
  variableCss: ':root{--anm-space-1: 4px}',
  contextualVarsJson: '',
};

const BUTTON_SOURCE =
  "export const Button = animus.styles({ margin: 8 }).asElement('button');\n";

export function makeManifest(
  overrides: Partial<ProjectManifest> = {}
): ProjectManifest {
  return {
    chainBindings: {},
    parseCount: 0,
    css: '',
    sheets: {
      declaration: '',
      global: '',
      base: '',
      variants: '',
      compounds: '',
      states: '',
      system: '',
      custom: '',
    },
    diagnostics: [],
    report: {
      components_total: 0,
      components_extracted: 0,
      components_eliminated: 0,
      variants_total: 0,
      variants_used: 0,
      variants_eliminated: 0,
      states_total: 0,
      states_used: 0,
      states_eliminated: 0,
      components_forced: 0,
      variants_forced: 0,
      states_forced: 0,
      eliminated_details: [],
    },
    system_prop_map: {},
    dynamic_props: {},
    admitted_transforms: {},
    typed_system_props: [],
    system_fingerprint: '',
    reverse_provenance: {},
    components: {},
    files: {},
    timing: { parseCount: 0 },
    ...overrides,
  };
}

export function makeComponent(
  file: string,
  replacement = ''
): ManifestComponentDescriptor {
  return {
    file,
    binding: '',
    class_name: '',
    extends_from: null,
    terminal: 'asElement',
    tag: 'div',
    replacement,
    system_prop_names: [],
    definition_fingerprint: '',
  };
}

export function buildManifest(
  components: Record<string, ManifestComponentDescriptor>,
  css = '.btn{margin:8px;}'
): string {
  return JSON.stringify(makeManifest({ components, css }));
}

const tempRoots: string[] = [];

export function makeTempRoot(prefix: string): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

export function disposeTempRoots(): void {
  for (const root of tempRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
}

const REPO_ROOT = resolve(__dirname, '../../../..');

export function createAliasedKitApp(
  prefix: string,
  options: { esm?: boolean } = {}
): string {
  const root = realpathSync(makeTempRoot(prefix));
  const type = options.esm ? ',"type":"module"' : '';
  const runtime = options.esm ? 'definition.js' : 'definition.mjs';
  const write = (path: string, contents: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  };
  mkdirSync(join(root, 'node_modules', '@animus-ui'), { recursive: true });
  for (const name of ['core', 'react', 'properties']) {
    symlinkSync(
      join(REPO_ROOT, 'packages', name),
      join(root, 'node_modules', '@animus-ui', name)
    );
  }
  write('package.json', `{"name":"app"${type}}`);
  for (const [name, brand] of [
    ['kit', '#111111'],
    ['alt-kit', '#ff6347'],
  ] as const) {
    write(
      `node_modules/${name}/package.json`,
      `{"name":"${name}"${type},"exports":{"./definition":{"animus":"./src/definition.ts","default":"./dist/${runtime}"}}}`
    );
    write(
      `node_modules/${name}/src/definition.ts`,
      `import { createSystem } from '@animus-ui/react';
export const ds = createSystem().build().seal();
export const brand = '${brand}';
`
    );
    write(`node_modules/${name}/dist/${runtime}`, 'export const ds = {};\n');
  }
  write(
    'src/system.ts',
    `import { createSystem, createTheme } from '@animus-ui/react';
import { ds as kit, brand } from 'kit/definition';
export const theme = createTheme().addColors({ brand: { 500: brand } }).build();
export const ds = createSystem().extend(kit).build().seal();
`
  );
  write('src/App.tsx', 'export const App = 1;\n');
  return root;
}

export const KIT_SYSTEM_SOURCE = `import { createSystem } from '@animus-ui/react';
import kit from '../../kits/ui/src/index.ts';
export const system = createSystem({}).extend(kit);
`;

interface KitWorkspace {
  parent: string;
  app: string;
  kit: string;
  kitOld: string;
}

export function createKitWorkspace(
  systemSource: string = KIT_SYSTEM_SOURCE
): KitWorkspace {
  const parent = realpathSync(makeTempRoot('animus-kit-workspace-'));
  const app = join(parent, 'app');
  mkdirSync(join(app, 'src'), { recursive: true });
  writeFileSync(join(app, 'package.json'), '{"name":"app"}');
  writeFileSync(join(app, 'src', 'system.ts'), systemSource);
  writeFileSync(join(app, 'src', 'App.tsx'), 'export const App = 1;\n');
  const kit = join(parent, 'kits', 'ui');
  mkdirSync(join(kit, 'src'), { recursive: true });
  writeFileSync(join(kit, 'package.json'), '{"name":"@kits/ui"}');
  writeFileSync(join(kit, 'src', 'index.ts'), "export * from './Button';\n");
  writeFileSync(join(kit, 'src', 'Button.tsx'), BUTTON_SOURCE);
  const kitOld = join(parent, 'kits', 'ui-old');
  mkdirSync(join(kitOld, 'src'), { recursive: true });
  writeFileSync(join(kitOld, 'src', 'Rogue.tsx'), 'export const Rogue = 1;\n');
  return { parent, app, kit, kitOld };
}

export function makeSession(
  root: string,
  options: Partial<SessionOptions> = {},
  host: SessionHost = {}
): ExtractionSession {
  const session = new ExtractionSession(
    {
      system: './src/system.ts',
      ...options,
    },
    host
  );
  session.rootDir = root;
  return session;
}

export type ReplacementPlan = Pick<
  ManifestComponentDescriptor,
  'file' | 'replacement'
>;
