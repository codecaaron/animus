import {
  AnimusConfigError,
  assertKnownOptionKeys,
  resolveMode,
} from '@animus-ui/extract/pipeline';
import { resolve } from 'node:path';

import type {
  AnimusCoreOptions,
  AnimusMode,
} from '@animus-ui/extract/pipeline';

export interface AnimusUnpluginOptions extends AnimusCoreOptions {
  watch?: boolean;
  sourcemap?: boolean;
}

type HostOptionRecord = Partial<AnimusUnpluginOptions>;

function hasRequiredSystem(
  options: HostOptionRecord
): options is AnimusUnpluginOptions {
  return typeof options.system === 'string' && options.system.length > 0;
}

export interface ResolvedHostOptions {
  root: string;
  options: AnimusCoreOptions;
  watch: boolean;
  sourcemap: boolean;
}

export function resolveHostOptions(
  raw: AnimusUnpluginOptions | undefined
): ResolvedHostOptions {
  const options: HostOptionRecord = raw ?? {};
  assertKnownOptionKeys(options, ['watch', 'sourcemap']);
  if (!hasRequiredSystem(options)) {
    throw new AnimusConfigError(
      'Missing required option `system` — pass `system: "./src/ds.ts"` to ' +
        'the Animus plugin.'
    );
  }
  const root = options.root ? resolve(options.root) : process.cwd();
  const { watch, sourcemap, ...core } = options;
  return {
    root,
    options: core,
    watch: watch === true,
    sourcemap: sourcemap !== false,
  };
}

export function resolveHostMode(
  explicit: AnimusMode | undefined,
  oracle: AnimusMode | null
): AnimusMode {
  return resolveMode(explicit, () => oracle ?? 'production').mode;
}
