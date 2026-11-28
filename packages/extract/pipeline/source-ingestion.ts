import { posix } from 'node:path';

import { contentHash } from './content-hash';
import { parseInternalWire } from './internal-wire';
import { SKIPPED_SOURCE_COST } from './manifest-diagnostics';
import { mdxUsageSource, type MdxUsageSourceResult } from './mdx-preprocessor';
import { specifierCandidates } from './native-resolution';
import { adaptedOriginals, hostCandidate } from './probe-evidence';
import {
  adaptSvelteSource,
  type AdaptSvelteSourceResult,
  type SvelteAdapterDiagnostic,
  type SvelteResolverAttribution,
  type SvelteResolverAttributionRequest,
} from './svelte-source-adapter';

import type { EngineApi } from './engine-adapter';
import type { ExtensionOrder } from './native-resolution';
import type { JsonValue } from './tsconfig-paths';

export interface RawSourceEntry {
  path: string;
  source: string;
  hash?: string;
}

type FilesJsonValue =
  | null
  | boolean
  | number
  | string
  | FilesJsonValue[]
  | { [key: string]: FilesJsonValue };

export type SerializedSourceEntry = RawSourceEntry & {
  [key: string]: FilesJsonValue;
};

function isSerializedSourceEntry(
  value: FilesJsonValue
): value is SerializedSourceEntry {
  if (!(value instanceof Object) || Array.isArray(value)) return false;
  return (
    String(value.path) === value.path &&
    String(value.source) === value.source &&
    (value.hash === undefined || String(value.hash) === value.hash)
  );
}

export function parseFilesJson(
  filesJson: string,
  context: string
): SerializedSourceEntry[] {
  const candidate: FilesJsonValue = parseInternalWire(
    filesJson,
    `${context} filesJson`
  );
  if (!Array.isArray(candidate) || !candidate.every(isSerializedSourceEntry)) {
    throw new TypeError(
      `[${context}] analysis files JSON must be an array of {path, source} entries`
    );
  }
  return candidate;
}

export interface OriginalSourceEntry {
  path: string;
  source: string;
  hash: string;
}

export interface AnalysisSourceEntry {
  path: string;
  source: string;
  hash: string;
  synthesizedComponents?: readonly string[];
}

export interface SourceEntryOwnership {
  originalPath: string;
  originalHash: string;
  analysisPaths: string[];
}

export interface ExtractImportFact {
  local: string;
  imported: string;
  source: string;
}

export interface ExtractExportFact {
  exported: string;
  local: string | null;
  source: string | null;
  original: string | null;
}

export type ExtractChainTerminal =
  | 'asElement'
  | 'asPart'
  | 'asComponent'
  | 'asClass';

export interface ExtractChainStageSpan {
  method: string;
  argSpan: [number, number];
  secondArgSpan: [number, number] | null;
}

export interface ExtractChainDescriptor {
  binding: string;
  terminal: ExtractChainTerminal;
  tag: string;
  stages: ExtractChainStageSpan[];
  extractable: boolean;
  bailReason: string | null;
  span: [number, number];
  extendsFrom: string | null;
  followedBuilder?: string;
  forward?: true | string[];
}

export type ExtractSkipReason =
  | 'computed-key'
  | 'call'
  | 'spread'
  | 'reference'
  | 'function'
  | 'template'
  | 'operator'
  | 'accessor'
  | 'selector'
  | 'unsupported'
  | 'captured-transform';

export interface ExtractSkippedProperty {
  property: string;
  reason: string;
  code: ExtractSkipReason;
}

export interface ExtractCapturedTransform {
  key: string;
  source: string;
}

export interface ExtractChainStage {
  method: string;
  value: JsonValue;
  secondValue: JsonValue;
  skipped: ExtractSkippedProperty[];
  captured: ExtractCapturedTransform[];
  evalError: string | null;
}

export interface ExtractChainFact {
  className: string;
  descriptor: ExtractChainDescriptor;
  stages: ExtractChainStage[];
  fatalError: string | null;
}

export interface ExtractModuleChainFact {
  descriptor: ExtractChainDescriptor;
  fatalError?: string | null;
}

export interface ExtractModuleFacts {
  path: string;
  chains: ExtractModuleChainFact[];
  imports: ExtractImportFact[];
  namespaceImports?: ExtractImportFact[];
  loads?: string[];
  computedLoad?: boolean;
  exports: ExtractExportFact[];
  parseDiagnostics: string[];
  parsePanicked?: boolean;
  unboundCreateSystemCalls?: Array<[number, number]>;
  builderReferences?: Array<{ line: number; column: number; name: string }>;
}

export interface ExtractFileFacts extends ExtractModuleFacts {
  chains: ExtractChainFact[];
}

export interface ExtractFactsResult {
  files: Record<string, ExtractFileFacts>;
  parseCount: number;
}

export interface ExtractModuleFactsResult {
  files: Record<string, ExtractModuleFacts>;
  parseCount: number;
}

export interface NativeSourceDiagnostic {
  code: 'SOURCE_NATIVE_PARSE_ERROR';
  message: string;
  originalPath: string;
  analysisPath: string;
}

export function isAdvisorySourceDiagnostic(
  diagnostic: SourceIngestionDiagnostic
): boolean {
  return diagnostic.code === 'SOURCE_NATIVE_PARSE_ERROR';
}

export interface SourceParserDiagnostic {
  code:
    | 'SOURCE_MDX_PARSE_ERROR'
    | 'SOURCE_MDX_STYLE_DECLARATION'
    | 'SOURCE_SVELTE_DEPENDENCY_MISSING';
  message: string;
  originalPath: string;
}

export interface AnalysisPathCollisionDiagnostic {
  code: 'SOURCE_ANALYSIS_PATH_COLLISION';
  message: string;
  originalPath: string;
  analysisPath: string;
  conflictingOriginalPath: string;
}

export interface ResolverIdentityCollisionDiagnostic {
  code: 'SOURCE_RESOLVER_IDENTITY_COLLISION';
  message: string;
  originalPath: string;
  canonicalPath: string;
  conflictingOriginalPath: string;
}

export type SourceIngestionDiagnostic =
  | NativeSourceDiagnostic
  | SourceParserDiagnostic
  | AnalysisPathCollisionDiagnostic
  | ResolverIdentityCollisionDiagnostic
  | SvelteAdapterDiagnostic;

export interface SourceIngestionResult {
  originalEntries: OriginalSourceEntry[];
  analysisEntries: AnalysisSourceEntry[];
  ownership: Record<string, SourceEntryOwnership>;
  diagnostics: SourceIngestionDiagnostic[];
  abortedParses?: AbortedParse[];
  skippedOriginals?: string[];
  openings?: IngestionOpening[];
}

export interface IngestionOpening {
  importer: string;
  specifier: string;
  candidate: string;
  opened: string;
  why: 'case-mismatch' | 'skipped';
  later?: string;
}

export interface AbortedParse {
  originalPath: string;
  hash: string;
  messages: string[];
}

export interface CachedFileFacts {
  hash: string;
  facts: ExtractModuleFacts;
}

export interface CachedMdxSource {
  hash: string;
  result: MdxUsageSourceResult;
}

export interface SourceIngestionOptions {
  extractFacts(filesJson: string): string;
  factsCache?: Map<string, CachedFileFacts>;
  mdxCache?: Map<string, CachedMdxSource>;
  extensions?: ExtensionOrder;
  rootDir?: string;
}

function extension(path: string): string {
  const basename = posix.basename(path);
  const dot = basename.lastIndexOf('.');
  return dot === -1 ? '' : basename.slice(dot).toLowerCase();
}

function canonicalResolverPath(path: string): string {
  return posix.normalize(path.replaceAll('\\', '/'));
}

export function relativeSourceCandidates(
  importerPath: string,
  specifier: string,
  policy?: ExtensionOrder
): string[] {
  if (!specifier.startsWith('.')) return [];
  return specifierCandidates(
    posix.normalize(
      posix.join(posix.dirname(canonicalResolverPath(importerPath)), specifier)
    ),
    { policy }
  );
}

function resolveRelativeSource(
  importerPath: string,
  specifier: string,
  files: ReadonlyMap<string, string>,
  analysed: ReadonlySet<string>,
  opened: (opening: Omit<IngestionOpening, 'importer' | 'specifier'>) => void,
  policy: ExtensionOrder | undefined,
  host:
    | { rootDir: string; adapted: ReadonlyMap<string, readonly string[]> }
    | undefined
): string | null {
  if (host !== undefined && specifier.startsWith('.')) {
    const first = hostCandidate(
      host.rootDir,
      posix.normalize(
        posix.join(
          posix.dirname(canonicalResolverPath(importerPath)),
          specifier
        )
      ),
      analysed,
      policy,
      { adapted: host.adapted }
    );
    if (first !== null) {
      if (first.actual) {
        opened({
          candidate: first.candidate,
          opened: first.actual,
          why: 'case-mismatch',
        });
        return null;
      }
      if (first.reading === 'unanalysed') {
        const candidates = relativeSourceCandidates(
          importerPath,
          specifier,
          policy
        );
        const later = candidates
          .slice(candidates.indexOf(first.candidate) + 1)
          .find((candidate) => files.has(candidate));
        const opening: Omit<IngestionOpening, 'importer' | 'specifier'> = {
          candidate: first.candidate,
          opened: first.candidate,
          why: 'skipped',
        };
        if (later !== undefined) opening.later = later;
        opened(opening);
        return null;
      }
      return first.analysedAs === null
        ? null
        : (files.get(first.analysedAs) ?? null);
    }
  }
  for (const candidate of relativeSourceCandidates(
    importerPath,
    specifier,
    policy
  )) {
    const actualPath = files.get(candidate);
    if (actualPath !== undefined) return actualPath;
  }
  return null;
}

class ResolverExportIndex {
  readonly collisions: ReadonlyArray<{
    canonicalPath: string;
    paths: readonly string[];
  }>;

  private readonly files: ReadonlyMap<string, string>;
  private readonly analysed: ReadonlySet<string>;
  readonly openings = new Map<string, IngestionOpening>();
  private readonly resolverBindings = new Map<string, ReadonlySet<string>>();
  private readonly attributionMemo = new Map<
    string,
    SvelteResolverAttribution
  >();
  private readonly resolveMemo = new Map<string, string | null>();

  constructor(
    private readonly facts: ExtractModuleFactsResult,
    analysisPaths: readonly string[],
    private readonly extensions: ExtensionOrder | undefined,
    private readonly host:
      | { rootDir: string; adapted: ReadonlyMap<string, readonly string[]> }
      | undefined
  ) {
    const pathsByCanonical = new Map<string, string[]>();
    for (const path of analysisPaths) {
      const canonicalPath = canonicalResolverPath(path);
      const paths = pathsByCanonical.get(canonicalPath) ?? [];
      paths.push(path);
      pathsByCanonical.set(canonicalPath, paths);
    }
    this.collisions = [...pathsByCanonical]
      .filter(([, paths]) => paths.length > 1)
      .map(([canonicalPath, paths]) => ({ canonicalPath, paths }));

    const factPathsByCanonical = new Map<string, string[]>();
    for (const path of Object.keys(facts.files)) {
      const canonicalPath = canonicalResolverPath(path);
      const paths = factPathsByCanonical.get(canonicalPath) ?? [];
      paths.push(path);
      factPathsByCanonical.set(canonicalPath, paths);
    }
    const files = new Map<string, string>();
    for (const [canonicalPath, paths] of pathsByCanonical) {
      const factPaths = factPathsByCanonical.get(canonicalPath) ?? [];
      if (paths.length === 1 && factPaths.length === 1) {
        files.set(canonicalPath, factPaths[0]);
      }
    }
    this.files = files;
    this.analysed = new Set(files.keys());

    for (const [path, file] of Object.entries(facts.files)) {
      this.resolverBindings.set(
        path,
        new Set(
          file.chains
            .filter(
              (chain) =>
                chain.descriptor.terminal === 'asClass' &&
                chain.descriptor.extractable &&
                chain.fatalError === null
            )
            .map((chain) => chain.descriptor.binding)
        )
      );
    }
  }

  attribute(
    importerPath: string,
    request: SvelteResolverAttributionRequest
  ): SvelteResolverAttribution {
    const memoKey = `${importerPath}\0${request.source}\0${request.imported}\0${request.access.kind}\0${request.access.importKind}`;
    const memoized = this.attributionMemo.get(memoKey);
    if (memoized !== undefined) return memoized;
    const attribution = this.attributeUncached(importerPath, request);
    this.attributionMemo.set(memoKey, attribution);
    return attribution;
  }

  private attributeUncached(
    importerPath: string,
    request: SvelteResolverAttributionRequest
  ): SvelteResolverAttribution {
    const importedFile = this.resolveSource(importerPath, request.source);
    if (!importedFile) return 'other';

    const binding = this.resolveClassExport(
      importedFile,
      request.imported,
      new Set()
    );
    if (binding === null) return 'other';

    return request.access.kind === 'direct' &&
      request.access.importKind === 'named'
      ? 'resolver'
      : 'unsupported-resolver-form';
  }

  private resolveSource(
    importerPath: string,
    specifier: string
  ): string | null {
    const key = `${importerPath}\0${specifier}`;
    let resolved = this.resolveMemo.get(key);
    if (resolved === undefined) {
      resolved = resolveRelativeSource(
        importerPath,
        specifier,
        this.files,
        this.analysed,
        (opening) =>
          this.openings.set(key, {
            importer: importerPath,
            specifier,
            ...opening,
          }),
        this.extensions,
        this.host
      );
      this.resolveMemo.set(key, resolved);
    }
    return resolved;
  }

  private resolveClassExport(
    path: string,
    exportedName: string,
    seen: Set<string>
  ): string | null {
    const identity = `${path}\0${exportedName}`;
    if (seen.has(identity)) return null;
    seen.add(identity);

    const file = this.facts.files[path];
    const exported = file?.exports.find(
      (candidate) => candidate.exported === exportedName
    );
    if (!file || !exported) return null;

    if (exported.source === null) {
      if (exported.local === null) return null;
      if (this.resolverBindings.get(path)?.has(exported.local)) {
        return exported.local;
      }

      const imported = file.imports.find(
        (candidate) => candidate.local === exported.local
      );
      if (!imported) return null;
      const importedFile = this.resolveSource(path, imported.source);
      return importedFile
        ? this.resolveClassExport(importedFile, imported.imported, seen)
        : null;
    }
    if (exported.original === null) return null;
    const nextFile = this.resolveSource(path, exported.source);
    return nextFile
      ? this.resolveClassExport(nextFile, exported.original, seen)
      : null;
  }
}

export async function ingestSourceEntries(
  rawEntries: readonly RawSourceEntry[],
  options: SourceIngestionOptions
): Promise<SourceIngestionResult> {
  const originalEntries = rawEntries.map((entry) => ({
    ...entry,
    hash: entry.hash ?? contentHash(entry.source),
  }));
  const rawOriginalPaths = new Set(originalEntries.map((entry) => entry.path));
  const analysisEntries: AnalysisSourceEntry[] = [];
  const ownership: Record<string, SourceEntryOwnership> = {};
  const analysisOwner = new Map<string, string>();
  const diagnostics: SourceIngestionDiagnostic[] = [];
  const svelteEntries: OriginalSourceEntry[] = [];

  const addAnalysisEntry = (
    originalPath: string,
    path: string,
    source: string,
    hash?: string,
    synthesizedComponents?: readonly string[]
  ): void => {
    const entry: AnalysisSourceEntry = {
      path,
      source,
      hash: hash ?? contentHash(source),
    };
    if (synthesizedComponents?.length) {
      entry.synthesizedComponents = synthesizedComponents;
    }
    analysisEntries.push(entry);
    ownership[originalPath].analysisPaths.push(path);
    analysisOwner.set(path, originalPath);
  };

  const addAdaptedEntries = (
    originalPath: string,
    entries: ReadonlyArray<{
      path: string;
      source: string;
      synthesizedComponents?: readonly string[];
    }>
  ): void => {
    const pendingPaths = new Set<string>();
    for (const entry of entries) {
      const conflictingOriginalPath = rawOriginalPaths.has(entry.path)
        ? entry.path
        : (analysisOwner.get(entry.path) ??
          (pendingPaths.has(entry.path) ? originalPath : null));
      if (conflictingOriginalPath !== null) {
        diagnostics.push({
          code: 'SOURCE_ANALYSIS_PATH_COLLISION',
          message: `Generated analysis path '${entry.path}' collides with '${conflictingOriginalPath}'. Rename one of the source files so adapted analysis paths remain unique.`,
          originalPath,
          analysisPath: entry.path,
          conflictingOriginalPath,
        });
        return;
      }
      pendingPaths.add(entry.path);
    }

    for (const entry of entries) {
      addAnalysisEntry(
        originalPath,
        entry.path,
        entry.source,
        undefined,
        entry.synthesizedComponents
      );
    }
  };

  for (const original of originalEntries) {
    ownership[original.path] = {
      originalPath: original.path,
      originalHash: original.hash,
      analysisPaths: [],
    };
    const kind = extension(original.path);
    if (kind === '.svelte') {
      svelteEntries.push(original);
      continue;
    }
    if (kind !== '.mdx') {
      addAnalysisEntry(
        original.path,
        original.path,
        original.source,
        original.hash
      );
      continue;
    }

    const cached = options.mdxCache?.get(original.path);
    const result =
      cached?.hash === original.hash
        ? cached.result
        : mdxUsageSource(original.source, original.path);
    options.mdxCache?.set(original.path, { hash: original.hash, result });
    if (result.kind === 'error') {
      diagnostics.push({
        code: 'SOURCE_MDX_PARSE_ERROR',
        message: result.error,
        originalPath: original.path,
      });
      continue;
    }
    addAdaptedEntries(original.path, [
      {
        path: `${original.path}.tsx`,
        source: result.source,
        synthesizedComponents: result.synthesizedComponents,
      },
    ]);
  }

  for (const path of options.mdxCache?.keys() ?? []) {
    if (!rawOriginalPaths.has(path)) options.mdxCache!.delete(path);
  }

  const facts = collectFileFacts(analysisEntries, options);
  const abortedParses: AbortedParse[] = [];
  for (const [analysisPath, file] of Object.entries(facts.files)) {
    const originalPath = analysisOwner.get(analysisPath) ?? analysisPath;
    const references = file.builderReferences ?? [];
    if (
      extension(originalPath) === '.mdx' &&
      (references.length > 0 || file.chains.length > 0)
    ) {
      const named = references.length
        ? references.map(({ line, name }) => `line ${line}: ${name}`)
        : file.chains.map((chain) => chain.descriptor.binding);
      diagnostics.push({
        code: 'SOURCE_MDX_STYLE_DECLARATION',
        message: `references the Animus builder (${named.join('; ')}); MDX is analyzed for the components it renders only. Move the declaration to a .ts or .tsx file and import it.`,
        originalPath,
      });
    }
    for (const message of file.parseDiagnostics) {
      diagnostics.push({
        code: 'SOURCE_NATIVE_PARSE_ERROR',
        message,
        originalPath,
        analysisPath,
      });
    }
    if (file.parsePanicked) {
      abortedParses.push({
        originalPath,
        hash: ownership[originalPath].originalHash,
        messages: file.parseDiagnostics,
      });
    }
  }

  const resolvers = new ResolverExportIndex(
    facts,
    analysisEntries.map((entry) => entry.path),
    options.extensions,
    options.rootDir === undefined
      ? undefined
      : { rootDir: options.rootDir, adapted: adaptedOriginals(ownership) }
  );
  for (const { canonicalPath, paths } of resolvers.collisions) {
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index];
      const conflictingPath = paths[(index + 1) % paths.length];
      diagnostics.push({
        code: 'SOURCE_RESOLVER_IDENTITY_COLLISION',
        message: `Resolver lookup paths '${path}' and '${conflictingPath}' normalize to the same private identity '${canonicalPath}'. Rename one of the source files so resolver identities remain unique.`,
        originalPath: analysisOwner.get(path) ?? path,
        canonicalPath,
        conflictingOriginalPath:
          analysisOwner.get(conflictingPath) ?? conflictingPath,
      });
    }
  }
  for (const original of svelteEntries) {
    const result: AdaptSvelteSourceResult = await adaptSvelteSource(
      original.source,
      original.path,
      {
        attributeResolver: (request) =>
          resolvers.attribute(original.path, request),
      }
    );
    if (result.kind === 'missing-dep') {
      diagnostics.push({
        code: 'SOURCE_SVELTE_DEPENDENCY_MISSING',
        message:
          "Install optional peer dependency 'svelte' to analyze opted-in Svelte source.",
        originalPath: original.path,
      });
      continue;
    }
    if (result.kind === 'error') {
      diagnostics.push(...result.diagnostics);
      continue;
    }
    addAdaptedEntries(original.path, result.entries);
  }

  const result: SourceIngestionResult = {
    originalEntries,
    analysisEntries,
    ownership,
    diagnostics,
  };
  if (abortedParses.length > 0) result.abortedParses = abortedParses;
  if (resolvers.openings.size > 0) {
    result.openings = [...resolvers.openings.values()];
  }
  return result;
}

function collectFileFacts(
  analysisEntries: readonly AnalysisSourceEntry[],
  options: SourceIngestionOptions,
  evict = true
): ExtractModuleFactsResult {
  const cache = options.factsCache;
  if (!cache) {
    return JSON.parse(
      options.extractFacts(JSON.stringify(analysisEntries))
    ) as ExtractModuleFactsResult;
  }
  const pending = analysisEntries.filter(
    (entry) => cache.get(entry.path)?.hash !== entry.hash
  );
  let parseCount = 0;
  if (pending.length > 0) {
    const fresh = JSON.parse(
      options.extractFacts(JSON.stringify(pending))
    ) as ExtractModuleFactsResult;
    parseCount = fresh.parseCount;
    for (const entry of pending) {
      const facts = fresh.files[entry.path];
      if (facts) cache.set(entry.path, { hash: entry.hash, facts });
      else cache.delete(entry.path);
    }
  }
  if (evict) {
    const currentPaths = new Set(analysisEntries.map((entry) => entry.path));
    for (const path of [...cache.keys()]) {
      if (!currentPaths.has(path)) cache.delete(path);
    }
  }
  const files: Record<string, ExtractModuleFacts> = {};
  for (const entry of analysisEntries) {
    const cached = cache.get(entry.path);
    if (cached) files[entry.path] = cached.facts;
  }
  return { files, parseCount };
}

export function withoutInvalidOriginals(
  result: SourceIngestionResult,
  invalidOriginals: ReadonlySet<string>
): SourceIngestionResult {
  if (invalidOriginals.size === 0) return result;
  const ownership = Object.fromEntries(
    Object.entries(result.ownership).filter(
      ([originalPath]) => !invalidOriginals.has(originalPath)
    )
  );
  const analysisPaths = new Set(
    Object.values(ownership).flatMap((owner) => owner.analysisPaths)
  );
  return {
    ...result,
    originalEntries: result.originalEntries.filter(
      (entry) => !invalidOriginals.has(entry.path)
    ),
    analysisEntries: result.analysisEntries.filter((entry) =>
      analysisPaths.has(entry.path)
    ),
    ownership,
    skippedOriginals: [...invalidOriginals].sort(),
  };
}

export interface ExternalFileOwners {
  [sourcePath: string]: string;
}

export function projectExternalFileOwners(
  result: SourceIngestionResult,
  rawOwners: Readonly<ExternalFileOwners>
): ExternalFileOwners {
  const projected: ExternalFileOwners = {};
  for (const owner of Object.values(result.ownership)) {
    const packageOwner = rawOwners[owner.originalPath];
    if (!packageOwner) continue;
    projected[owner.originalPath] = packageOwner;
    for (const analysisPath of owner.analysisPaths) {
      projected[analysisPath] = packageOwner;
    }
  }
  return projected;
}

export interface SourceIngestorHost {
  engineApi(): Pick<EngineApi, 'extractModuleFacts'>;
  prefix: string;
  strict(): boolean;
  warn(message: string): void;
  reportErrors?(): ((message: string) => void) | undefined;
  extensions?(): ExtensionOrder;
  rootDir?(): string;
}

export interface SourceIngestor {
  ingest(entries: readonly RawSourceEntry[]): Promise<SourceIngestionResult>;
  facts(entries: readonly AnalysisSourceEntry[]): ExtractModuleFactsResult;
  surfaceDiagnostics(
    diagnostics: readonly SourceIngestionDiagnostic[]
  ): Set<string>;
  markPublished(result: SourceIngestionResult): void;
}

function sourceLine(
  diagnostic: SourceIngestionDiagnostic,
  advisory: boolean
): string {
  const cost = advisory ? '' : ` (${SKIPPED_SOURCE_COST})`;
  return `${diagnostic.originalPath}: ${diagnostic.message}${cost} [${diagnostic.code}]`;
}

export function createSourceIngestor(host: SourceIngestorHost): SourceIngestor {
  const factsCache = new Map<string, CachedFileFacts>();
  const mdxCache = new Map<string, CachedMdxSource>();
  const warnedByOriginal = new Map<string, Set<string>>();
  const extractFacts = (): ((filesJson: string) => string) =>
    host.engineApi().extractModuleFacts;
  return {
    async ingest(entries) {
      return ingestSourceEntries(entries, {
        extractFacts: extractFacts(),
        factsCache,
        mdxCache,
        extensions: host.extensions?.(),
        rootDir: host.rootDir?.(),
      });
    },
    facts(entries) {
      return collectFileFacts(
        entries,
        { extractFacts: extractFacts(), factsCache },
        false
      );
    },
    surfaceDiagnostics(diagnostics) {
      const fatal = diagnostics.filter(
        (diagnostic) => !isAdvisorySourceDiagnostic(diagnostic)
      );
      const invalidOriginals = new Set(
        fatal.map((diagnostic) => diagnostic.originalPath)
      );
      if (diagnostics.length === 0) return invalidOriginals;
      const reportError = host.strict() ? host.reportErrors?.() : undefined;
      const errorLine = (diagnostic: SourceIngestionDiagnostic) =>
        `[animus] ✖ ${sourceLine(diagnostic, false)}`;
      if (host.strict() && fatal.length > 0 && !reportError) {
        throw new Error(fatal.map(errorLine).join('\n'));
      }
      for (const diagnostic of diagnostics) {
        const advisory = isAdvisorySourceDiagnostic(diagnostic);
        const line = sourceLine(diagnostic, advisory);
        let warned = warnedByOriginal.get(diagnostic.originalPath);
        if (!warned) {
          warned = new Set();
          warnedByOriginal.set(diagnostic.originalPath, warned);
        }
        if (warned.has(line)) continue;
        warned.add(line);
        if (reportError && !advisory) reportError(errorLine(diagnostic));
        else host.warn(`⚠ ${line}`);
      }
      return invalidOriginals;
    },
    markPublished(result) {
      for (const originalPath of Object.keys(result.ownership)) {
        warnedByOriginal.delete(originalPath);
      }
    },
  };
}
