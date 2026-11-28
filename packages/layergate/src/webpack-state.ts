import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ownership, Units } from './host';
import type { LayergatePlan } from './plan';

export interface WebpackState {
  plan: LayergatePlan;
  owner: ReturnType<typeof ownership>;
  optedOut: Set<string>;
  declaredBy: string | null;
  roots: string[];
  units: Units;
}

export const CSS_RESOLVE = {
  conditionNames: ['style'],
  mainFields: ['css', 'style', 'main', '...'],
  mainFiles: ['index', '...'],
  extensions: ['.css'],
  restrictions: [/\.css$/i],
  preferRelative: true,
};

const KEY = Symbol.for('@animus-ui/layergate/webpack');

export interface Registry {
  states: Map<string, WebpackState>;
  made: number;
}

export function registry(): Registry {
  const global = globalThis as { [KEY]?: Registry };
  return (global[KEY] ??= { states: new Map(), made: 0 });
}

const here = dirname(fileURLToPath(import.meta.url));

export function loaderPath(): string {
  for (const built of ['webpack-loader.cjs', 'webpack-loader.mjs']) {
    const path = resolve(here, built);
    if (existsSync(path)) return path;
  }
  return resolve(here, 'webpack-loader.ts');
}
