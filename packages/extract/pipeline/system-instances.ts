import { realpathSync } from 'fs';
import { relative, sep } from 'path';

import {
  bareSpecifierPackageName,
  findPackageRoot,
  isPackageSpecifier,
} from './discover-packages';
import { severityFor, SYSTEM_INSTANCE_MISMATCH } from './manifest-diagnostics';

import type { ManifestDiagnostic } from './manifest-diagnostics';

function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

export function systemInstanceMismatches(input: {
  rootDir: string;
  specifiers: readonly string[];
  instances: Readonly<Record<string, string>>;
  evaluated: readonly string[];
  loaderResolve: (specifier: string) => string | null;
}): ManifestDiagnostic[] {
  const evaluated = new Set(input.evaluated.map(realPath));
  const shown = (path: string): string =>
    relative(input.rootDir, path).split(sep).join('/');
  const diagnostics: ManifestDiagnostic[] = [];
  for (const specifier of input.specifiers) {
    if (!isPackageSpecifier(specifier)) continue;
    const analysed = input.instances[bareSpecifierPackageName(specifier)];
    if (analysed === undefined) continue;
    let file: string | null;
    try {
      file = input.loaderResolve(specifier);
    } catch {
      continue;
    }
    if (file === null || !evaluated.has(realPath(file))) continue;
    const system = realPath(findPackageRoot(realPath(file)));
    if (system === analysed) continue;
    diagnostics.push({
      file: specifier,
      component: 'kit',
      kind: 'error',
      message: `the system evaluates '${specifier}' from ${shown(system)}, but the host bundler resolves it to ${shown(analysed)}, which extraction analyses, so its components would be extracted against another instance's vocabulary — make the bundler and the system resolve '${specifier}' to one instance`,
      code: SYSTEM_INSTANCE_MISMATCH,
      severity: severityFor(SYSTEM_INSTANCE_MISMATCH),
    });
  }
  return diagnostics;
}
