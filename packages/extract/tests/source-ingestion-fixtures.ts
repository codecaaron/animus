import { join } from 'path';

import {
  parseFilesJson,
  type ExtractFactsResult,
  type SourceIngestionOptions,
} from '../pipeline/source-ingestion';
import { fakeEngineApi } from './native-functions';

import type { EngineApi } from '../pipeline/engine-adapter';

type FactFile = ExtractFactsResult['files'][string];

function systemImportFacts(source: string): FactFile['imports'] {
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

function emptyFacts(path: string): FactFile {
  return {
    path,
    chains: [],
    imports: [],
    exports: [],
    parseDiagnostics: [],
  };
}

function factsExtractor(
  overrides: Record<string, FactFile>
): SourceIngestionOptions['extractFacts'] {
  return (filesJson) => {
    const entries = parseFilesJson(filesJson, 'extractFacts test double');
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

export function systemFactsEngine(
  app: string,
  systemSource: string,
  analyzeProject: EngineApi['analyzeProject']
): () => EngineApi {
  const systemPath = join(app, 'src', 'system.ts');
  return () => ({
    ...fakeEngineApi(),
    loadSystemModule: () => ({
      propConfig: '{}',
      groupRegistry: '{}',
      scalesJson: '{}',
      variableMapJson: '{}',
      variableCss: '',
      contextualVarsJson: '',
      dependencies: [],
    }),
    extractModuleFacts: factsExtractor({
      [systemPath]: {
        ...emptyFacts(systemPath),
        imports: systemImportFacts(systemSource),
      },
    }),
    analyzeProject,
  });
}
