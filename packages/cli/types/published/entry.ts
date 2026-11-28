import {
  EXIT_ENVIRONMENT,
  EXIT_EXTRACTION,
  EXIT_INSTALL,
  EXIT_OK,
  EXIT_USAGE,
  exitCodeFor,
  main,
  renderFontPreloads,
} from '@animus-ui/cli';

import type {
  Assert,
  Equal,
  IsAny,
} from '../../../react/types/published/guards';
import type { FontPreload } from '@animus-ui/cli';

export type _Entry = [
  Assert<Equal<typeof EXIT_OK, 0>>,
  Assert<Equal<typeof EXIT_EXTRACTION, 1>>,
  Assert<Equal<typeof EXIT_USAGE, 2>>,
  Assert<Equal<typeof EXIT_ENVIRONMENT, 3>>,
  Assert<Equal<typeof EXIT_INSTALL, 4>>,
  Assert<Equal<ReturnType<typeof exitCodeFor>, number>>,
  Assert<Equal<Parameters<typeof main>[0], string[] | undefined>>,
  Assert<Equal<Parameters<typeof main>[1], string | undefined>>,
  Assert<Equal<Parameters<typeof main>['length'], 0 | 1 | 2>>,
  Assert<Equal<ReturnType<typeof main>, Promise<void>>>,
  Assert<Equal<IsAny<FontPreload>, false>>,
  Assert<Equal<keyof FontPreload, 'href' | 'type' | 'faces' | 'fetchpriority'>>,
  Assert<
    Equal<NonNullable<FontPreload['fetchpriority']>, 'high' | 'low' | 'auto'>
  >,
  Assert<
    Equal<Parameters<typeof renderFontPreloads>[0], readonly FontPreload[]>
  >,
  Assert<Equal<ReturnType<typeof renderFontPreloads>, string>>,
];

export const accepted = [
  main(['build', '--strict'], '1.0.0'),
  exitCodeFor(null),
];

// @ts-expect-error
export const argvString = main('build --strict');
// @ts-expect-error
export const versionNumber = main([], 1);
// @ts-expect-error
export const exitCodeArity = exitCodeFor();
// @ts-expect-error
export const okIsZero: 1 = EXIT_OK;
// @ts-expect-error
export const preloadMissingHref = renderFontPreloads([{ type: 'font/woff2' }]);
export const preloadPriority = renderFontPreloads([
  // @ts-expect-error
  { href: '/inter.woff2', fetchpriority: 'urgent' },
]);
