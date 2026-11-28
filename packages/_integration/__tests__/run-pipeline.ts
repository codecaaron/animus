import {
  applyUnitFallback,
  createEngineApi,
} from '@animus-ui/extract/pipeline';
import { posix } from 'path';

import { config, theme } from '../fixtures/setup';

import type {
  AnalyzeProjectInputs,
  ProjectManifest,
  ExtractorEngine,
} from '@animus-ui/extract/pipeline';
import type { KeyframeFrameMap } from '@animus-ui/react';

interface KeyframesCollectionEntry {
  name: string;
  frames: KeyframeFrameMap;
}

export type KeyframesBlocks = {
  [exportName: string]: { [keyName: string]: KeyframesCollectionEntry };
};

const native = require('../../extract/extractor.js');

let engine: ExtractorEngine | null = null;
let sentSources: Map<string, string> | null = null;
let driftWarned = false;

const engineApi = createEngineApi({
  label: 'animus-integration',
  loadNativeEngine: () => native,
  store: {
    getEngine: () => engine,
    setEngine: (next) => {
      engine = next;
    },
    getSentSources: () => sentSources,
    setSentSources: (next) => {
      sentSources = next;
    },
    getDriftWarned: () => driftWarned,
    setDriftWarned: (value) => {
      driftWarned = value;
    },
  },
});

function fixtureInputs(filesJson: string): AnalyzeProjectInputs {
  return {
    filesJson,
    scalesJson: theme.scalesJson,
    variableMapJson: theme.variableMapJson,
    contextualVarsJson: theme.contextualVarsJson || null,
    propConfigJson: config.propConfig,
    groupRegistryJson: config.groupRegistry,
    packageResolutionJson: '{}',
    devMode: false,
    emitterConfigJson: null,
    selectorAliasesJson: null,
    globalStyleBlocksJson: null,
    pathAliasesJson: null,
    keyframesJson: null,
    staticCssJson: null,
    conditionAliasesJson: null,
    externalDirsJson: null,
    transformSourcesJson: null,
  };
}

function systemModulesOf(filesJson: string): string[] {
  const files = JSON.parse(filesJson) as { path: string; source: string }[];
  const modules = new Set<string>();
  for (const file of files) {
    for (const [, specifier] of file.source.matchAll(
      /from ['"](\.{1,2}\/[^'"]*(?:setup|test-system))['"]/g
    )) {
      const base = posix.normalize(
        posix.join(posix.dirname(file.path), specifier!)
      );
      modules.add(`${base}.ts`);
    }
  }
  return [...modules];
}

function withSystemModules(
  filesJson: string,
  analysisContextJson: string | undefined
): string | undefined {
  const declared = systemModulesOf(filesJson);
  if (declared.length === 0) return analysisContextJson;
  const context = (
    analysisContextJson ? JSON.parse(analysisContextJson) : {}
  ) as { systemModules?: string[] };
  context.systemModules = [
    ...new Set([...(context.systemModules ?? []), ...declared]),
  ];
  return JSON.stringify(context);
}

export function analyzeProject(
  filesJson: string,
  overrides: Partial<AnalyzeProjectInputs> = {}
): string {
  return engineApi().analyzeProject({
    ...fixtureInputs(filesJson),
    ...overrides,
    analysisContextJson: withSystemModules(
      filesJson,
      overrides.analysisContextJson
    ),
  });
}

export function analyzeProjectFull(
  filesJson: string,
  overrides: Partial<AnalyzeProjectInputs> = {}
): string {
  const hostManifestJson = analyzeProject(filesJson, overrides);
  return engineApi().fullManifestJson?.() ?? hostManifestJson;
}

export function transformFile(
  path: string,
  source: string,
  sourceMapSource?: string
) {
  return engineApi().transformFile(source, path, '', sourceMapSource);
}

export function inlineTables(manifest: ProjectManifest, code: string): string {
  const tables = manifest.runtime_tables;
  const shared = code
    .replace(/\bsystemPropNames_([0-9a-f]{8})\b/g, (reference, key: string) => {
      const list = manifest.prop_name_lists?.[key];
      if (list === undefined)
        throw new Error(`no shared list for ${reference}`);
      return list;
    })
    .replace(
      /:supersededBy\b/g,
      `:${JSON.stringify(manifest.superseded_by ?? {})}`
    );
  return shared.replace(
    /animusTables\.(scaleValues|keywords|declarationScaleValues)\[("(?:[^"\\]|\\.)*")\]/g,
    (reference, table: string, literal: string) => {
      const key = String(JSON.parse(literal));
      const value =
        table === 'scaleValues'
          ? tables?.scaleValues[key]
          : table === 'keywords'
            ? tables?.keywords[key]
            : tables?.declarationScaleValues[key];
      if (value === undefined)
        throw new Error(`no shared table for ${reference}`);
      return JSON.stringify(value);
    }
  );
}

export function clearAnalysisCache(): void {
  engineApi().clearAnalysisCache();
}

export function runPipeline(
  fileEntries: Array<{ path: string; source: string }>,
  options: { devMode?: boolean; inputs?: Partial<AnalyzeProjectInputs> } = {}
) {
  const manifestJson = analyzeProjectFull(JSON.stringify(fileEntries), {
    devMode: options.devMode ?? false,
    selectorAliasesJson: config.selectorAliases,
    ...options.inputs,
  });

  const manifest = JSON.parse(manifestJson);
  const css = applyUnitFallback(manifest.css || '');

  return { manifest, css };
}
