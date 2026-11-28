import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  assembleStylesheet,
  createEngineApi,
  postProcessCss,
  resolveLightningTargets,
} from '../../packages/extract/pipeline/index';

import type { ExtractorEngine } from '../../packages/extract/pipeline/index';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);

export interface FixtureProject {
  path: string;
  source: string;
  theme: {
    scalesJson: string;
    variableMapJson: string;
    contextualVarsJson?: string | null;
  };
  config: { propConfig: string; groupRegistry: string };
}

export function analyzeFixture({
  path,
  source,
  theme,
  config,
}: FixtureProject) {
  let engine: ExtractorEngine | null = null;
  let sentSources: Map<string, string> | null = null;
  let driftWarned = false;
  const engineApi = createEngineApi({
    label: 'browser-fixtures',
    loadNativeEngine: () =>
      require(resolve(ROOT, 'packages', 'extract', 'extractor.js')),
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
  const manifestJson: string = engineApi().analyzeProject({
    filesJson: JSON.stringify([{ path, source }]),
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
  });
  return JSON.parse(manifestJson);
}

export function fixtureStylesheet(
  manifest: { css: string; sheets: { global: string } },
  variableCss: string
): string {
  return postProcessCss(
    assembleStylesheet({
      variableCss,
      globalCss: manifest.sheets.global,
      componentCss: manifest.css,
    }),
    { minify: true, targets: resolveLightningTargets(undefined, ROOT) }
  );
}
