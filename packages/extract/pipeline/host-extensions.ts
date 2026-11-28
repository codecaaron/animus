import { readBuiltInExtensionOrder } from './native-resolution';

import type { ExtensionOrder } from './native-resolution';

export interface HostExtensionPolicy extends ExtensionOrder {
  readonly resolverVersion: string;
}

export { extensionPolicyJson } from './native-resolution';

let builtIn: HostExtensionPolicy | undefined;

export function builtInExtensionPolicy(): HostExtensionPolicy {
  builtIn ??= { ...readBuiltInExtensionOrder(), resolverVersion: 'built-in' };
  return builtIn;
}

type Substitutions = HostExtensionPolicy['nodeNext'];

const TYPESCRIPT_OUTPUTS: Substitutions = [
  ['.js', ['.ts', '.tsx']],
  ['.jsx', ['.tsx']],
  ['.mjs', ['.mts']],
  ['.cjs', ['.cts']],
];

const ESBUILD_OUTPUTS: Substitutions = [
  ['.js', ['.ts', '.tsx']],
  ['.jsx', ['.ts', '.tsx']],
  ['.mjs', ['.mts']],
  ['.cjs', ['.cts']],
];

export const HOST_DEFAULT_EXTENSIONS = {
  vite: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'],
  webpack: ['.js', '.json', '.wasm'],
  rspack1: ['.js', '.json', '.wasm'],
  turbopack: ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.json'],
  esbuild: ['.tsx', '.ts', '.jsx', '.js', '.css', '.json'],
} as const;

function label(
  host: string,
  version: string | undefined,
  how: 'captured' | 'default'
): string {
  return `${version ? `${host}@${version}` : host} ${how}`;
}

export function viteConditions(
  conditions: readonly string[],
  production: boolean
): string[] {
  return conditions.map((condition) =>
    condition === 'development|production'
      ? production
        ? 'production'
        : 'development'
      : condition
  );
}

export function viteExtensionPolicy(
  extensions: readonly string[],
  version?: string
): HostExtensionPolicy {
  const configured =
    extensions.length !== HOST_DEFAULT_EXTENSIONS.vite.length ||
    extensions.some((ext, i) => ext !== HOST_DEFAULT_EXTENSIONS.vite[i]);
  if (configured) {
    return {
      ...builtInExtensionPolicy(),
      resolverVersion:
        'built-in (hostOptionUnreadable: vite configured extensions)',
    };
  }
  return {
    appended: [...extensions],
    nodeNext: TYPESCRIPT_OUTPUTS,
    alias: [],
    resolverVersion: label('vite', version, 'captured'),
  };
}

interface WebpackResolveBlock {
  readonly extensions?: readonly string[];
  readonly extensionAlias?: Readonly<Record<string, string | string[]>>;
}

export function webpackExtensionPolicy(
  host: string,
  resolve: WebpackResolveBlock & {
    readonly byDependency?: Readonly<
      Record<string, WebpackResolveBlock | undefined>
    >;
  },
  version?: string
): HostExtensionPolicy {
  const esm = resolve.byDependency?.esm;
  const unset =
    resolve.extensions === undefined && esm?.extensions === undefined;
  const rspack = host === 'rspack';
  const defaults: readonly string[] | null = !rspack
    ? HOST_DEFAULT_EXTENSIONS.webpack
    : version?.startsWith('1.')
      ? HOST_DEFAULT_EXTENSIONS.rspack1
      : null;
  const aliasValues = [
    ...Object.values(resolve.extensionAlias ?? {}),
    ...Object.values(esm?.extensionAlias ?? {}),
  ];
  if (aliasValues.some((value) => !Array.isArray(value))) {
    return {
      ...builtInExtensionPolicy(),
      resolverVersion: 'built-in (hostOptionUnreadable: string extensionAlias)',
    };
  }
  const extendsBase = (list: readonly string[] | undefined): boolean =>
    list === undefined || list.includes('...');
  if (
    defaults === null &&
    extendsBase(esm?.extensions) &&
    extendsBase(resolve.extensions)
  ) {
    return {
      ...builtInExtensionPolicy(),
      resolverVersion: `built-in (hostOptionUnreadable: ${host}${version ? `@${version}` : ''} defaults)`,
    };
  }
  const extend = (
    list: readonly string[] | undefined,
    base: readonly string[]
  ): readonly string[] =>
    list === undefined
      ? base
      : list.flatMap((extension) => (extension === '...' ? base : [extension]));
  const root = extend(resolve.extensions, defaults ?? []);
  const sequence = (value: string | string[]): readonly string[] =>
    Array.isArray(value) ? value : [value];
  const alias = new Map<string, readonly string[]>(
    Object.entries(resolve.extensionAlias ?? {}).map(([emitted, value]) => [
      emitted,
      sequence(value).filter((extension) => extension !== '...'),
    ])
  );
  for (const [emitted, value] of Object.entries(esm?.extensionAlias ?? {})) {
    const base = alias.get(emitted) ?? [];
    alias.set(
      emitted,
      sequence(value).flatMap((extension) =>
        extension === '...' ? base : [extension]
      )
    );
  }
  return {
    appended: [...extend(esm?.extensions, root)],
    nodeNext: [],
    alias: [...alias].map(
      ([emitted, extensions]) => [emitted, [...extensions]] as const
    ),
    resolverVersion: label(host, version, unset ? 'default' : 'captured'),
  };
}

export function turbopackExtensionPolicy(
  resolveExtensions: readonly string[] | undefined,
  nextVersion?: string
): HostExtensionPolicy {
  return {
    appended: [...(resolveExtensions ?? HOST_DEFAULT_EXTENSIONS.turbopack)],
    nodeNext: [],
    alias: [],
    resolverVersion: label(
      'turbopack',
      nextVersion,
      resolveExtensions === undefined ? 'default' : 'captured'
    ),
  };
}

export function esbuildExtensionPolicy(
  resolveExtensions: readonly string[] | undefined,
  version?: string
): HostExtensionPolicy {
  return {
    appended: [...(resolveExtensions ?? HOST_DEFAULT_EXTENSIONS.esbuild)],
    nodeNext: ESBUILD_OUTPUTS,
    alias: [],
    resolverVersion: label(
      'esbuild',
      version,
      resolveExtensions === undefined ? 'default' : 'captured'
    ),
  };
}

export function rollupExtensionPolicy(
  usesNodeResolve: boolean
): HostExtensionPolicy {
  return {
    ...builtInExtensionPolicy(),
    resolverVersion: usesNodeResolve
      ? 'built-in (hostOptionUnreadable: rollup-node-resolve)'
      : 'built-in (hostOptionUnreadable: rollup resolver plugins)',
  };
}
