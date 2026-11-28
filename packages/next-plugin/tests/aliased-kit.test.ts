/** @vitest-environment node */
import { createRequire } from 'module';
import { afterEach, beforeEach, expect, test } from 'vitest';

import { getSharedCss, sessionKey } from '../../extract/session/singleton';
import {
  createAliasedKitApp,
  disposeTempRoots,
  resetAnimusGlobals,
} from '../../extract/tests/session/session-fixtures';
import { AnimusWebpackPlugin } from '../src/plugin';
import {
  probeRealEnginePrerequisites,
  WEBPACK_FIXTURES,
} from './webpack-watch/prerequisites';
import { loadFixtureWebpack } from './webpack-watch/watch-session';

const prerequisites = probeRealEnginePrerequisites();

type PluginCompiler = Parameters<AnimusWebpackPlugin['apply']>[0];

type AliasingWebpack = (config: {
  context: string;
  mode: 'development';
  entry: string;
  resolve: { alias: Record<string, string> };
}) => PluginCompiler & {
  hooks: { run: { promise(compiler: PluginCompiler): Promise<void> } };
};

let restoreGlobals: () => void;

beforeEach(() => {
  restoreGlobals = resetAnimusGlobals();
});

afterEach(() => {
  restoreGlobals();
  disposeTempRoots();
});

test.skipIf(!prerequisites.ok)(
  'an aliased kit is evaluated from the instance the alias names',
  async () => {
    const root = createAliasedKitApp('animus-webpack-aliased-');
    const webpackPath = WEBPACK_FIXTURES[0].webpackPath;
    loadFixtureWebpack(webpackPath);
    const { webpack } = createRequire(__filename)(webpackPath) as {
      webpack: AliasingWebpack;
    };
    const compiler = webpack({
      context: root,
      mode: 'development',
      entry: './src/App.tsx',
      resolve: { alias: { kit: 'alt-kit' } },
    });
    new AnimusWebpackPlugin(
      { system: './src/system.ts', strict: true },
      { build: 'b' }
    ).apply(compiler);
    await compiler.hooks.run.promise(compiler);
    const css = getSharedCss(sessionKey('b', root));
    expect(css).toContain('#ff6347');
    expect(css).not.toContain('#111111');
  },
  60_000
);
