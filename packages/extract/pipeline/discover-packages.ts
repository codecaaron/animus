import { existsSync, readFileSync, realpathSync, statSync } from 'fs';
import {
  dirname,
  extname,
  isAbsolute,
  join,
  normalize,
  relative,
  resolve,
  sep,
} from 'path';

import { globToRegExp } from './core-options';
import { discoverFiles } from './discover-files';
import { parseInternalWire } from './internal-wire';
import { readKitDescriptor } from './kit-descriptor';
import {
  INVALID_KIT_SOURCE_CONDITION,
  KIT_SYSTEM_NOT_INCLUDED,
  KIT_UNREAD_SIDE_EFFECTS,
  KIT_WITHOUT_SIDE_EFFECTS,
  KIT_WITHOUT_SOURCE_CONDITION,
  hostFinding,
  noKitFilesDiagnostics,
  PACKAGE_MISMATCH,
  severityFor,
  STALE_DIST_INCLUDE,
  UNRESOLVABLE_INCLUDE,
  UNIMPORTED_CREATE_SYSTEM,
  UNFOLLOWED_SYSTEM_BUILDER,
  UNPROVEN_ROOT_BINDING,
  unreadableDiscoveryPathDiagnostic,
} from './manifest-diagnostics';
import { isEngineTransformExtension } from './mdx-preprocessor';
import {
  caseMismatchReason,
  probeFile,
  seeFile,
  specifierCandidates,
} from './native-resolution';
import { isPathWithinRoot } from './source-identity';
import { relativeSourceCandidates } from './source-ingestion';
import { isJsonBlock, isJsonString } from './tsconfig-paths';
import { declaredWorkspacePackages } from './workspace-packages';

import type { OnUndiscoverable } from './discover-files';
import type { EngineApi } from './engine-adapter';
import type { KitDescriptorRecord } from './kit-descriptor';
import type { ManifestDiagnostic } from './manifest-diagnostics';
import type { ExtensionOrder, ProbedFile } from './native-resolution';
import type {
  ExtractExportFact,
  ExtractImportFact,
  ExtractModuleFacts,
  ExtractModuleFactsResult,
} from './source-ingestion';
import type { JsonValue } from './tsconfig-paths';
import type { WorkspacePackages } from './workspace-packages';

export function findPackageRoot(absEntryPath: string): string {
  let pkgRoot = dirname(absEntryPath);
  while (
    pkgRoot !== dirname(pkgRoot) &&
    !existsSync(join(pkgRoot, 'package.json'))
  ) {
    pkgRoot = dirname(pkgRoot);
  }
  return pkgRoot;
}

export const PACKAGE_SRC_EXCLUDES = [
  'dist',
  'node_modules',
  '.test.',
  '.spec.',
];

export function isExcludedPackageRelativePath(rel: string): boolean {
  return PACKAGE_SRC_EXCLUDES.some((pattern) => rel.includes(pattern));
}

export function walkPackageSources(
  packageDir: string,
  extensionsSet: ReadonlySet<string>,
  onUndiscoverable?: OnUndiscoverable
): string[] {
  const excluded = (path: string) =>
    isExcludedPackageRelativePath(relative(packageDir, path));
  return discoverFiles(
    packageDir,
    packageDir,
    undefined,
    extensionsSet,
    onUndiscoverable &&
      ((path, error) => {
        if (!excluded(path)) onUndiscoverable(path, error);
      })
  ).filter((absPath) => !excluded(absPath));
}

const PACKAGE_OUTPUT_EXCLUDES = [
  'node_modules',
  '.test.',
  '.spec.',
  '.d.ts',
  '.map',
];

export interface ExternalPackageOutcome {
  specifier: string;
  outcome: 'resolved' | 'unresolvable' | 'empty' | 'stale-dist';
  fileCount: number;
  reason?: string;
}

export function probeAbsolutePathSpecifier(
  absSpecifier: string,
  extensionsSet?: ReadonlySet<string>,
  within?: string,
  policy?: ExtensionOrder
): ProbedFile {
  return probeFile(
    specifierCandidates(normalize(absSpecifier), {
      sources: extensionsSet,
      joinedIndex: true,
      policy,
    }),
    within
  );
}

export function bareSpecifierPackageName(specifier: string): string {
  const segments = specifier.split('/');
  return specifier.startsWith('@')
    ? segments.slice(0, 2).join('/')
    : segments[0];
}

function readPackageManifest(pkgRoot: string): JsonValue | null {
  try {
    return JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf-8'));
  } catch {
    return null;
  }
}

export function exportsSubpaths(
  manifest: JsonValue | null
): Array<[string, JsonValue]> {
  const exports = isJsonBlock(manifest) ? manifest.exports : undefined;
  if (exports === undefined || exports === null) return [];
  const subpaths =
    isJsonBlock(exports) && Object.keys(exports).some((k) => k.startsWith('.'))
      ? exports
      : { '.': exports };
  return Object.entries(subpaths).filter(([subpath]) =>
    subpath.startsWith('.')
  );
}

export const KIT_SOURCE_CONDITION = 'animus';

export interface KitSourceCondition {
  entries: Array<[subpath: string, target: string]>;
  invalid: Array<[subpath: string, target: string, why: string]>;
  root: string | null;
}

export interface KitSourceSelection {
  rule: 'animus' | 'source-exports' | 'src' | 'compiled';
  root: string | null;
  entries: Array<[subpath: string, file: string]>;
  invalid: Array<[subpath: string, target: string, why: string]>;
  unresolved: string | null;
}

export type KitSourceRootResolver = (
  specifier: string,
  packageDir: string,
  hostEntry: string | null,
  sources?: ReadonlySet<string>
) => KitSourceSelection | null;

export type PackageLocator = (name: string, fromDir: string) => string | null;

export function nativePackageLocator(
  engine: Pick<EngineApi, 'locatePackage'>,
  workspaces: WorkspacePackages
): PackageLocator {
  return (name, fromDir) => engine.locatePackage(name, fromDir, workspaces);
}

export function nativeKitSourceRoot(
  engine: Pick<EngineApi, 'resolveKitSourceRoot'>,
  fromDir: string,
  conditions: readonly string[],
  workspaces: WorkspacePackages,
  policyJson: string
): KitSourceRootResolver {
  return (specifier, packageDir, hostEntry, sources) => {
    const answer = parseInternalWire<Partial<KitSourceSelection>>(
      engine.resolveKitSourceRoot(
        specifier,
        fromDir,
        [...conditions],
        workspaces,
        policyJson,
        hostEntry ?? undefined,
        packageDir,
        sources === undefined ? undefined : [...sources]
      ),
      'resolveKitSourceRoot'
    );
    if (answer.rule === undefined) return null;
    return {
      rule: answer.rule,
      root: answer.root ?? null,
      entries: answer.entries ?? [],
      invalid: answer.invalid ?? [],
      unresolved: answer.unresolved ?? null,
    };
  };
}

function isHostPackageRoot(dir: string, rootDir: string): boolean {
  const manifest = readPackageManifest(dir);
  return (
    isJsonBlock(manifest) &&
    isJsonString(manifest.name) &&
    manifest.name !== '' &&
    !isPathWithinRoot(realPath(dir), realPath(rootDir))
  );
}

export function packageInstanceOf(
  file: string,
  located: string | null,
  rootDir: string
): string {
  let resolvedRoot = findPackageRoot(file);
  if (
    located &&
    realPath(resolvedRoot) !== located &&
    isPathWithinRoot(located, realPath(file)) &&
    !relative(located, realPath(file)).split(sep).includes('node_modules')
  ) {
    while (
      realPath(resolvedRoot) !== located &&
      resolvedRoot !== dirname(resolvedRoot)
    ) {
      resolvedRoot = dirname(resolvedRoot);
    }
    if (realPath(resolvedRoot) !== located) resolvedRoot = located;
  }
  return !located ||
    isHostPackageRoot(resolvedRoot, rootDir) ||
    realPath(resolvedRoot) === located
    ? resolvedRoot
    : located;
}

export function realPath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

type UnreadSideEffects =
  | { unread: 'absent' }
  | { unread: 'value' }
  | { unread: 'glob'; glob: string };

function readPackageSideEffects(
  pkgRoot: string
): boolean | RegExp[] | UnreadSideEffects {
  const manifest = readPackageManifest(pkgRoot);
  const field = isJsonBlock(manifest) ? manifest.sideEffects : undefined;
  if (field === true || field === false) return field;
  if (field === undefined) return { unread: 'absent' };
  if (!Array.isArray(field)) return { unread: 'value' };
  const globs = field.filter(isJsonString);
  const unread = globs.find((glob) => /[{}[\]()!+@]/.test(glob));
  if (unread !== undefined) return { unread: 'glob', glob: unread };
  return globs.map((glob) =>
    globToRegExp(glob.includes('/') ? glob.replace(/^\.?\//, '') : `**/${glob}`)
  );
}

export function fileSideEffects(absFile: string): boolean | undefined {
  const pkgRoot = findPackageRoot(absFile);
  const field = readPackageSideEffects(pkgRoot);
  if (Array.isArray(field))
    return matchesSideEffects(field, pkgRoot, [absFile]);
  return field === true || field === false ? field : undefined;
}

function unreadSideEffectsDiagnostic(
  packageName: string,
  field: UnreadSideEffects
): ManifestDiagnostic {
  const remedy =
    'add "sideEffects": false, or a list of the files that have side effects';
  const keeps =
    'so the bundler keeps every module of the source Animus redirects it to';
  const [code, message] =
    field.unread === 'absent'
      ? [
          KIT_WITHOUT_SIDE_EFFECTS,
          `declares no "sideEffects" field, ${keeps}, builder code included — ${remedy}`,
        ]
      : field.unread === 'value'
        ? [
            KIT_UNREAD_SIDE_EFFECTS,
            `its "sideEffects" field is neither a boolean nor a list, ${keeps} — ${remedy}`,
          ]
        : [
            KIT_UNREAD_SIDE_EFFECTS,
            `its "sideEffects" glob "${field.glob}" uses syntax Animus does not read (braces, classes, negation, extglobs), so Animus does not apply the list to the source it redirects the kit to — write each glob with *, ** and ? only`,
          ];
  return {
    file: packageName,
    component: 'kit',
    kind: 'warn',
    message,
    code,
    severity: severityFor(code),
  };
}

function globNamesCode(glob: string): boolean {
  const alternatives = expandBraces(glob);
  if (alternatives === null) return true;
  return alternatives.some((alternative) => {
    const last = alternative.split('/').at(-1) ?? '';
    const dot = last.lastIndexOf('.');
    if (dot === -1) return true;
    const extension = last.slice(dot + 1);
    return /[*?[]/.test(extension) || /^[cm]?[jt]sx?$/.test(extension);
  });
}

function expandBraces(glob: string): string[] | null {
  const open = glob.indexOf('{');
  if (open === -1) return glob.includes('}') ? null : [glob];
  let depth = 0;
  const commas: number[] = [];
  for (let at = open; at < glob.length; at++) {
    if (glob[at] === '{') depth++;
    else if (glob[at] === ',' && depth === 1) commas.push(at);
    else if (glob[at] === '}' && --depth === 0) {
      const bounds = [open, ...commas, at];
      const rest = expandBraces(glob.slice(at + 1));
      if (rest === null) return null;
      const expanded: string[] = [];
      for (let i = 0; i < bounds.length - 1; i++) {
        const inner = expandBraces(glob.slice(bounds[i] + 1, bounds[i + 1]));
        if (inner === null) return null;
        for (const middle of inner) {
          for (const tail of rest)
            expanded.push(glob.slice(0, open) + middle + tail);
        }
      }
      return expanded;
    }
  }
  return null;
}

export function kitSourceModuleSideEffects(
  absFile: string,
  readManifest: (pkgRoot: string) => JsonValue | null = readPackageManifest
): true | undefined {
  const pkgRoot = findPackageRoot(absFile);
  const stamp = manifestStamp(pkgRoot);
  const kept = stamp === null ? undefined : sideEffectsByRoot.get(pkgRoot);
  if (kept !== undefined && kept.stamp === stamp?.key) return kept.effects;
  const manifest = readManifest(pkgRoot);
  const field = isJsonBlock(manifest) ? manifest.sideEffects : undefined;
  const effects =
    Array.isArray(field) &&
    field.some((glob) => isJsonString(glob) && globNamesCode(glob))
      ? true
      : undefined;
  if (stamp?.settled && manifest !== null) {
    sideEffectsByRoot.set(pkgRoot, { stamp: stamp.key, effects });
  }
  return effects;
}

const sideEffectsByRoot = new Map<
  string,
  { stamp: string; effects: true | undefined }
>();

const SETTLED_NS = 2_000_000_000n;

function manifestStamp(
  pkgRoot: string
): { key: string; settled: boolean } | null {
  try {
    const stat = statSync(join(pkgRoot, 'package.json'), { bigint: true });
    return {
      key: `${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`,
      settled: BigInt(Date.now()) * 1_000_000n - stat.mtimeNs >= SETTLED_NS,
    };
  } catch {
    return null;
  }
}

export function keepsKitSourceEffects(
  file: string,
  kitDirs: readonly string[]
): boolean {
  return keepsKitSourceEffectsWithin(file, (path) =>
    kitDirs.some((dir) => isPathWithinRoot(dir, path))
  );
}

export function keepsKitSourceEffectsWithin(
  file: string,
  inKit: (file: string) => boolean
): boolean {
  return inKit(file) && kitSourceModuleSideEffects(file) === true;
}

function matchesSideEffects(
  globs: readonly RegExp[],
  pkgRoot: string,
  absFiles: readonly string[]
): boolean {
  return absFiles.some((file) => {
    const relPath = relative(pkgRoot, file).split(sep).join('/');
    return globs.some((glob) => glob.test(relPath));
  });
}

function exportTarget(value: JsonValue | undefined): string | null {
  if (isJsonString(value)) return value;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const target = exportTarget(entry);
      if (target !== null) return target;
    }
    return null;
  }
  if (!isJsonBlock(value)) return null;
  return exportTarget(value.import) ?? exportTarget(value.default);
}

function packageExportEntries(pkgRoot: string): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  for (const [subpath, value] of exportsSubpaths(
    readPackageManifest(pkgRoot)
  )) {
    if (subpath.includes('*')) continue;
    const target = exportTarget(value);
    if (target !== null) entries.push([subpath, resolve(pkgRoot, target)]);
  }
  return entries;
}

function isInstalledPackage(pkgRoot: string): boolean {
  let realRoot = pkgRoot;
  try {
    realRoot = realpathSync(pkgRoot);
  } catch {}
  return realRoot.split(/[\\/]/).includes('node_modules');
}

function distEntryIsStale(
  absEntry: string,
  srcDir: string,
  srcFiles: string[]
): boolean {
  if (isPathWithinRoot(srcDir, absEntry)) return false;
  let distMtime: number;
  try {
    distMtime = statSync(absEntry).mtimeMs;
  } catch {
    return false;
  }
  let newestSrcMtime = -Infinity;
  for (const srcFile of srcFiles) {
    try {
      newestSrcMtime = Math.max(newestSrcMtime, statSync(srcFile).mtimeMs);
    } catch {}
  }
  return distMtime < newestSrcMtime;
}

export interface CollectedExternalPackages {
  entries: Array<{ path: string; source: string }>;
  packageMap: Record<string, string>;
  sourceEntries: Map<string, string>;
  sourceEntrySideEffects: Map<string, boolean>;
  packageDirs: string[];
  linkedDirs: string[];
  outputDirs: string[];
  dirOwnerSets: Record<string, string[]>;
  dirExtensions: Record<string, string[]>;
  fileOwners: Record<string, string>;
  outcomes: ExternalPackageOutcome[];
  diagnostics: ManifestDiagnostic[];
  kitDescriptors: KitDescriptorRecord[];
  packageInstances: Record<string, string>;
}

export async function collectExternalPackageSources(opts: {
  specifiers: string[];
  resolveSpecifier: (
    specifier: string
  ) => string | null | Promise<string | null>;
  unresolvedReason?: (specifier: string) => string | undefined;
  kitSourceRoot: KitSourceRootResolver;
  locatePackage: PackageLocator;
  locateFrom?: (specifier: string) => string;
  rootDir: string;
  extensionsSet: ReadonlySet<string>;
  hasEntry: (relPath: string) => boolean;
  onSourceRead?: (source: string, relPath: string, absPath: string) => void;
  onUnreadable: <Thrown>(relPath: string, error: Thrown) => void;
  onPackageResolved?: (specifier: string, packageDir: string) => void;
  requireSourceEntry?: (specifier: string) => boolean;
  extensions?: ExtensionOrder;
  hostOutputDirs?: readonly string[];
}): Promise<CollectedExternalPackages> {
  const {
    specifiers,
    unresolvedReason,
    kitSourceRoot,
    locatePackage,
    rootDir,
    extensionsSet,
    hasEntry,
    onSourceRead,
    onUnreadable,
    onPackageResolved,
    requireSourceEntry,
    extensions,
    hostOutputDirs = [],
  } = opts;

  const answers = new Map<string, Promise<string | null>>();
  const resolveSpecifier = (specifier: string): Promise<string | null> => {
    let answer = answers.get(specifier);
    if (answer === undefined) {
      answer = Promise.resolve().then(() => opts.resolveSpecifier(specifier));
      answers.set(specifier, answer);
    }
    return answer;
  };

  const entries: Array<{ path: string; source: string }> = [];
  const pushed = new Set<string>();
  const packageMap: Record<string, string> = {};
  const sourceEntries = new Map<string, string>();
  const sourceEntrySideEffects = new Map<string, boolean>();
  const shippedEntry = async (
    specifier: string,
    pkgRoot: string,
    subpath: string
  ): Promise<string | null> => {
    try {
      const resolved = await resolveSpecifier(specifier);
      if (resolved) return resolved;
    } catch {}
    return (
      packageExportEntries(pkgRoot).find(([entry]) => entry === subpath)?.[1] ??
      null
    );
  };
  const redirect = async (
    specifier: string,
    srcEntry: string,
    pkgRoot: string,
    packageName: string,
    replaced: () => Promise<string | null>
  ): Promise<void> => {
    sourceEntries.set(specifier, srcEntry);
    const field = readPackageSideEffects(pkgRoot);
    if (field === true || field === false) {
      sourceEntrySideEffects.set(specifier, field);
      return;
    }
    if (!Array.isArray(field)) {
      reportFinding(pkgRoot, unreadSideEffectsDiagnostic(packageName, field));
      return;
    }
    const replacedEntry = await replaced();
    sourceEntrySideEffects.set(
      specifier,
      replacedEntry === null ||
        matchesSideEffects(field, pkgRoot, [srcEntry, replacedEntry])
    );
  };
  const packageDirs: string[] = [];
  const linkedDirs: string[] = [];
  const outputDirs: string[] = [];
  const dirOwnerSets: Record<string, string[]> = {};
  const dirExtensions: Record<string, string[]> = {};
  const fileOwners: Record<string, string> = {};
  const outcomes: ExternalPackageOutcome[] = [];

  const claimDir = (dir: string, specifier: string): void => {
    (dirOwnerSets[dir] ??= []).push(specifier);
  };

  const alreadyIngested = (relPath: string): boolean =>
    hasEntry(relPath) || pushed.has(relPath);

  const ingest = (file: string, specifier: string): boolean => {
    const relPath = relative(rootDir, file);
    if (alreadyIngested(relPath)) return true;
    let source: string;
    try {
      source = readFileSync(file, 'utf-8');
    } catch (err) {
      onUnreadable(relPath, err);
      return false;
    }
    onSourceRead?.(source, relPath, file);
    entries.push({ path: relPath, source });
    pushed.add(relPath);
    fileOwners[relPath] ??= specifier;
    return true;
  };

  const diagnostics: ManifestDiagnostic[] = [];
  const reported = new Set<string>();
  const reportFinding = (pkgRoot: string, finding: ManifestDiagnostic) => {
    const key = `${realPath(pkgRoot)}\0${finding.code}\0${finding.message}`;
    if (reported.has(key)) return;
    reported.add(key);
    diagnostics.push(finding);
  };
  const undiscoverable: OnUndiscoverable = (path, error) =>
    reportFinding(
      path,
      unreadableDiscoveryPathDiagnostic(relative(rootDir, path), error)
    );
  const report = (
    packageName: string,
    pkgRoot: string,
    condition: KitSourceCondition | null
  ): void => {
    for (const finding of sourceConditionDiagnostics(packageName, condition)) {
      reportFinding(pkgRoot, finding);
    }
  };

  const kitDescriptors: KitDescriptorRecord[] = [];
  const packageInstances: Record<string, string> = {};
  const describedRoots = new Set<string>();
  for (const specifier of specifiers) {
    let absEntry: string | null;
    try {
      absEntry = await resolveSpecifier(specifier);
    } catch {
      absEntry = null;
    }
    let caseMismatch: string | undefined;
    let localProbe: ProbedFile | null = null;
    if (isAbsolute(specifier)) {
      const own = probeAbsolutePathSpecifier(
        specifier,
        extensionsSet,
        rootDir,
        extensions
      );
      localProbe = own;
      const hosted = absEntry === null ? null : normalize(absEntry);
      const seen = hosted === null ? null : seeFile(hosted, rootDir);
      const probed: ProbedFile =
        own.kind === 'case-mismatch' || hosted === null || seen === null
          ? own
          : seen.kind === 'case-only'
            ? { kind: 'case-mismatch', candidate: hosted, actual: seen.actual }
            : { kind: 'found', path: hosted };
      absEntry = probed.kind === 'found' ? probed.path : null;
      if (probed.kind === 'case-mismatch') {
        caseMismatch = caseMismatchReason(
          `'${specifier}'`,
          probed,
          'spell the include as the file is spelled'
        );
      }
    }
    const packageName = isAbsolute(specifier)
      ? null
      : bareSpecifierPackageName(specifier);
    const locatedRoot =
      packageName &&
      locatePackage(packageName, opts.locateFrom?.(specifier) ?? rootDir);
    const pkgRoot = absEntry
      ? packageInstanceOf(absEntry, locatedRoot || null, rootDir)
      : locatedRoot || null;
    if (
      absEntry &&
      packageName &&
      locatedRoot &&
      pkgRoot === locatedRoot &&
      !isPathWithinRoot(locatedRoot, realPath(absEntry)) &&
      !realPath(absEntry).split(sep).includes('node_modules')
    ) {
      diagnostics.push(
        packageMismatchDiagnostic(
          specifier,
          relative(rootDir, absEntry),
          relative(rootDir, locatedRoot)
        )
      );
    }
    const selection =
      packageName && pkgRoot
        ? kitSourceRoot(specifier, pkgRoot, absEntry, extensionsSet)
        : null;
    if (selection?.unresolved) {
      absEntry = null;
      caseMismatch = selection.unresolved;
    }
    const condition: KitSourceCondition | null =
      selection &&
      (selection.rule === 'animus' ||
        selection.rule === 'source-exports' ||
        selection.invalid.length > 0)
        ? {
            entries: selection.entries,
            invalid: selection.invalid,
            root: selection.rule === 'compiled' ? null : selection.root,
          }
        : null;
    if (selection?.unresolved && condition && packageName && pkgRoot) {
      report(packageName, pkgRoot, condition);
    }
    const entryKey = packageName && `.${specifier.slice(packageName.length)}`;
    const tableEntry = (key: string | null): string | null =>
      selection?.entries.find(([entry]) => entry === key)?.[1] ?? null;
    absEntry ??= condition ? tableEntry(entryKey) : null;
    if (!absEntry || !pkgRoot) {
      const record: ExternalPackageOutcome = {
        specifier,
        outcome: 'unresolvable',
        fileCount: 0,
      };
      const reason = caseMismatch ?? unresolvedReason?.(specifier);
      if (reason !== undefined) record.reason = reason;
      outcomes.push(record);
      continue;
    }

    const hostOutput = hostOutputDirs.find(
      (dir) =>
        isPathWithinRoot(dir, pkgRoot) ||
        isPathWithinRoot(realPath(dir), realPath(pkgRoot))
    );
    if (hostOutput !== undefined) {
      outcomes.push({
        specifier,
        outcome: 'unresolvable',
        fileCount: 0,
        reason: `the package lies inside the host's output directory ${hostOutput}, which is never source`,
      });
      continue;
    }

    if (requireSourceEntry?.(specifier)) {
      const redirected =
        (Boolean(condition && packageName) || selection?.rule === 'src') &&
        tableEntry(entryKey) !== null;
      if (!redirected) {
        outcomes.push({
          specifier,
          outcome: 'unresolvable',
          fileCount: 0,
          reason:
            'the host does not resolve it, and the system loader finds only compiled output that no source entry redirects to — link the package into node_modules, or give it an "animus" source condition',
        });
        continue;
      }
    }

    const realRoot = realPath(pkgRoot);
    if (packageName) packageInstances[packageName] ??= realRoot;
    if (!describedRoots.has(realRoot)) {
      describedRoots.add(realRoot);
      const described = readKitDescriptor(pkgRoot, rootDir);
      if (described) kitDescriptors.push(described);
    }
    const linked = !isInstalledPackage(pkgRoot);
    const srcDir = join(pkgRoot, 'src');
    let fileCount = 0;
    let staleDist = false;

    if (packageName) report(packageName, pkgRoot, condition);

    const ingestOutput = (entryFile: string): void => {
      const outputDir = dirname(entryFile);
      packageDirs.push(outputDir);
      if (linked) linkedDirs.push(outputDir);
      outputDirs.push(outputDir);
      claimDir(outputDir, specifier);
      onPackageResolved?.(specifier, outputDir);
      const outputExtensions = new Set(extensionsSet);
      outputExtensions.add(extname(entryFile));
      dirExtensions[outputDir] = [...outputExtensions];
      const excluded = (path: string) => {
        const relToOutput = relative(outputDir, path);
        return PACKAGE_OUTPUT_EXCLUDES.some((pattern) =>
          relToOutput.includes(pattern)
        );
      };
      const outputFiles = discoverFiles(
        outputDir,
        outputDir,
        undefined,
        outputExtensions,
        (path, error) => {
          if (!excluded(path)) undiscoverable(path, error);
        }
      ).filter((file) => !excluded(file));
      if (!outputFiles.includes(entryFile)) outputFiles.unshift(entryFile);
      for (const outputFile of outputFiles) {
        if (ingest(outputFile, specifier)) fileCount++;
      }
    };

    if (condition && packageName) {
      for (const [entry, target] of condition.entries) {
        const entrySpecifier = packageName + entry.slice(1);
        packageMap[entrySpecifier] = relative(rootDir, target);
        await redirect(entrySpecifier, target, pkgRoot, packageName, () =>
          shippedEntry(entrySpecifier, pkgRoot, entry)
        );
      }
      packageMap[specifier] ??= relative(rootDir, absEntry);
      if (tableEntry(entryKey) === null) {
        ingestOutput(absEntry);
      }
      if (condition.root) {
        packageDirs.push(condition.root);
        if (linked) linkedDirs.push(condition.root);
        claimDir(condition.root, specifier);
        dirExtensions[condition.root] = [...extensionsSet];
        onPackageResolved?.(specifier, condition.root);
        for (const file of walkPackageSources(
          condition.root,
          extensionsSet,
          undiscoverable
        )) {
          if (ingest(file, specifier)) fileCount++;
        }
      }
    } else if (
      selection === null ? existsSync(srcDir) : selection.rule === 'src'
    ) {
      packageDirs.push(srcDir);
      if (linked) linkedDirs.push(srcDir);
      claimDir(srcDir, specifier);
      dirExtensions[srcDir] = [...extensionsSet];
      onPackageResolved?.(specifier, srcDir);

      const srcEntry = packageName
        ? tableEntry(entryKey)
        : localProbe?.kind === 'found' &&
            isPathWithinRoot(srcDir, localProbe.path)
          ? localProbe.path
          : null;
      if (srcEntry) {
        packageMap[specifier] = relative(rootDir, srcEntry);
        const replaced = absEntry;
        await redirect(
          specifier,
          srcEntry,
          pkgRoot,
          packageName ?? specifier,
          async () => replaced
        );
      } else {
        packageMap[specifier] = relative(rootDir, absEntry);
      }

      if (packageName) {
        if (packageName !== specifier && !(packageName in packageMap)) {
          const rootEntry = tableEntry('.');
          if (rootEntry) {
            packageMap[packageName] = relative(rootDir, rootEntry);
            await redirect(packageName, rootEntry, pkgRoot, packageName, () =>
              shippedEntry(packageName, pkgRoot, '.')
            );
          }
        }
      }

      const pkgFiles = walkPackageSources(
        srcDir,
        extensionsSet,
        undiscoverable
      );

      staleDist = linked && distEntryIsStale(absEntry, srcDir, pkgFiles);

      for (const pkgFile of pkgFiles) {
        if (ingest(pkgFile, specifier)) fileCount++;
      }
    } else {
      packageMap[specifier] = relative(rootDir, absEntry);
      ingestOutput(absEntry);
    }

    if (packageName) {
      for (const [subpath, target] of packageExportEntries(pkgRoot)) {
        const entrySpecifier = packageName + subpath.slice(1);
        const targetRelPath = relative(rootDir, target);
        if (entrySpecifier in packageMap || !alreadyIngested(targetRelPath)) {
          continue;
        }
        packageMap[entrySpecifier] = targetRelPath;
      }
    }

    const ownManifest = readPackageManifest(pkgRoot);
    const hostName = isJsonBlock(ownManifest) ? ownManifest.name : undefined;
    if (
      packageName &&
      locatedRoot &&
      realPath(pkgRoot) !== locatedRoot &&
      isJsonString(hostName) &&
      hostName !== '' &&
      hostName !== packageName
    ) {
      for (const [key, entry] of [...sourceEntries]) {
        if (key !== packageName && !key.startsWith(`${packageName}/`)) continue;
        const hostKey = hostName + key.slice(packageName.length);
        if (sourceEntries.has(hostKey)) continue;
        sourceEntries.set(hostKey, entry);
        const sideEffects = sourceEntrySideEffects.get(key);
        if (sideEffects !== undefined) {
          sourceEntrySideEffects.set(hostKey, sideEffects);
        }
      }
    }

    outcomes.push({
      specifier,
      outcome: staleDist ? 'stale-dist' : fileCount > 0 ? 'resolved' : 'empty',
      fileCount,
    });
  }

  return {
    entries,
    packageMap,
    sourceEntries,
    sourceEntrySideEffects,
    packageDirs,
    linkedDirs,
    outputDirs,
    dirOwnerSets,
    dirExtensions,
    fileOwners,
    outcomes,
    diagnostics: [...diagnostics, ...noKitFilesDiagnostics(outcomes)],
    kitDescriptors,
    packageInstances,
  };
}

export interface SourceKitDependency {
  name: string;
  root: string;
  installed: boolean;
  dependencies: string[];
}

function dependencyNames(
  manifest: JsonValue | null,
  fields: readonly string[]
): string[] {
  if (!isJsonBlock(manifest)) return [];
  const names = new Set<string>();
  for (const field of fields) {
    const deps = manifest[field];
    if (isJsonBlock(deps))
      for (const name of Object.keys(deps)) names.add(name);
  }
  return [...names];
}

function declaresKitSource(
  engine: Pick<EngineApi, 'declaresKitSource'>,
  pkgRoot: string
): boolean {
  return engine.declaresKitSource(pkgRoot);
}

export function sourceKitDependencies(
  rootDir: string,
  engine: Pick<EngineApi, 'declaresKitSource' | 'locatePackage'>
): SourceKitDependency[] {
  const locatePackage = nativePackageLocator(
    engine,
    declaredWorkspacePackages(rootDir)
  );
  const declared = dependencyNames(readPackageManifest(rootDir), [
    'dependencies',
    'devDependencies',
  ]);
  return declared.flatMap((name) => {
    const pkgRoot = locatePackage(name, rootDir);
    if (pkgRoot === null || !declaresKitSource(engine, pkgRoot)) return [];
    return [
      {
        name,
        root: pkgRoot,
        installed: isInstalledPackage(pkgRoot),
        dependencies: dependencyNames(readPackageManifest(pkgRoot), [
          'dependencies',
        ]),
      },
    ];
  });
}

export async function systemKitDependencies(
  rootDir: string,
  systemPath: string,
  engine: Pick<
    EngineApi,
    'systemMembership' | 'resolveSpecifier' | 'locatePackage'
  >
): Promise<SourceKitDependency[]> {
  const workspaces = declaredWorkspacePackages(rootDir);
  const resolveSpecifier = engine.resolveSpecifier;
  const systemPackageRoot = findPackageRoot(systemPath);
  const kitMembers = new Map<string, string>();
  const members = await extractSystemFilePackages(
    systemPath,
    engine,
    undefined,
    (specifier, importer) =>
      resolveSpecifier(
        specifier,
        findPackageRoot(importer) === systemPackageRoot
          ? rootDir
          : dirname(importer),
        [],
        workspaces,
        undefined
      )?.path ?? null,
    undefined,
    kitMembers
  );
  const locatePackage = nativePackageLocator(engine, workspaces);
  const roots = new Map<string, string>();
  for (const member of members) {
    if (!isPackageSpecifier(member)) continue;
    const name = bareSpecifierPackageName(member);
    const file = kitMembers.get(member);
    const pkgRoot = file ? findPackageRoot(file) : locatePackage(name, rootDir);
    if (pkgRoot !== null && !roots.has(name)) roots.set(name, pkgRoot);
  }
  return [...roots].map(([name, pkgRoot]) => ({
    name,
    root: pkgRoot,
    installed: isInstalledPackage(pkgRoot),
    dependencies: dependencyNames(readPackageManifest(pkgRoot), [
      'dependencies',
    ]),
  }));
}

export function isPackageSpecifier(specifier: string): boolean {
  return /^(?:@[^/\\:]+\/)?[^./\\#\0:][^:]*$/.test(specifier);
}

export function importedKitDiagnostics(
  ...args: Parameters<typeof moduleImports>
): ManifestDiagnostic[] {
  const imports = moduleImports(...args);
  if (imports === null) return [];
  const [, engine, rootDir] = args;
  const importers = new Map<string, string>();
  for (const file of imports.files) {
    if (file.parsePanicked) continue;
    const specifiers = [
      ...file.imports.map((fact) => fact.source),
      ...file.exports.flatMap((fact) =>
        fact.source === null ? [] : [fact.source]
      ),
    ];
    for (const specifier of specifiers) {
      if (!isPackageSpecifier(specifier)) continue;
      const name = bareSpecifierPackageName(specifier);
      if (!imports.kits.has(name) && !importers.has(name)) {
        importers.set(name, file.path);
      }
    }
  }
  const diagnostics: ManifestDiagnostic[] = [];
  for (const [name, path] of importers) {
    const pkgRoot = imports.locatePackage(
      name,
      dirname(resolve(rootDir, path))
    );
    if (pkgRoot && declaresKitSource(engine, pkgRoot)) {
      diagnostics.push({
        file: path,
        component: name,
        kind: 'warn',
        message: `the application imports this kit, but its system is not included in the application's system, so its components are not extracted — include the kit's system in the application's system: createSystem().extend(<the kit's system>)`,
        code: KIT_SYSTEM_NOT_INCLUDED,
        severity: severityFor(KIT_SYSTEM_NOT_INCLUDED),
      });
    }
  }
  return diagnostics;
}

export interface TaggedPackages {
  located: Array<{ name: string; roots: string[] }>;
  kits: Set<string>;
}

export function taggedPackages(
  ...args: Parameters<typeof moduleImports>
): TaggedPackages {
  const [, engine, rootDir, systemKits] = args;
  const located: Array<{ name: string; roots: string[] }> = [];
  const kits = kitPackageNames(systemKits);
  const imports = moduleImports(...args);
  if (imports === null) return { located, kits };
  const tagged = new Set<string>();
  const loaders = new Map<string, Set<string>>();
  const loadsAny = new Set<string>();
  for (const file of imports.files) {
    const dir = dirname(resolve(rootDir, file.path));
    if (file.parsePanicked || file.computedLoad) loadsAny.add(dir);
    for (const fact of [...file.imports, ...(file.namespaceImports ?? [])]) {
      if (!/^[A-Z]/.test(fact.local) || !isPackageSpecifier(fact.source))
        continue;
      tagged.add(bareSpecifierPackageName(fact.source));
    }
    for (const specifier of file.loads ?? []) {
      if (!isPackageSpecifier(specifier)) continue;
      const name = bareSpecifierPackageName(specifier);
      const dirs = loaders.get(name) ?? new Set<string>();
      dirs.add(dir);
      loaders.set(name, dirs);
    }
  }
  for (const name of tagged) {
    if (kits.has(name)) continue;
    const roots: string[] = [];
    const add = (root: string | null): boolean => {
      if (root === null || declaresKitSource(engine, root)) return false;
      if (!roots.includes(root)) roots.push(root);
      return true;
    };
    const judged =
      [...(loaders.get(name) ?? [])].every((dir) =>
        add(imports.locatePackage(name, dir))
      ) &&
      [...loadsAny].every((dir) => {
        const root = imports.locatePackage(name, dir);
        return root === null || add(root);
      });
    if (judged && roots.length > 0) located.push({ name, roots });
  }
  return { located, kits };
}

function kitPackageNames(systemKits: readonly string[]): Set<string> {
  return new Set(
    systemKits
      .filter((specifier) => !isAbsolute(specifier))
      .map(bareSpecifierPackageName)
  );
}

function moduleImports(
  files: ReadonlyArray<{ path: string; source: string; hash: string }>,
  engine: Pick<EngineApi, 'declaresKitSource' | 'locatePackage'>,
  rootDir: string,
  systemKits: readonly string[],
  factsOf: (
    files: ReadonlyArray<{ path: string; source: string; hash: string }>
  ) => ExtractModuleFactsResult
): {
  files: ExtractModuleFacts[];
  kits: Set<string>;
  locatePackage: (name: string, from: string) => string | null;
} | null {
  const parsed = files.filter(({ path }) => isEngineTransformExtension(path));
  if (parsed.length === 0) return null;
  let facts: ExtractModuleFactsResult;
  try {
    facts = factsOf(parsed);
  } catch {
    return null;
  }
  return {
    files: Object.entries(facts.files).map(([path, file]) => ({
      ...file,
      path,
    })),
    kits: kitPackageNames(systemKits),
    locatePackage: nativePackageLocator(
      engine,
      declaredWorkspacePackages(rootDir)
    ),
  };
}

function packageMismatchDiagnostic(
  specifier: string,
  hostEntry: string,
  located: string
): ManifestDiagnostic {
  return {
    file: specifier,
    component: 'kit',
    kind: 'warn',
    message: `the host bundler resolves '${specifier}' to ${hostEntry}, which lies in no package, so discovery reads the installed package at ${located} instead and the bundle may render another module than the one analysed — make the bundler resolve '${specifier}' to a package`,
    code: PACKAGE_MISMATCH,
    severity: severityFor(PACKAGE_MISMATCH),
  };
}

function sourceConditionDiagnostics(
  packageName: string,
  condition: KitSourceCondition | null
): ManifestDiagnostic[] {
  if (condition === null) {
    return [
      {
        file: packageName,
        component: 'kit',
        kind: 'warn',
        message: `declares no "${KIT_SOURCE_CONDITION}" export condition, so discovery guesses its source from src/ — give each public exports entry an "${KIT_SOURCE_CONDITION}" condition naming its original source`,
        code: KIT_WITHOUT_SOURCE_CONDITION,
        severity: severityFor(KIT_WITHOUT_SOURCE_CONDITION),
      },
    ];
  }
  return condition.invalid.map(([subpath, target, why]) => ({
    file: packageName,
    component: 'kit',
    kind: 'warn',
    message: why.includes('percent-escape unsupported')
      ? `exports["${subpath}"].${KIT_SOURCE_CONDITION} names ${target}, which ${why}, so the system loader fails to load that entry`
      : `exports["${subpath}"].${KIT_SOURCE_CONDITION} names ${target}, which ${why}, so that entry is read from its runtime target instead of source`,
    code: INVALID_KIT_SOURCE_CONDITION,
    severity: severityFor(INVALID_KIT_SOURCE_CONDITION),
  }));
}

export interface PackageDirOwners {
  [packageDir: string]: string;
}

export function firstOwners(
  dirOwnerSets: Record<string, string[]>
): PackageDirOwners {
  const owners: PackageDirOwners = {};
  for (const [dir, specifiers] of Object.entries(dirOwnerSets)) {
    if (specifiers.length > 0) owners[dir] = specifiers[0];
  }
  return owners;
}

export function excludeCollectedPackages(
  collected: CollectedExternalPackages,
  rejectedSpecifiers: ReadonlySet<string>,
  rootDir: string
): CollectedExternalPackages {
  if (rejectedSpecifiers.size === 0) return collected;

  const rejectedDirs = Object.entries(collected.dirOwnerSets)
    .filter(([, specs]) => specs.every((s) => rejectedSpecifiers.has(s)))
    .map(([dir]) => dir);
  const underRejectedDir = (absPath: string): boolean =>
    rejectedDirs.some((dir) => isPathWithinRoot(dir, absPath));
  const targetRejected = (specifier: string, absTarget: string): boolean =>
    rejectedSpecifiers.has(specifier) || underRejectedDir(absTarget);

  const packageMap: Record<string, string> = {};
  for (const [specifier, relTarget] of Object.entries(collected.packageMap)) {
    if (targetRejected(specifier, resolve(rootDir, relTarget))) continue;
    packageMap[specifier] = relTarget;
  }
  const sourceEntries = new Map<string, string>();
  const sourceEntrySideEffects = new Map<string, boolean>();
  for (const [specifier, absEntry] of collected.sourceEntries) {
    if (targetRejected(specifier, absEntry)) continue;
    sourceEntries.set(specifier, absEntry);
    const sideEffects = collected.sourceEntrySideEffects.get(specifier);
    if (sideEffects !== undefined) {
      sourceEntrySideEffects.set(specifier, sideEffects);
    }
  }
  const dirOwnerSets: Record<string, string[]> = {};
  for (const [dir, specs] of Object.entries(collected.dirOwnerSets)) {
    const kept = specs.filter((s) => !rejectedSpecifiers.has(s));
    if (kept.length === 0) continue;
    dirOwnerSets[dir] = kept;
  }
  const dirExtensions: Record<string, string[]> = {};
  for (const [dir, exts] of Object.entries(collected.dirExtensions)) {
    if (rejectedDirs.includes(dir)) continue;
    dirExtensions[dir] = exts;
  }
  const fileOwners: Record<string, string> = {};
  for (const [relPath, owner] of Object.entries(collected.fileOwners)) {
    if (rejectedSpecifiers.has(owner)) continue;
    fileOwners[relPath] = owner;
  }

  return {
    entries: collected.entries.filter(
      (entry) => !rejectedSpecifiers.has(collected.fileOwners[entry.path])
    ),
    packageMap,
    sourceEntries,
    sourceEntrySideEffects,
    packageDirs: collected.packageDirs.filter(
      (dir) => !rejectedDirs.includes(dir)
    ),
    linkedDirs: collected.linkedDirs.filter(
      (dir) => !rejectedDirs.includes(dir)
    ),
    outputDirs: collected.outputDirs.filter(
      (dir) => !rejectedDirs.includes(dir)
    ),
    dirOwnerSets,
    dirExtensions,
    fileOwners,
    outcomes: collected.outcomes,
    diagnostics: collected.diagnostics,
    kitDescriptors: collected.kitDescriptors.filter(
      (record) =>
        !rejectedDirs.some((dir) =>
          isPathWithinRoot(resolve(rootDir, record.packageRoot), dir)
        )
    ),
    packageInstances: Object.fromEntries(
      Object.entries(collected.packageInstances).filter(
        ([, root]) => !rejectedDirs.some((dir) => isPathWithinRoot(root, dir))
      )
    ),
  };
}

export function unresolvableIncludesDiagnostic(
  outcomes: ExternalPackageOutcome[],
  importer?: string
): ManifestDiagnostic | null {
  const unresolvable = outcomes
    .filter((record) => record.outcome === 'unresolvable')
    .map((record) =>
      record.reason === undefined
        ? record.specifier
        : `${record.specifier} (${record.reason})`
    );
  if (unresolvable.length === 0) return null;
  return hostFinding(
    UNRESOLVABLE_INCLUDE,
    importer ?? 'includes',
    'includes',
    `unresolvable include specifier(s): ${unresolvable.join(', ')}`
  );
}

export function staleDistIncludesDiagnostic(
  outcomes: ExternalPackageOutcome[],
  importer?: string
): ManifestDiagnostic | null {
  const stale = outcomes
    .filter((record) => record.outcome === 'stale-dist')
    .map((record) => record.specifier);
  if (stale.length === 0) return null;
  return hostFinding(
    STALE_DIST_INCLUDE,
    importer ?? 'includes',
    'includes',
    `stale dist for include specifier(s): ${stale.join(', ')} — dist entry is older than the newest src/ file; rebuild the package(s) before extracting`
  );
}

export interface ModuleRecord {
  imports: readonly ExtractImportFact[];
  exports: readonly ExtractExportFact[];
  unboundCreateSystemCalls?: ReadonlyArray<readonly [number, number]>;
}

export type ModuleParser = (
  source: string,
  path: string
) => ModuleRecord | null;

export function engineModuleParser(
  engine: Pick<EngineApi, 'extractModuleFacts'>
): ModuleParser {
  const extract = engine.extractModuleFacts;
  return (source, path) => {
    try {
      const facts = parseInternalWire<ExtractModuleFactsResult>(
        extract(JSON.stringify([{ path, source }])),
        'module facts'
      ).files[path];
      return facts && !facts.parsePanicked
        ? {
            imports: facts.imports,
            exports: facts.exports,
            unboundCreateSystemCalls: facts.unboundCreateSystemCalls ?? [],
          }
        : null;
    } catch {
      return null;
    }
  };
}

export type PackageResolver = (
  specifier: string,
  importer: string
) => string | null | Promise<string | null>;

async function resolveModuleFile(
  importer: string,
  specifier: string,
  resolvePackage: PackageResolver | undefined,
  extensions: ExtensionOrder | undefined
): Promise<{ file: string } | { why: string; caseMismatch?: true }> {
  const unresolved = { why: `'${specifier}' could not be resolved` };
  if (specifier.startsWith('.')) {
    const probed = probeFile(
      relativeSourceCandidates(importer, specifier, extensions),
      dirname(importer)
    );
    if (probed.kind === 'found') return { file: probed.path };
    return probed.kind === 'case-mismatch'
      ? {
          why: caseMismatchReason(
            `'${specifier}'`,
            probed,
            'spell the import as the file is spelled'
          ),
          caseMismatch: true,
        }
      : unresolved;
  }
  try {
    const file = await resolvePackage?.(specifier, importer);
    return file ? { file: file.split('?')[0] } : unresolved;
  } catch {
    return unresolved;
  }
}

export function unimportedCreateSystemCall(
  systemFilePath: string,
  record: ModuleRecord
): ManifestDiagnostic | null {
  const call = record.unboundCreateSystemCalls?.[0];
  if (!call) return null;
  return {
    file: systemFilePath,
    component: 'createSystem',
    kind: 'warn',
    message: `'createSystem' is called with no import or local binding, so it is not read as a system root: the system loader evaluates this file without auto-imports, where the name is undefined — import createSystem from '@animus-ui/react'`,
    code: UNIMPORTED_CREATE_SYSTEM,
    severity: severityFor(UNIMPORTED_CREATE_SYSTEM),
    line: call[0],
    column: call[1],
  };
}

const MEMBERSHIP_ROUNDS = 256;

type MembershipFinding = { file: string } & (
  | {
      kind: 'unproven';
      local: string;
      line: number;
      column: number;
      what: string | null;
      why: string | null;
      admitted: boolean;
    }
  | { kind: 'unimported'; line: number; column: number }
  | { kind: 'escapes'; line: number; column: number; how: string }
);

interface MembershipAnswer {
  members: Array<{ specifier: string; importer: string }>;
  findings: MembershipFinding[];
  needs: Array<[importer: string, specifier: string]>;
  parsed: boolean;
}

export async function extractSystemFilePackages(
  systemFilePath: string,
  engine: Pick<EngineApi, 'systemMembership'>,
  report?: (diagnostic: ManifestDiagnostic) => void,
  resolvePackage?: PackageResolver,
  extensions?: ExtensionOrder,
  kitMembers?: Map<string, string>
): Promise<string[]> {
  const { systemMembership } = engine;
  const files: Record<string, string> = {};
  try {
    files[systemFilePath] = readFileSync(systemFilePath, 'utf-8');
  } catch {
    return [];
  }
  const resolved: Record<
    string,
    { file?: string; why?: string; caseMismatch?: boolean }
  > = {};
  let answer: MembershipAnswer;
  for (let round = 0; ; round++) {
    answer = parseInternalWire<MembershipAnswer>(
      systemMembership(
        JSON.stringify({ system: systemFilePath, files, resolved })
      ),
      'systemMembership'
    );
    if (answer.needs.length === 0) break;
    for (const [importer, specifier] of answer.needs) {
      const key = `${importer}\0${specifier}`;
      const found =
        round >= MEMBERSHIP_ROUNDS
          ? {
              why: `following '${specifier}' stopped after ${MEMBERSHIP_ROUNDS} re-exports`,
            }
          : await resolveModuleFile(
              importer,
              specifier,
              resolvePackage,
              extensions
            );
      if ('file' in found) {
        resolved[key] = { file: found.file };
        if (!(found.file in files)) {
          try {
            files[found.file] = readFileSync(found.file, 'utf-8');
          } catch {}
        }
      } else {
        resolved[key] = { why: found.why, caseMismatch: found.caseMismatch };
      }
    }
  }
  if (!answer.parsed) return [];

  const reportedUnimported = new Set<string>();
  for (const finding of answer.findings) {
    if (finding.kind === 'unimported') {
      if (reportedUnimported.has(finding.file)) continue;
      reportedUnimported.add(finding.file);
      report?.({
        file: finding.file,
        component: 'createSystem',
        kind: 'warn',
        message: `'createSystem' is called with no import or local binding, so it is not read as a system root: the system loader evaluates this file without auto-imports, where the name is undefined — import createSystem from '@animus-ui/react'`,
        code: UNIMPORTED_CREATE_SYSTEM,
        severity: severityFor(UNIMPORTED_CREATE_SYSTEM),
        line: finding.line,
        column: finding.column,
      });
      continue;
    }
    if (finding.kind === 'escapes') {
      report?.({
        file: finding.file,
        component: 'createSystem',
        kind: 'warn',
        message: `a system builder leaves what discovery follows here (${finding.how}), so a kit extended on it from there is not read as a member and its components are not extracted — extend it in the chain that creates it, or through a variable`,
        code: UNFOLLOWED_SYSTEM_BUILDER,
        severity: severityFor(UNFOLLOWED_SYSTEM_BUILDER),
        line: finding.line,
        column: finding.column,
      });
      continue;
    }
    const shown =
      finding.what !== null
        ? `it is ${finding.what}, so it is not read as a system root`
        : `discovery cannot follow what it is bound to (${finding.why}), so it is ${finding.admitted ? 'still read' : 'not read'} as a system root by its name alone`;
    report?.({
      file: finding.file,
      component: finding.local,
      kind: 'warn',
      message: `'${finding.local}' is not proven to be Animus's createSystem: ${shown} — import createSystem from '@animus-ui/react', directly or through a re-export discovery can follow`,
      code: UNPROVEN_ROOT_BINDING,
      severity: severityFor(UNPROVEN_ROOT_BINDING),
      line: finding.line,
      column: finding.column,
    });
  }

  const systemPackageRoot = findPackageRoot(systemFilePath);
  for (const { specifier, importer } of answer.members) {
    const file = resolved[`${importer}\0${specifier}`]?.file;
    if (
      file !== undefined &&
      !specifier.startsWith('.') &&
      findPackageRoot(importer) !== systemPackageRoot &&
      !kitMembers?.has(specifier)
    ) {
      kitMembers?.set(specifier, file);
    }
  }
  return [
    ...new Set(
      answer.members.map(({ specifier, importer }) =>
        specifier.startsWith('.')
          ? resolve(dirname(importer), specifier)
          : specifier
      )
    ),
  ];
}
