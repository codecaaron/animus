import { createRequire } from 'node:module';

import {
  BUILT_IN_ASSET_SOURCE,
  BUILT_IN_ASSET_TYPES,
  BUILT_IN_STYLESHEET_TYPES,
} from './built-in-asset-types';

export interface HostAssetClassification {
  isAsset(file: string, query: string): boolean;
  readonly resolverVersion: string;
}

const BUILT_IN_ASSET_RE = new RegExp(
  `\\.(?:${BUILT_IN_ASSET_TYPES.join('|')})$`,
  'i'
);

const STYLESHEET_RE = new RegExp(
  `\\.(?:${BUILT_IN_STYLESHEET_TYPES.join('|')})$`
);

const JSON_RE = /\.json$/;

const VITE_OPAQUE_QUERY_RE = /[?&](?:url|raw)\b/;

export function builtInAssetClassification(
  reason: 'noHost' | 'hostOptionUnreadable',
  detail?: string
): HostAssetClassification {
  return {
    isAsset: (file, query) =>
      VITE_OPAQUE_QUERY_RE.test(query) ||
      BUILT_IN_ASSET_RE.test(file) ||
      STYLESHEET_RE.test(file) ||
      JSON_RE.test(file),
    resolverVersion: `built-in (${reason}${detail ? `: ${detail}` : ''}; ${BUILT_IN_ASSET_SOURCE})`,
  };
}

export function viteAssetClassification(
  assetsInclude: (file: string) => boolean,
  version?: string
): HostAssetClassification {
  return {
    isAsset: (file, query) =>
      VITE_OPAQUE_QUERY_RE.test(query) ||
      assetsInclude(file) ||
      STYLESHEET_RE.test(file) ||
      JSON_RE.test(file),
    resolverVersion: `${version ? `vite@${version}` : 'vite'} captured`,
  };
}

const ESBUILD_DEFAULT_LOADERS = {
  '': 'js',
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.jsx': 'jsx',
  '.ts': 'ts',
  '.cts': 'ts',
  '.mts': 'ts',
  '.tsx': 'tsx',
  '.css': 'css',
  '.module.css': 'local-css',
  '.json': 'json',
  '.txt': 'text',
} satisfies Readonly<Record<string, string>>;

const ESBUILD_OPAQUE_LOADERS = new Set([
  'file',
  'dataurl',
  'base64',
  'binary',
  'text',
  'css',
  'local-css',
  'global-css',
  'json',
]);

export function esbuildAssetClassification(
  loader: Readonly<Record<string, string>> | undefined
): HostAssetClassification {
  const loaders = new Map(
    Object.entries({ ...ESBUILD_DEFAULT_LOADERS, ...loader })
  );
  return {
    isAsset: (file) => {
      let name = file.slice(
        Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1
      );
      let picked = name.includes('.') ? undefined : loaders.get('');
      for (let dot = name.indexOf('.'); dot !== -1; dot = name.indexOf('.')) {
        picked = loaders.get(name.slice(dot));
        if (picked !== undefined) break;
        name = name.slice(dot + 1);
      }
      return picked !== undefined && ESBUILD_OPAQUE_LOADERS.has(picked);
    },
    resolverVersion: 'esbuild captured',
  };
}

export function nextImageAssetClassification(
  rootDir: string,
  disableStaticImages: boolean
): HostAssetClassification {
  try {
    const require = createRequire(`${rootDir}/package.json`);
    const { version } = require('next/package.json');
    const { nextImageLoaderRegex } = require('next/dist/build/webpack-config');
    const {
      regexLikeCss,
    } = require('next/dist/build/webpack/config/blocks/css');
    if (
      !(nextImageLoaderRegex instanceof RegExp) ||
      !(regexLikeCss instanceof RegExp)
    ) {
      return builtInAssetClassification(
        'hostOptionUnreadable',
        `next@${version} image and stylesheet types`
      );
    }
    return {
      isAsset: (file) =>
        JSON_RE.test(file) ||
        regexLikeCss.test(file) ||
        (!disableStaticImages && nextImageLoaderRegex.test(file)),
      resolverVersion: `from next@${version}`,
    };
  } catch {
    return builtInAssetClassification('hostOptionUnreadable', 'next');
  }
}
