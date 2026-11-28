import { readFileSync, realpathSync } from 'fs';
import { join, resolve } from 'path';

import { isJsonBlock, isJsonString } from './tsconfig-paths';

import type { JsonValue } from './tsconfig-paths';

export interface WorkspacePackages {
  readonly [name: string]: string;
}

function readManifest(dir: string): JsonValue | null {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'));
  } catch {
    return null;
  }
}

export function declaredWorkspacePackages(rootDir: string): WorkspacePackages {
  const rootPkg = readManifest(rootDir);
  if (!isJsonBlock(rootPkg)) return {};
  const workspaces = rootPkg.workspaces;
  const declared = isJsonBlock(workspaces) ? workspaces.packages : workspaces;
  if (!Array.isArray(declared)) return {};
  const packages = new Map<string, string>();
  for (const entry of declared) {
    if (!isJsonString(entry)) continue;
    let dir: string;
    try {
      dir = realpathSync(resolve(rootDir, entry));
    } catch {
      continue;
    }
    const manifest = readManifest(dir);
    const name = isJsonBlock(manifest) ? manifest.name : undefined;
    if (isJsonString(name) && name !== '' && !packages.has(name)) {
      packages.set(name, dir);
    }
  }
  return Object.fromEntries(packages);
}
