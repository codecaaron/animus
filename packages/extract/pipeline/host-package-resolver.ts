import { join } from 'path';

import { bareSpecifierPackageName } from './discover-packages';
import { extensionPolicyJson } from './host-extensions';

import type { EngineApi } from './engine-adapter';
import type { HostExtensionPolicy } from './host-extensions';
import type { WorkspacePackages } from './workspace-packages';

export type HostResolve = (
  specifier: string,
  importer?: string
) => Promise<string | null>;

export interface DiscoveryResolver {
  readonly hostFirst: boolean;
  resolveSpecifier(specifier: string): Promise<string | null>;
  unresolvedReason(specifier: string): string | undefined;
  requireSourceEntry(specifier: string): boolean;
  loaderResolve(specifier: string, fromDir: string): string | null;
}

export function nativeLoaderResolution(
  engine: Pick<EngineApi, 'resolveSpecifier'>,
  context: {
    conditions: readonly string[];
    workspaces: WorkspacePackages;
    extensions: HostExtensionPolicy;
    instances?: Readonly<Record<string, string>>;
  }
): (
  specifier: string,
  fromDir: string
) => { path?: string | null; unresolved?: string | null } {
  return (specifier, fromDir) =>
    engine.resolveSpecifier(
      specifier,
      fromDir,
      [...context.conditions],
      context.workspaces,
      extensionPolicyJson(context.extensions),
      context.instances
    );
}

export function discoveryResolver(
  hostResolve: HostResolve | null,
  engine: Pick<EngineApi, 'resolveSpecifier'>,
  context: {
    rootDir: string;
    conditions: readonly string[];
    workspaces: WorkspacePackages;
    extensions: HostExtensionPolicy;
  }
): DiscoveryResolver {
  const load = nativeLoaderResolution(engine, context);
  const loaderResolve = (specifier: string, fromDir: string): string | null =>
    load(specifier, fromDir).path ?? null;

  if (hostResolve === null) {
    const unresolved = new Map<string, string>();
    return {
      hostFirst: false,
      async resolveSpecifier(specifier) {
        const entry = load(specifier, context.rootDir);
        if (entry.path) return entry.path;
        unresolved.set(specifier, entry.unresolved ?? 'it names no file');
        return null;
      },
      unresolvedReason: (specifier) => unresolved.get(specifier),
      requireSourceEntry: () => false,
      loaderResolve,
    };
  }

  const loaderOnly = new Set<string>();
  const rootImporter = join(context.rootDir, '__animus_discovery__.js');
  return {
    hostFirst: true,
    async resolveSpecifier(specifier) {
      let hosted: string | null;
      try {
        hosted = await hostResolve(specifier, rootImporter);
      } catch {
        hosted = null;
      }
      if (
        hosted !== null ||
        !Object.hasOwn(context.workspaces, bareSpecifierPackageName(specifier))
      ) {
        return hosted;
      }
      const loaded = loaderResolve(specifier, context.rootDir);
      if (loaded) loaderOnly.add(specifier);
      return loaded;
    },
    unresolvedReason: () => undefined,
    requireSourceEntry: (specifier) => loaderOnly.has(specifier),
    loaderResolve,
  };
}
