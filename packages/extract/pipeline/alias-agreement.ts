import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path';

import {
  bareSpecifierPackageName,
  isPackageSpecifier,
  packageInstanceOf,
} from './discover-packages';
import {
  ALIAS_MISMATCH,
  REPLACED_PACKAGE_INSTANCE,
  severityFor,
  UNREAD_PACKAGE_INSTANCE,
} from './manifest-diagnostics';
import { hostCandidate } from './probe-evidence';

import type { HostResolve } from './host-package-resolver';
import type { ManifestDiagnostic } from './manifest-diagnostics';
import type { ExtensionOrder } from './native-resolution';
import type { HostReadings } from './probe-evidence';

export function physical(file: string): string {
  try {
    return realpathSync.native(file);
  } catch {
    return resolve(file);
  }
}

function hostTarget(id: string): { file: string } | { virtual: string } | null {
  const path = id.split('?')[0]!;
  const file = path.startsWith('/@fs/') ? path.slice('/@fs'.length) : path;
  if (id.startsWith('\0') || !isAbsolute(file)) return { virtual: id };
  return existsSync(file) ? { file } : null;
}

interface FileAgreement {
  hash: string;
  findings: ManifestDiagnostic[];
  unavailable: number;
}

export class AliasAgreementCache {
  scope = '';
  byFile = new Map<string, FileAgreement>();
}

export interface AliasAgreement {
  findings: ManifestDiagnostic[];
  unavailable: number;
}

export interface PackageReadRecord {
  rootDir: string;
  roots: Readonly<Record<string, string>>;
  redirected: ReadonlySet<string>;
  holds(file: string): boolean;
  rendersBuilder(file: string): boolean;
  readonly reported: Set<string>;
}

export function packageReadRecord(input: {
  rootDir: string;
  roots: Readonly<Record<string, string>>;
  redirected: ReadonlySet<string>;
  analysed: readonly string[];
  rendersBuilder: (file: string) => boolean;
}): PackageReadRecord {
  let analysed: Set<string> | null = null;
  const rendered = new Map<string, boolean>();
  return {
    rootDir: input.rootDir,
    roots: input.roots,
    redirected: input.redirected,
    holds(file) {
      analysed ??= new Set(
        input.analysed.map((path) => physical(join(input.rootDir, path)))
      );
      return analysed.has(file);
    },
    rendersBuilder(file) {
      let renders = rendered.get(file);
      if (renders === undefined) {
        renders = input.rendersBuilder(file);
        rendered.set(file, renders);
      }
      return renders;
    },
    reported: new Set(),
  };
}

export function packageInstanceFinding(
  record: PackageReadRecord,
  importer: string,
  specifier: string,
  resolved: string
): ManifestDiagnostic | null {
  const readRoot = isPackageSpecifier(specifier)
    ? record.roots[bareSpecifierPackageName(specifier)]
    : undefined;
  if (readRoot === undefined) return null;
  const file = physical(resolved);
  if (record.holds(file)) return null;
  const instance = physical(packageInstanceOf(file, readRoot, record.rootDir));
  const redirected = record.redirected.has(specifier);
  const shown = (path: string): string =>
    relative(record.rootDir, path).split(sep).join(posix.sep);
  const finding = (code: string, message: string): ManifestDiagnostic => ({
    file: importer,
    component: `import '${specifier}'`,
    kind: code === REPLACED_PACKAGE_INSTANCE ? 'warn' : 'error',
    message,
    code,
    severity: severityFor(code),
  });
  if (instance === readRoot) {
    if (redirected || !record.rendersBuilder(file)) return null;
    return finding(
      UNREAD_PACKAGE_INSTANCE,
      `'${specifier}' in ${importer} resolves through the host bundler to ${shown(file)}, a file of the package extraction reads (${shown(readRoot)}) that it does not analyse, and which declares builder chains, so this importer would render unextracted builder code — import the package by an entry extraction reads, or give this entry an "animus" source condition`
    );
  }
  const where = `'${specifier}' in ${importer} resolves through the host bundler to ${shown(file)}, in another instance of the package (${shown(instance)}) than extraction reads (${shown(readRoot)})`;
  return redirected
    ? finding(
        REPLACED_PACKAGE_INSTANCE,
        `${where}; the source redirect serves the instance read in its place, so this importer renders that one, not its own — resolve the package to one instance`
      )
    : finding(
        UNREAD_PACKAGE_INSTANCE,
        `${where}, which is not analysed, so this importer would render unextracted builder code — resolve the package to one instance`
      );
}

export async function compareAliases(input: {
  rootDir: string;
  fileEntries: ReadonlyArray<{ path: string; source: string; hash: string }>;
  pathAliasesJson: string | null;
  order: ExtensionOrder | undefined;
  readings: HostReadings;
  moduleSpecifiers: (
    fileEntriesJson: string,
    pathAliasesJson?: string
  ) => string;
  resolve: HostResolve;
  cache: AliasAgreementCache;
  packages?: PackageReadRecord;
}): Promise<AliasAgreement> {
  const { cache, packages } = input;
  const scope = JSON.stringify([
    input.pathAliasesJson,
    input.fileEntries.map((entry) => entry.path).sort(),
    packages?.roots ?? {},
    [...(packages?.redirected ?? [])].sort(),
  ]);
  if (cache.scope !== scope) {
    cache.scope = scope;
    cache.byFile.clear();
  }
  const aliased =
    input.pathAliasesJson !== null &&
    JSON.parse(input.pathAliasesJson).aliases.length > 0;
  if (!aliased && Object.keys(packages?.roots ?? {}).length === 0) {
    return { findings: [], unavailable: 0 };
  }
  const changed = input.fileEntries.filter(
    (entry) => cache.byFile.get(entry.path)?.hash !== entry.hash
  );
  const {
    files,
    bases,
  }: {
    files: Record<string, string[]>;
    bases?: Record<string, Record<string, string>>;
  } =
    changed.length === 0
      ? { files: {} }
      : JSON.parse(
          input.moduleSpecifiers(
            JSON.stringify(
              changed.map(({ path, source }) => ({ path, source }))
            ),
            input.pathAliasesJson ?? undefined
          )
        );
  const analysed = new Set(input.fileEntries.map((entry) => entry.path));
  const packageAnswers = new Map<string, Promise<string | null>>();
  const comparePackage = async (
    record: PackageReadRecord,
    importer: string,
    specifier: string
  ): Promise<ManifestDiagnostic | null | 'unavailable'> => {
    const key = `${posix.dirname(importer)}\0${specifier}`;
    let answer = packageAnswers.get(key);
    if (answer === undefined) {
      answer = input.resolve(specifier, join(input.rootDir, importer));
      packageAnswers.set(key, answer);
    }
    let id: string | null;
    try {
      id = await answer;
    } catch {
      return 'unavailable';
    }
    const host = id === null ? null : hostTarget(id);
    if (host === null || 'virtual' in host) return null;
    return packageInstanceFinding(record, importer, specifier, host.file);
  };
  const compare = async (
    importer: string,
    specifier: string,
    base: string
  ): Promise<ManifestDiagnostic | null | 'unavailable'> => {
    const candidate = hostCandidate(
      input.rootDir,
      base,
      analysed,
      input.order,
      input.readings
    );
    const analysis =
      candidate === null
        ? null
        : (candidate.analysedAs ?? candidate.candidate.split('?')[0]!);
    let id: string | null;
    try {
      id = await input.resolve(specifier, join(input.rootDir, importer));
    } catch {
      return 'unavailable';
    }
    const host = id === null ? null : hostTarget(id);
    const same =
      analysis === null || host === null
        ? analysis === host
        : 'file' in host &&
          physical(join(input.rootDir, analysis)) === physical(host.file);
    if (same) return null;
    const shown =
      host === null
        ? 'no file'
        : 'virtual' in host
          ? host.virtual
          : relative(input.rootDir, host.file).split(sep).join(posix.sep);
    return {
      file: importer,
      component: `alias '${specifier}'`,
      kind: 'warn',
      message: `'${specifier}' in ${importer} resolves to ${analysis ?? 'no file'} through the path aliases analysis reads, but the host bundler resolves it to ${shown}, so the analysis may read another module than the one the bundle renders — make the bundler's resolution and the aliases (tsconfig paths) agree`,
      code: ALIAS_MISMATCH,
      severity: severityFor(ALIAS_MISMATCH),
    };
  };
  await Promise.all(
    changed.map(async ({ path, hash }) => {
      const results = await Promise.all(
        (files[path] ?? []).flatMap((specifier) => {
          const base = bases?.[path]?.[specifier];
          if (base !== undefined) return [compare(path, specifier, base)];
          return packages !== undefined &&
            isPackageSpecifier(specifier) &&
            packages.roots[bareSpecifierPackageName(specifier)] !== undefined
            ? [comparePackage(packages, path, specifier)]
            : [];
        })
      );
      cache.byFile.set(path, {
        hash,
        findings: results.filter(
          (result): result is ManifestDiagnostic =>
            result !== null && result !== 'unavailable'
        ),
        unavailable: results.filter((result) => result === 'unavailable')
          .length,
      });
    })
  );
  const kept = input.fileEntries.flatMap(
    (entry) => cache.byFile.get(entry.path) ?? []
  );
  return {
    findings: kept.flatMap((file) => file.findings),
    unavailable: kept.reduce((total, file) => total + file.unavailable, 0),
  };
}
