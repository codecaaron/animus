import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from 'node:path';
import {
  createIdResolver,
  isCSSRequest,
  isFileLoadingAllowed,
  normalizePath,
  searchForWorkspaceRoot,
} from 'vite';

import { compileUnit } from './compile';
import {
  fileOf,
  formatDiagnostic,
  ownership,
  real,
  resolveEach,
  Units,
} from './host';
import { resolvePlan } from './plan';
import { readSheet } from './sheet';

import type { CompiledUnit, CompileOptions } from './compile';
import type { LayergateOptions } from './plan';
import type { FSWatcher } from 'node:fs';
import type {
  EnvironmentModuleNode,
  Plugin,
  Rolldown,
  ViteDevServer,
} from 'vite';

export type { LayergateOptions } from './plan';

export interface LayergateViteOptions extends LayergateOptions {
  declaredBy?: string;
}

const OWNED = '?layergate';
const ENTRY_ID = 'virtual:layergate';
const RESOLVED_ENTRY = `\0${ENTRY_ID}.css`;
const PROXY = '\0layergate-proxy:';
const proxyId = (file: string) => `${PROXY}${encodeURIComponent(file)}.js`;
const proxiedFile = (id: string) =>
  decodeURIComponent(id.slice(PROXY.length, -'.js'.length));

const PLAIN_CSS = /\.css$/;
const MODULE_CSS = /\.module\.css$/;
const PLAIN_CSS_SOURCE = /^[^?]*\.css$/;
const CSS_REQUEST = /^[^?]*\.css(?:\?|$)/;
const MODULE_CSS_REQUEST = /^[^?]*\.module\.css(?:\?|$)/;

const literal = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\0/g, '\\x00');
const exactly = (id: string) => new RegExp(`^${literal(id)}$`);
const startingWith = (prefix: string) => new RegExp(`^${literal(prefix)}`);
const endingWith = (suffix: string) => new RegExp(`${literal(suffix)}$`);

export const layergateFilters = {
  resolveId: {
    id: [
      exactly(ENTRY_ID),
      endingWith(OWNED),
      startingWith(PROXY),
      PLAIN_CSS_SOURCE,
    ],
  },
  load: {
    id: [exactly(RESOLVED_ENTRY), startingWith(PROXY), endingWith(OWNED)],
  },
  transform: {
    id: {
      include: [CSS_REQUEST],
      exclude: [MODULE_CSS_REQUEST, startingWith('\0')],
    },
  },
};

function plainCssFile(id: string): string | null {
  if (!CSS_REQUEST.test(id) || MODULE_CSS_REQUEST.test(id)) return null;
  const at = id.indexOf('?');
  const path = at === -1 ? id : id.slice(0, at);
  const params = at === -1 ? [] : id.slice(at + 1).split('&');
  return params.every((param) => param === 'direct' || /^[tv]=/.test(param))
    ? path
    : null;
}

const outside = (root: string, file: string) => {
  const path = relative(root, file);
  return path.startsWith('..') || isAbsolute(path);
};

export function layergate(options: LayergateViteOptions = {}) {
  const plan = resolvePlan(options);
  const declaredBy = options.declaredBy ?? ENTRY_ID;
  let root = process.cwd();
  const owner = ownership(plan);
  const { owns, owning } = owner;
  let resolveCss: ReturnType<typeof createIdResolver> | undefined;
  let optedOut = new Set<string>();
  const units = new Units();
  const heads = new Map<string, string>();
  let server: ViteDevServer | undefined;

  const directories = new Map<
    string,
    { watcher: FSWatcher; files: Set<string> }
  >();
  const unwatch = (file: string) => {
    const dir = dirname(file);
    const watched = directories.get(dir);
    watched?.files.delete(file);
    if (watched?.files.size === 0) {
      watched.watcher.close();
      directories.delete(dir);
    }
  };
  const watchInstalled = (file: string) => {
    if (!server || !file.includes('/node_modules/')) return;
    const dir = dirname(file);
    const watched = directories.get(dir);
    if (watched) {
      watched.files.add(file);
      return;
    }
    try {
      const files = new Set([file]);
      const watcher = watch(dir, (_event, name) => {
        const changed = name ? `${dir}/${basename(name)}` : null;
        if (changed && files.has(changed))
          server?.watcher.emit('change', changed);
      });
      directories.set(dir, { watcher, files });
    } catch {}
  };

  const reconcile = (id: string, files: readonly string[]) => {
    for (const file of units.record(id, files)) unwatch(file);
    for (const file of files) watchInstalled(file);
  };

  const rootUrl = (target: string) => {
    if (!outside(real(root), target))
      return `/${normalizePath(relative(real(root), target))}`;
    if (server && !isFileLoadingAllowed(server.config, normalizePath(target))) {
      server.config.server.fs.allow.push(normalizePath(dirname(target)));
    }
    return `/@fs${normalizePath(target)}`;
  };

  const resolveImport = async (
    context: Rolldown.PluginContext,
    specifier: string,
    importer: string
  ) => {
    const resolved = await resolveCss?.(
      context.environment,
      specifier,
      importer
    );
    return resolved && PLAIN_CSS.test(fileOf(resolved))
      ? fileOf(resolved)
      : null;
  };

  const finish = (
    context: Rolldown.PluginContext,
    roots: readonly string[],
    extra: Partial<CompileOptions> = {}
  ) =>
    compileUnit(roots, {
      layer: plan.layer,
      order: plan.order,
      base: root,
      resolve: (specifier, from) => resolveImport(context, specifier, from),
      read: (file) => readFile(file, 'utf8'),
      quarantined: (file) => !optedOut.has(file),
      owns,
      cache: units.parsed,
      ...extra,
    });

  const publish = (
    context: Rolldown.PluginContext,
    id: string,
    unit: CompiledUnit
  ) => {
    for (const file of unit.files) context.addWatchFile(file);
    reconcile(id, unit.files);
    for (const diagnostic of unit.diagnostics) {
      const message = formatDiagnostic(diagnostic);
      if (diagnostic.severity === 'error') context.error(message);
      else if (diagnostic.severity === 'warning') context.warn(message);
      else context.info(message);
    }
  };

  const head = async (context: Rolldown.PluginContext, id: string) => {
    if (owner.declared.length === 0) return '';
    const kept = heads.get(id);
    if (kept !== undefined) return kept;
    const unit = await finish(context, owner.declared, {
      url: rootUrl,
      map: false,
    });
    publish(context, id, unit);
    heads.set(id, unit.css);
    return unit.css;
  };

  const plugin = {
    name: 'layergate',
    enforce: 'pre',

    config(userConfig, env) {
      if (env.command !== 'serve') return;
      const base = resolve(userConfig.root ?? process.cwd());
      const require = createRequire(join(base, 'package.json'));
      const dirs: string[] = [];
      for (const specifier of plan.sheets) {
        let file: string;
        try {
          file = real(
            specifier.startsWith('.') || isAbsolute(specifier)
              ? resolve(base, specifier)
              : require.resolve(specifier)
          );
        } catch {
          continue;
        }
        if (outside(real(base), file)) dirs.push(dirname(file));
      }
      if (dirs.length === 0) return;
      const allow = userConfig.server?.fs?.allow
        ? dirs
        : [searchForWorkspaceRoot(base), ...dirs];
      return { server: { fs: { allow } } };
    },

    configResolved(config) {
      root = config.root;
      owner.reset(root, []);
      resolveCss = createIdResolver(config, {
        extensions: ['.css'],
        mainFields: ['style'],
        conditions: ['style', 'development|production'],
        tryIndex: false,
        preferRelative: true,
      });
    },

    configureServer(devServer) {
      server = devServer;
    },

    buildEnd() {
      for (const { watcher } of directories.values()) watcher.close();
      directories.clear();
    },

    async buildStart() {
      const importer = join(root, 'index.html');
      const resolveOne = async (specifier: string) => {
        const resolved = await this.resolve(specifier, importer, {
          skipSelf: true,
        });
        return resolved && !resolved.external ? fileOf(resolved.id) : null;
      };
      const declared = await resolveEach(
        plan.sheets,
        'sheets',
        root,
        resolveOne
      );
      owner.reset(root, declared);
      const cssModule = declared.find((file) => MODULE_CSS.test(file));
      if (cssModule)
        this.error(
          `[layergate] sheets: ${cssModule} is a CSS Module; layergate does not own CSS Modules yet`
        );
      optedOut = new Set(
        await resolveEach(plan.optOut, 'optOut', root, resolveOne)
      );
      heads.clear();
    },

    resolveId: {
      filter: layergateFilters.resolveId,
      async handler(source, importer, resolveOptions) {
        if (source === ENTRY_ID) return RESOLVED_ENTRY;
        if (source.endsWith(OWNED) || source.startsWith(PROXY)) return source;
        if (!owning()) return null;
        if (!importer || importer.startsWith('\0') || isCSSRequest(importer))
          return null;
        if (!PLAIN_CSS_SOURCE.test(source)) return null;
        const resolved = await this.resolve(source, importer, {
          ...resolveOptions,
          skipSelf: true,
        });
        if (!resolved || resolved.external) return null;
        const file = fileOf(resolved.id);
        if (!PLAIN_CSS.test(file) || MODULE_CSS.test(file)) return null;
        return owns(file) ? proxyId(file) : null;
      },
    },

    load: {
      filter: layergateFilters.load,
      async handler(id) {
        if (id === RESOLVED_ENTRY) return head(this, id);
        if (id.startsWith(PROXY)) {
          const file = proxiedFile(id);
          const requests = owner.declared.includes(file)
            ? [declaredBy]
            : [declaredBy, file + OWNED];
          return requests
            .map((request) => `import ${JSON.stringify(request)};`)
            .join('\n');
        }
        if (!id.endsWith(OWNED)) return null;
        const unit = await finish(this, [id.slice(0, -OWNED.length)]);
        publish(this, id, unit);
        return { code: unit.css, map: unit.map };
      },
    },

    transform: {
      filter: layergateFilters.transform,
      async handler(code, id) {
        if (!owning() || id.startsWith('\0')) return null;
        const requested = plainCssFile(id);
        if (!requested) return null;
        const file = real(requested);
        const { imports } = readSheet(code);
        if (!owns(file) && imports.length === 0) return null;
        const reached = await units.reaches(file, imports, {
          resolve: (specifier, from) => resolveImport(this, specifier, from),
          read: (path) => readFile(path, 'utf8'),
          owns,
        });
        if (!reached) return null;
        units.parsed.delete(file);
        const unit = await finish(this, [file], {
          read: (path) => (path === file ? code : readFile(path, 'utf8')),
        });
        publish(this, id, unit);
        return { code: unit.css, map: unit.map };
      },
    },

    hotUpdate({ file, modules }) {
      const stale = units.changed(normalizePath(file));
      if (stale.size === 0) return;
      const graph = this.environment.moduleGraph;
      const affected: EnvironmentModuleNode[] = [];
      for (const id of stale) {
        heads.delete(id);
        const node = graph.getModuleById(id);
        if (!node) continue;
        graph.invalidateModule(node);
        affected.push(node);
      }
      return [...modules, ...affected];
    },
  } satisfies Plugin;

  return Object.assign(plugin, {
    stylesheetHead(this: Rolldown.PluginContext, id: string): Promise<string> {
      return head(this, id);
    },
  });
}

export type LayergatePlugin = ReturnType<typeof layergate>;

export default layergate;
