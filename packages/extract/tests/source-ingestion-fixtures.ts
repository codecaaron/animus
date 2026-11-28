import {
  parseFilesJson,
  type ExtractFactsResult,
  type SourceIngestionOptions,
} from '../pipeline/source-ingestion';

export type FactFile = ExtractFactsResult['files'][string];

export function systemImportFacts(source: string): FactFile['imports'] {
  const imports: FactFile['imports'] = [];
  for (const [, named, local, specifier] of source.matchAll(
    /import\s+(?:\{([^}]*)\}|([A-Za-z_$][\w$]*))\s+from\s+['"]([^'"]+)['"]/g
  )) {
    if (local) {
      imports.push({ local, imported: 'default', source: specifier });
      continue;
    }
    for (const part of named.split(',')) {
      const [imported, alias] = part.trim().split(/\s+as\s+/);
      if (imported) {
        imports.push({ local: alias ?? imported, imported, source: specifier });
      }
    }
  }
  return imports;
}

export function emptyFacts(path: string): FactFile {
  return {
    path,
    chains: [],
    imports: [],
    exports: [],
    parseDiagnostics: [],
  };
}

export function abortedFacts(path: string): FactFile {
  return {
    ...emptyFacts(path),
    parseDiagnostics: ['Unexpected token'],
    parsePanicked: true,
  };
}

export function parserStoppingAt(
  marker: string
): (filesJson: string) => string {
  return (filesJson) => {
    const entries = parseFilesJson(filesJson, 'parserStoppingAt test double');
    return JSON.stringify({
      files: Object.fromEntries(
        entries.map(({ path, source }) => [
          path,
          source.includes(marker) ? abortedFacts(path) : emptyFacts(path),
        ])
      ),
      parseCount: entries.length,
    } satisfies ExtractFactsResult);
  };
}

export function factsExtractor(
  overrides: Record<string, FactFile>,
  calls: Array<Array<{ path: string; source: string; hash?: string }>> = []
): SourceIngestionOptions['extractFacts'] {
  return (filesJson) => {
    const entries = parseFilesJson(filesJson, 'extractFacts test double');
    calls.push(entries);
    return JSON.stringify({
      files: Object.fromEntries(
        entries.map((entry) => [
          entry.path,
          overrides[entry.path] ?? emptyFacts(entry.path),
        ])
      ),
      parseCount: entries.length,
    } satisfies ExtractFactsResult);
  };
}
