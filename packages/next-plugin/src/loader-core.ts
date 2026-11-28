import {
  contentHash,
  droppedExtensionMessage,
  servedFiles,
} from '@animus-ui/extract/pipeline';
import { ANIMUS_CSS_MODULE_ID } from '@animus-ui/extract/session';

import type {
  EngineApi,
  ProjectManifest,
  PublishedManifest,
  ServedFiles,
} from '@animus-ui/extract/pipeline';

export interface LoaderPolicyOptions {
  development?: boolean;
  cssImportTarget?: string;
  build?: string;
  root?: string;
}

export interface LoaderContextBase<
  O extends LoaderPolicyOptions = LoaderPolicyOptions,
> {
  resourcePath: string;
  rootContext: string;
  getOptions: () => O;
  addDependency?: (file: string) => void;
}

const CSS_IMPORT_RE =
  /import\s+['"](?:[^'"]*\.animus\/styles\.css|virtual:animus\/styles\.css)['"];\n?/g;

const CSS_IMPORT_STATEMENT = `import '${ANIMUS_CSS_MODULE_ID}';\n`;

const ROOT_ENTRY_RE = /^(src\/)?(?:app\/layout|pages\/_app)\.[tj]sx?$/;

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isCssImportTarget(
  filename: string,
  cssImportTarget: string | undefined
): boolean {
  const normalized = normalizePath(filename);
  if (cssImportTarget) {
    return normalized === normalizePath(cssImportTarget);
  }
  return ROOT_ENTRY_RE.test(normalized);
}

type ExtensionProvenance = Pick<ProjectManifest, 'components' | 'files'>;

let ancestry: { json: string; byFile: Map<string, string[]> } | null = null;

function indexAncestry(manifestJson: string): Map<string, string[]> {
  const { components = {}, files = {} } = JSON.parse(
    manifestJson
  ) as Partial<ExtensionProvenance>;
  const byFile = new Map<string, string[]>();
  for (const [filename, ids] of Object.entries(files)) {
    const ancestors = new Set<string>();
    const queue = [...ids];
    const seen = new Set(queue);
    for (let i = 0; i < queue.length; i++) {
      const parentId = components[queue[i]]?.extends_from;
      if (!parentId || seen.has(parentId)) continue;
      seen.add(parentId);
      queue.push(parentId);
      const parentFile = components[parentId]?.file;
      if (parentFile && parentFile !== filename) ancestors.add(parentFile);
    }
    if (ancestors.size > 0) byFile.set(filename, [...ancestors].sort());
  }
  return byFile;
}

export function extendedFiles(
  manifestJson: string,
  filename: string
): readonly string[] {
  if (ancestry?.json !== manifestJson) {
    ancestry = { json: manifestJson, byFile: indexAncestry(manifestJson) };
  }
  return ancestry.byFile.get(filename) ?? [];
}

export function extensionLineage(
  files: readonly string[],
  analyzedHashes: ReadonlyMap<string, string> | null | undefined
): string {
  if (files.length === 0) return '';
  const lineage = files
    .map((file) => `${file}\0${analyzedHashes?.get(file) ?? ''}`)
    .join('\0');
  return `\nvoid "animus-lineage:${contentHash(lineage)}";\n`;
}

let parsedManifest: { json: string; served: ServedFiles } | null = null;

function manifestServedFiles(manifestJson: string): ServedFiles {
  if (parsedManifest?.json !== manifestJson) {
    parsedManifest = {
      json: manifestJson,
      served: servedFiles(JSON.parse(manifestJson) as PublishedManifest),
    };
  }
  return parsedManifest.served;
}

export function transformWithManifest(args: {
  source: string;
  filename: string;
  manifestJson: string;
  engineApi: () => Pick<EngineApi, 'transformFile'>;
  opts: LoaderPolicyOptions;
}): string {
  const { source, filename, manifestJson, engineApi, opts } = args;
  const isRootEntry = isCssImportTarget(filename, opts.cssImportTarget);

  try {
    const { transformFile } = engineApi();

    const result = transformFile(source, filename, manifestJson);
    const served = manifestServedFiles(manifestJson);
    const drop = served.dropped.get(filename);
    if (drop !== undefined) throw new Error(droppedExtensionMessage(drop));
    if (!result.hasComponents && served.listed.has(filename)) {
      throw new Error(
        `the analysis extracted components from ${filename}, but its ` +
          `transform found none`
      );
    }

    let code = result.hasComponents || result.annotated ? result.code : source;

    code = code.replace(CSS_IMPORT_RE, '');

    if (isRootEntry && !code.includes(ANIMUS_CSS_MODULE_ID)) {
      if (code.startsWith("'use client'") || code.startsWith('"use client"')) {
        const nl = code.indexOf('\n');
        if (nl === -1) {
          code = `${code}\n${CSS_IMPORT_STATEMENT}`;
        } else {
          code = `${code.slice(0, nl + 1)}${CSS_IMPORT_STATEMENT}${code.slice(nl + 1)}`;
        }
      } else {
        code = `${CSS_IMPORT_STATEMENT}${code}`;
      }
    }

    return code;
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(
      `[animus-extract] Transform failed for ${filename}: ${msg}`,
      { cause: e }
    );
  }
}
