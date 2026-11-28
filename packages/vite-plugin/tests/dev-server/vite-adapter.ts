import { readFileSync } from 'fs';
import { createServer as createNetServer } from 'net';
import { join } from 'path';
import { createServer } from 'vite-plus';

import { animusExtract } from '../../src/index';

import type { AnimusExtractOptions } from '../../src/index';
import type { DevArtifacts, DevServerAdapter } from './scenario';
import type { AddressInfo } from 'net';
import type { Logger, ViteDevServer } from 'vite-plus';

interface ViteDevLaneConfig {
  root: string;
  configFile: false;
  customLogger: Logger;
  optimizeDeps: { noDiscovery: true; include: never[] };
  server: { middlewareMode: true; hmr: { port: number } };
  plugins: ReturnType<typeof animusExtract>[];
}

type StartViteDevLane = (config: ViteDevLaneConfig) => Promise<ViteDevServer>;

const STATIC_MODULE_ID = '\0virtual:animus/styles.css';
const COMPONENT_MODULE_ID = '\0virtual:animus/components.js';
const SYSTEM_PROPS_MODULE_ID = '\0virtual:animus/system-props';

function decodeStaticCss(code: string): string {
  const match = code.match(/const __vite__css = ("(?:[^"\\]|\\[\s\S])*")/);
  return match ? (JSON.parse(match[1]) as string) : code;
}

function decodeComponentCss(code: string): string {
  const match = code.match(/export default `([\s\S]*)`;/);
  if (!match) return code;
  return match[1]
    .replace(/\\`/g, '`')
    .replace(/\\\$/g, '$')
    .replace(/\\\\/g, '\\');
}

function reserveHmrPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

export type ViteDevPluginOptions = Pick<
  AnimusExtractOptions,
  'strict' | 'diagnostics'
>;

export function createViteDevAdapter(
  pluginOptions: ViteDevPluginOptions = {}
): DevServerAdapter {
  let server: ViteDevServer | null = null;
  let projectRoot = '';

  const startedServer = () => {
    return server!;
  };

  const trace: string[] = [];
  const record = (line: string): void => {
    trace.push(`${new Date().toISOString().slice(11, 23)} ${line}`);
    if (trace.length > 400) trace.splice(0, trace.length - 400);
  };
  const capturingLogger: Logger = {
    info: (msg: string) => record(`log.info ${msg}`),
    warn: (msg: string) => record(`log.warn ${msg}`),
    warnOnce: (msg: string) => record(`log.warn ${msg}`),
    error: (msg: string) => record(`log.error ${msg}`),
    clearScreen: () => {},
    hasErrorLogged: () => false,
    hasWarned: false,
  };

  const sentUpdatePaths: string[] = [];
  const sentErrors: string[] = [];

  const readModule = async (id: string, decode: (code: string) => string) => {
    const environment = startedServer().environments.client;
    const node = await environment.moduleGraph.ensureEntryFromUrl(id, false);
    const result = await environment.transformRequest(id);
    return {
      css: decode(result?.code ?? ''),
      revision: node.lastInvalidationTimestamp,
    };
  };

  return {
    name: 'vite',

    async start(root: string): Promise<void> {
      projectRoot = root;
      const startViteDevLane = createServer as StartViteDevLane;
      server = await startViteDevLane({
        root,
        configFile: false,
        customLogger: capturingLogger,
        optimizeDeps: { noDiscovery: true, include: [] },
        server: {
          middlewareMode: true,
          hmr: { port: await reserveHmrPort() },
        },
        plugins: [
          animusExtract({
            system: './src/ds.ts',
            verbose: 'trace',
            ...pluginOptions,
          }),
        ],
      });
      server.watcher.on('all', (event, path) =>
        record(`watcher ${event} ${path}`)
      );
      server.watcher.on('error', (error) =>
        record(`watcher error ${String(error)}`)
      );
      const hot = server.environments.client.hot;
      const originalSend: (...args: any[]) => void = hot.send.bind(hot);
      hot.send = (...args: any[]) => {
        const payload = args[0];
        if (payload && payload.type === 'update') {
          for (const update of payload.updates ?? []) {
            const path = update.acceptedPath ?? update.path ?? '';
            sentUpdatePaths.push(path);
            record(`hot ${update.type} ${path}`);
          }
        } else if (payload && payload.type === 'full-reload') {
          sentUpdatePaths.push('full-reload');
          record('hot full-reload');
        } else if (payload && payload.type === 'error') {
          const message = String(payload.err?.message ?? '');
          sentErrors.push(message);
          record(`hot error ${message}`);
        }
        return originalSend(...args);
      };
    },

    trace(): string[] {
      return [...trace];
    },

    hotUpdatePaths(): string[] {
      return [...sentUpdatePaths];
    },

    hotErrors(): string[] {
      return [...sentErrors];
    },

    isModuleWarm(projectRelativePath: string): boolean {
      const environment = startedServer().environments.client;
      const abs = join(projectRoot, projectRelativePath);
      const mods = environment.moduleGraph.getModulesByFile(abs);
      if (!mods || mods.size === 0) return false;
      for (const mod of mods) {
        if (!mod.transformResult) return false;
      }
      return true;
    },

    async read(): Promise<DevArtifacts> {
      const staticModule = await readModule(STATIC_MODULE_ID, decodeStaticCss);
      const componentModule = await readModule(
        COMPONENT_MODULE_ID,
        decodeComponentCss
      );
      const systemPropsModule = await readModule(
        SYSTEM_PROPS_MODULE_ID,
        (code) => code
      );
      return {
        staticCss: staticModule.css,
        componentCss: componentModule.css,
        systemProps: systemPropsModule.css,
        staticRevision: staticModule.revision,
        componentRevision: componentModule.revision,
        systemPropsRevision: systemPropsModule.revision,
      };
    },

    async requestSource(projectRelativePath: string): Promise<string> {
      const result = await startedServer().environments.client.transformRequest(
        `/${projectRelativePath}`
      );
      return result?.code ?? '';
    },

    async requestUrl(url: string): Promise<string> {
      const stripped = url.startsWith('/@id/')
        ? url.slice('/@id/'.length)
        : url;
      const id = stripped.replace('__x00__', '\0');
      const result =
        await startedServer().environments.client.transformRequest(id);
      return result?.code ?? '';
    },

    async indexHtml(): Promise<string> {
      const raw = readFileSync(join(projectRoot, 'index.html'), 'utf-8');
      return startedServer().transformIndexHtml('/index.html', raw, '/');
    },

    async close(): Promise<void> {
      if (!server) return;
      const closing = server;
      server = null;
      await closing.close();
    },
  };
}
