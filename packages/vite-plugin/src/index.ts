import {
  AnimusConfigError,
  assertKnownOptionKeys,
  DUPLICATE_FONT_PRELOAD,
  hostFinding,
  keepsKitSourceEffectsWithin,
  keptDirFeatures,
  literalPattern,
  loweredDirDiagnostic,
  resolveMode,
  sourceKitDependencies,
  splitStylesheet,
  systemKitDependencies,
  sourceIdFilter,
} from '@animus-ui/extract/pipeline';
import { engineFactory } from '@animus-ui/extract/session';
import { resolve } from 'path';
import { mergeConfig } from 'vite';

import { runBuildStart } from './build-start';
import { reportShippedBuilder } from './builder-in-bundle';
import { bundleRemoval } from './bundle-removal';
import { applyResolvedConfig } from './config';
import {
  RESOLVED_CSS_ID,
  RESOLVED_SLICE_IDS,
  sliceStylesheetId,
  VIRTUAL_PREFIX,
} from './constants';
import { PluginContext } from './context';
import { cancelSystemReload, handleHotUpdate } from './hmr';
import {
  buildIndexHtmlTags,
  duplicatedFontPreloads,
  injectHeadTags,
  placeStylesheetSlices,
} from './index-html';
import { quarantinePlugin } from './quarantine-plugin';
import { transformSource } from './transform';
import {
  loadVirtualModule,
  resolveVirtualId,
  stylesheetSource,
} from './virtual-modules';
import { kitWatchNegations } from './watch-ignored';

import type { KitEngine } from './context';
import type {
  AnimusQuarantineOptions,
  ClosedDynamicImport,
  FontPreloadEntry,
  DiagnosticLevels,
  SourceKitDependency,
  StaticCssConfig,
  StylesheetDelivery,
  StylesheetSlice,
} from '@animus-ui/extract/pipeline';
import type { Environment, Plugin, Rolldown, UserConfig } from 'vite';

export { discoverFiles } from '@animus-ui/extract/pipeline';
export type {
  AnimusQuarantineOptions,
  StylesheetDelivery,
} from '@animus-ui/extract/pipeline';
export type {
  FontPreload,
  PreloadedFontFace,
} from '@animus-ui/extract/pipeline';

interface SourceKitConfig {
  optimizeDeps: { exclude: string[]; include: string[] };
  ssr: { noExternal: string[] };
  roots: string[];
}

async function sourceKitConfig(
  rootDir: string,
  systemPath: string,
  engine: KitEngine
): Promise<SourceKitConfig | undefined> {
  const kits = new Map<string, SourceKitDependency>();
  for (const kit of [
    ...sourceKitDependencies(rootDir, engine),
    ...(await systemKitDependencies(rootDir, systemPath, engine)),
  ]) {
    if (kit.installed && !kits.has(kit.name)) kits.set(kit.name, kit);
  }
  if (kits.size === 0) return undefined;
  const names = [...kits.keys()];
  return {
    optimizeDeps: {
      exclude: names,
      include: [...kits.values()].flatMap((kit) =>
        kit.dependencies.map((dependency) => `${kit.name} > ${dependency}`)
      ),
    },
    ssr: { noExternal: names },
    roots: [...kits.values()].map((kit) => kit.root),
  };
}

export interface AnimusExtractOptions {
  system: string;
  systemExport?: string;
  runtimeImport?: string;
  closedDynamicImports?: ClosedDynamicImport[];
  fontPreloads?: FontPreloadEntry[];
  stylesheets?: StylesheetDelivery;
  removeUnbundledComponents?: boolean;
  exclude?: string[];
  extensions?: string[];
  strict?: boolean;
  diagnostics?: DiagnosticLevels;
  verify?: boolean;
  verbose?: boolean | 'trace';
  targets?: string | string[];
  keepDirSelector?: boolean;
  shortClassNames?: { prefix: string };
  propOrderFile?: boolean;
  minify?: boolean;
  mode?: 'development' | 'production';
  prefix?: string;
  prefixContextualVars?: boolean;
  staticCss?: StaticCssConfig;
  layers?: string[];
  appearanceBootstrap?: { code: string; cspHash: string };
  quarantine?: AnimusQuarantineOptions;
}

type AnimusExtractOptionRecord = {
  [Key in keyof AnimusExtractOptions]: AnimusExtractOptions[Key];
};

const VENDOR_CSS = /\.css(?:$|\?)/;

function hookFilters(extensions: Iterable<string>) {
  return {
    resolveId: { id: [/^[^/]/] },
    load: { id: [new RegExp(`^${literalPattern(`\0${VIRTUAL_PREFIX}`)}`)] },
    transform: {
      id: {
        include: [sourceIdFilter(extensions)],
        exclude: [new RegExp(`^${literalPattern(VIRTUAL_PREFIX)}`)],
      },
    },
  };
}

function wantsSourceMap(
  ctx: PluginContext,
  context: { environment?: Environment }
): boolean {
  return !ctx.isProd || Boolean(context.environment?.config.build.sourcemap);
}

function isClient(context: { environment?: Environment }): boolean {
  return (context.environment?.config.consumer ?? 'client') === 'client';
}

function servedBase(base: string): URL {
  const origin = 'https://animus.invalid/';
  if (/^[a-z][a-z\d+.-]*:/i.test(base))
    return new URL(base.replace(/\/?$/, '/'));
  if (base.startsWith('/')) return new URL(base.replace(/\/?$/, '/'), origin);
  return new URL(origin);
}

export function animusExtract(options: AnimusExtractOptions): Plugin {
  const optionRecord: AnimusExtractOptionRecord = options;
  assertKnownOptionKeys(
    optionRecord,
    [
      'verify',
      'appearanceBootstrap',
      'quarantine',
      'removeUnbundledComponents',
    ],
    [
      {
        key: 'root',
        reason:
          'the Vite driver derives its root from the resolved Vite config',
      },
    ],
    {
      onUnknownKey: 'warn',
      warn: (message) => console.warn(`[animus-extract] ${message}`),
    }
  );
  const removes = options.removeUnbundledComponents === true;
  if (removes && options.stylesheets !== 'split') {
    throw new AnimusConfigError(
      "removeUnbundledComponents needs stylesheets: 'split': it removes CSS from the stylesheet's own files, which only a split build emits after its scripts."
    );
  }

  const vendor = options.quarantine
    ? quarantinePlugin(options.quarantine, options.layers)
    : null;
  const ctx = new PluginContext(
    vendor ? { ...options, layers: vendor.order } : options
  );

  async function withVendorHead(
    context: Rolldown.PluginContext,
    sheet: string
  ): Promise<string> {
    const layergate = await vendor?.plugin();
    return layergate
      ? (await layergate.stylesheetHead.call(context, RESOLVED_CSS_ID)) + sheet
      : sheet;
  }

  const filters = hookFilters(ctx.extensionsSet);

  let otherEnvironments: string[] = [];
  let manifests = new Set<string>();

  let slices = new Map<StylesheetSlice, string>();
  let linkedSlices: string[] = [];

  return {
    name: 'animus-extract',
    enforce: 'pre',

    async config(userConfig, env) {
      const layergate = await vendor?.plugin();
      if (layergate) {
        filters.resolveId.id.push(...layergate.resolveId.filter.id);
        filters.load.id.push(...layergate.load.filter.id);
        filters.transform.id.include.push(VENDOR_CSS);
      }
      const vendorConfig = await layergate?.config.call(this, userConfig, env);
      const withVendor = (own: UserConfig) =>
        vendorConfig ? mergeConfig(own, vendorConfig) : own;
      const { mode } = resolveMode(options.mode, () =>
        env.command === 'build' ? 'production' : 'development'
      );
      const define = { __ANIMUS_DEV__: mode === 'development' };
      const keptDir: UserConfig = options.keepDirSelector
        ? {
            css: {
              lightningcss: keptDirFeatures(userConfig.css?.lightningcss),
            },
          }
        : {};
      const root = resolve(userConfig.root ?? process.cwd());
      const kits = await sourceKitConfig(
        root,
        resolve(root, options.system),
        engineFactory()
      );
      if (!kits) return withVendor({ define, ...keptDir });
      const { roots, ...config } = kits;
      const watched =
        env.command === 'serve' && userConfig.server?.watch !== null
          ? { server: { watch: { ignored: kitWatchNegations(roots) } } }
          : {};
      return withVendor({ define, ...config, ...watched, ...keptDir });
    },

    async configureServer(server) {
      await (await vendor?.plugin())?.configureServer.call(this, server);
      ctx.devServer = server;
      ctx.registerSystemWatchPaths();
    },

    async configResolved(config) {
      applyResolvedConfig(ctx, config);
      otherEnvironments = config.builder
        ? Object.keys(config.environments).filter((name) => name !== 'client')
        : [];
      const { manifest, ssrManifest } = config.build;
      manifests = new Set([
        ...(manifest === true
          ? ['.vite/manifest.json']
          : manifest
            ? [manifest]
            : []),
        ...(ssrManifest === true
          ? ['.vite/ssr-manifest.json']
          : ssrManifest
            ? [ssrManifest]
            : []),
      ]);
      (await vendor?.plugin())?.configResolved.call(this, config);
    },

    async buildEnd() {
      (await vendor?.plugin())?.buildEnd.call(this);
      if (!ctx.builds.end(this.environment ?? ctx.builds.single)) return;
      cancelSystemReload(ctx);
      ctx.close();
    },

    async buildStart() {
      if (isClient(this)) {
        ctx.servedDirSelector = false;
        ctx.warnedLoweredDir = false;
      }
      await (await vendor?.plugin())?.buildStart.call(this);
      await ctx.builds.open(this.environment ?? ctx.builds.single);
      await runBuildStart(
        ctx,
        async (specifier, importer) => {
          const resolved = await this.resolve(specifier, importer);
          return resolved?.id ?? null;
        },
        ctx.isProd
          ? (fileName, source) =>
              this.emitFile({ type: 'asset', name: fileName, source })
          : undefined
      );
      if (ctx.splitsStylesheet && isClient(this)) {
        const sheet = await withVendorHead(this, stylesheetSource(ctx));
        const cut = splitStylesheet(sheet);
        slices = new Map(cut.map(({ slice, css }) => [slice, css]));
        linkedSlices = [];
        for (const { slice, css } of cut) {
          if (css === '') continue;
          const id = sliceStylesheetId(slice);
          this.emitFile({ type: 'chunk', id, name: `animus-${slice}` });
          linkedSlices.push(id);
        }
      }
    },

    resolveId: {
      filter: filters.resolveId,
      async handler(id, importer, resolveOptions) {
        const owned = await (
          await vendor?.plugin()
        )?.resolveId.handler.call(this, id, importer, resolveOptions);
        if (owned) return owned;
        const virtual = resolveVirtualId(ctx, id);
        if (virtual !== null || !id.startsWith('.') || importer === undefined) {
          return virtual;
        }
        const importerPath = importer.split('?')[0];
        if (!ctx.inKitSource(importerPath)) return null;
        const resolved = await this.resolve(id, importer, { skipSelf: true });
        if (
          resolved === null ||
          resolved.external ||
          !keepsKitSourceEffectsWithin(
            resolved.id.split('?')[0],
            ctx.inKitSource
          )
        ) {
          return null;
        }
        return { ...resolved, moduleSideEffects: true };
      },
    },

    load: {
      filter: filters.load,
      async handler(id) {
        const layergate = await vendor?.plugin();
        const loaded = await layergate?.load.handler.call(this, id);
        if (loaded) return loaded;
        const slice = RESOLVED_SLICE_IDS.get(id);
        if (slice !== undefined) return slices.get(slice) ?? '';
        const own = loadVirtualModule(ctx, id, this.environment?.name);
        if (id === RESOLVED_CSS_ID && own !== null && !ctx.splitsStylesheet) {
          return withVendorHead(this, own);
        }
        return own;
      },
    },

    transform: {
      filter: filters.transform,
      async handler(code, id) {
        if (vendor && VENDOR_CSS.test(id)) {
          return (await vendor.plugin()).transform.handler.call(this, code, id);
        }
        return transformSource(ctx, code, id, wantsSourceMap(ctx, this));
      },
    },

    generateBundle: {
      order: 'post',
      handler(_output, bundle) {
        const emitAsset = (name: string, source: string) =>
          this.getFileName(this.emitFile({ type: 'asset', name, source }));
        if (linkedSlices.length > 0 && isClient(this)) {
          const removal = removes
            ? bundleRemoval(ctx, bundle, linkedSlices, {
                otherEnvironments,
                manifests,
                emit: (asset) => this.emitFile(asset),
              })
            : null;
          placeStylesheetSlices(
            ctx,
            bundle,
            linkedSlices,
            manifests,
            emitAsset,
            removal ? (file) => removal.replace(file) : undefined
          );
          removal?.finish();
        }
        if (ctx.servedDirSelector && !ctx.warnedLoweredDir && isClient(this)) {
          const sheets = Object.values(bundle).flatMap((file) =>
            file.type === 'asset' && file.fileName.endsWith('.css')
              ? [file.source]
              : []
          );
          if (
            sheets.length > 0 &&
            sheets.every(
              (source) =>
                !Buffer.from(source).toString('utf8').includes(':dir(')
            )
          ) {
            ctx.warnedLoweredDir = true;
            ctx.surfaceDiagnostics([
              loweredDirDiagnostic(
                "Vite's CSS minification",
                'build.cssTarget'
              ),
            ]);
          }
        }
        if (ctx.isProd && isClient(this)) {
          reportShippedBuilder(ctx, bundle, (id) => this.getModuleInfo(id));
        }
        if (!ctx.served?.fontPreloads.length) return;
        for (const file of Object.values(bundle)) {
          if (file.type !== 'asset' || !file.fileName.endsWith('.html')) {
            continue;
          }
          const html = Buffer.from(file.source).toString('utf8');
          if (!html.includes('data-animus-preload')) continue;
          for (const href of duplicatedFontPreloads(
            html,
            new URL(file.fileName, servedBase(ctx.base)).href
          )) {
            ctx.surfaceDiagnostics([
              hostFinding(
                DUPLICATE_FONT_PRELOAD,
                file.fileName,
                href,
                "is preloaded twice: Animus's font preload and another preload tag, written in the page or added by a plugin whose index.html hook runs after Animus's, so the browser may fetch it twice. Remove the other preload; Animus's names the URL the stylesheet's url() loads."
              ),
            ]);
          }
        }
      },
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return injectHeadTags(html, buildIndexHtmlTags(ctx, html));
      },
    },

    async hotUpdate(hmr) {
      const vendorModules = (await vendor?.plugin())?.hotUpdate.call(this, hmr);
      const next = vendorModules ? { ...hmr, modules: vendorModules } : hmr;
      return (
        (await handleHotUpdate(ctx, this.environment, next)) ?? vendorModules
      );
    },
  };
}

export default animusExtract;
