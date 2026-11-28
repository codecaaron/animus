import { IS_DEV } from './is-dev';

export const UNCOMPILED_RENDER: 'off' | 'warn' | 'error' = IS_DEV
  ? 'warn'
  : 'off';

export interface UncompiledDefinition {
  target: string;
  origin: string | undefined;
  reported: boolean;
}

export function uncompiledDefinition(
  target: string
): UncompiledDefinition | undefined {
  if (UNCOMPILED_RENDER === 'off') return undefined;
  return {
    target,
    origin: declaringModule(new Error().stack),
    reported: false,
  };
}

export function reportUncompiledRender(
  definition: UncompiledDefinition | undefined,
  displayName: string | undefined
): void {
  if (!definition) return;
  if (UNCOMPILED_RENDER === 'error') {
    throw new Error(uncompiledMessage(definition, displayName));
  }
  if (definition.reported) return;
  definition.reported = true;
  // oxlint-disable-next-line no-console
  console.warn(uncompiledMessage(definition, displayName));
}

function uncompiledMessage(
  { target, origin }: UncompiledDefinition,
  displayName: string | undefined
): string {
  const component = displayName ? `${displayName} (${target})` : target;
  const pkg = origin && packageOf(origin);
  const declared = origin ? ` declared in ${origin}` : '';
  const subject = pkg ? `the package ${pkg}` : 'its module';
  return (
    `[animus:uncompiled] ${component}${declared} rendered without Animus compiling it: ` +
    `its classes are empty and no CSS exists for it. Add the Animus plugin for this ` +
    `app's host (Vite, Next.js, Rollup) so it compiles ${subject}, or build ${subject} ` +
    `with the Animus CLI.`
  );
}

function declaringModule(stack: string | undefined): string | undefined {
  const frames = (stack ?? '')
    .split('\n')
    .map(
      (line) => /((?:[a-z][\w+.-]*:\/\/|\/)[^\s()]+:\d+:\d+)/i.exec(line)?.[1]
    )
    .filter((frame): frame is string => frame !== undefined);
  return frames[2];
}

function packageOf(path: string): string | undefined {
  const installed = /\/node_modules\/((?:@[^/]+\/)?[^/.][^/]*)\//.exec(path);
  if (installed) return installed[1];
  const optimized =
    /\/node_modules\/\.vite\/deps(?:_[^/]*)?\/([^/?#:]+?)\.m?js\b/.exec(
      path
    )?.[1];
  if (!optimized || optimized.startsWith('chunk-')) return undefined;
  const flat = optimized.replace(/__/g, '.');
  return /^(@[^_]+_)?[^_]+/.exec(flat)?.[0].replace('_', '/');
}
