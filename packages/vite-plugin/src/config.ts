import {
  buildPathAliasesJson,
  describeLightningTargets,
  isPathWithinRoot,
  outputExclusions,
  resolveMode,
  viteAssetClassification,
  viteConditions,
  viteExtensionPolicy,
  viteHostExpander,
  viteOutputTargets,
} from '@animus-ui/extract/pipeline';
import { isAbsolute, join, resolve } from 'path';
import { isFileLoadingAllowed } from 'vite';

import { processCopyDir } from './asset-copy-dirs';
import { lightningTargetsFor } from './css';
import { viteCssTargets } from './css-targets';

import type { PluginContext } from './context';
import type { ResolvedConfig } from 'vite';

function viteLightningTargets(config: ResolvedConfig) {
  const transformer = config.css.lightningcss?.targets;
  if (config.css.transformer === 'lightningcss' && transformer) {
    return { targets: transformer, source: "Vite's css.lightningcss.targets" };
  }
  const minification = viteCssTargets(config.build.cssTarget);
  return (
    minification && {
      targets: minification,
      source: "Vite's build.cssTarget",
    }
  );
}

export function applyResolvedConfig(
  ctx: PluginContext,
  config: ResolvedConfig
): void {
  ctx.isProd = config.command === 'build';
  ctx.development = !ctx.isProd || Boolean(config.build.watch);
  ctx.emissionProd =
    resolveMode(ctx.options.mode, () =>
      config.command === 'build' ? 'production' : 'development'
    ).mode === 'production';
  ctx.rootDir = config.root;
  if (!ctx.isProd) {
    const copyDir = resolve(config.cacheDir, 'animus-assets', processCopyDir());
    const served = isFileLoadingAllowed(config, join(copyDir, 'asset'));
    ctx.assetCopyDir = served ? copyDir : null;
    ctx.servesFile = (path) => isFileLoadingAllowed(config, path);
    if (!served) {
      ctx.warn(
        `[animus-extract] asset() copies in ${copyDir} are not served under server.fs; serving the live files instead, so an edited asset keeps its URL`
      );
    }
  }
  const outputs = viteOutputTargets(config);
  ctx.outputExcludes = outputExclusions(config.root, outputs);
  const cacheDir = resolve(config.cacheDir, 'animus');
  const shipped = [config.publicDir, ...outputs.dirs].some(
    (dir) => dir !== '' && isPathWithinRoot(dir, cacheDir)
  );
  ctx.cacheDir = shipped ? undefined : cacheDir;
  ctx.configFiles = config.configFile ? [config.configFile] : [];
  ctx.resolveConditions = viteConditions(
    config.resolve.conditions,
    config.isProduction
  );
  ctx.extensionPolicy = viteExtensionPolicy(config.resolve.extensions);
  ctx.assetClassification = viteAssetClassification(config.assetsInclude);
  ctx.loadExpander = viteHostExpander(config);
  ctx.log(`extension order: ${ctx.extensionPolicy.resolverVersion}`);
  ctx.logger = config.logger;
  ctx.base = config.base ?? '/';
  ctx.renderBuiltUrl = config.experimental.renderBuiltUrl;
  ctx.viteRoot = config.root;
  ctx.serverOrigin = config.server.origin ?? '';
  ctx.publicDir = config.publicDir;

  const { targets, source } = lightningTargetsFor(
    ctx.options.targets,
    ctx.rootDir,
    viteLightningTargets(config)
  );
  ctx.lightning = { targets, features: config.css.lightningcss ?? {} };
  ctx.log(
    `Lightning CSS targets resolved from ${source} (${Object.keys(targets).length} browsers): ${describeLightningTargets(targets)}`
  );

  const pairs: Parameters<typeof buildPathAliasesJson>[0] = [];
  for (const entry of config.resolve.alias) {
    if (entry.find instanceof RegExp) continue;
    if (!isAbsolute(entry.replacement) && !entry.replacement.startsWith('.')) {
      continue;
    }
    pairs.push({
      pattern: entry.find,
      target: entry.replacement,
      kind: 'prefix',
    });
  }
  const built = buildPathAliasesJson(pairs, ctx.rootDir);
  if (built) {
    ctx.pathAliasesJson = built.json;
    ctx.log(`Path aliases forwarded: ${built.count} entries`);
  }
  ctx.createSession();
}
