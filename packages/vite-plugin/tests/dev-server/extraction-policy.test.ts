/** @vitest-environment node */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { probeEnginePrerequisites } from '../../../extract/tests/engine-prerequisites';
import { createDevFixture } from './fixture';
import { createWatcherBarrier, renderTrace, until } from './scenario';
import { createViteDevAdapter } from './vite-adapter';

import type { DevFixture } from './fixture';
import type { DevServerAdapter } from './scenario';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const CODE = 'animus.variant.unsupported-config-reference';

function wholeAxisButtonSource(padding: string): string {
  return `import { ds } from './ds';

const TONE_AXIS = { prop: 'tone', variants: { quiet: { opacity: 0.5 } } };
TONE_AXIS.prop = 'mood';

export const Button = ds
  .styles({ padding: '${padding}', bg: 'primary' })
  .variant(TONE_AXIS)
  .asElement('button');
`;
}

const prerequisites = probeEnginePrerequisites();

it('dev-server policy prerequisites are materialized', (context) => {
  if (!prerequisites.ok) context.skip(prerequisites.reason);
  expect(prerequisites.reason).toBe('');
});

const suite = prerequisites.ok ? describe : describe.skip;

const WARNS = {
  channel: 'log.warn',
  line: /⚠ src\/Button\.ts:\d+:\d+: Button not extracted/,
} as const;
const ERRORS = {
  channel: 'log.error',
  line: /\[animus\] strict: 1 error diagnostic\(s\)/,
} as const;

suite.each([
  ['omitted strictness', {}, WARNS],
  ['false strictness', { strict: false }, WARNS],
  ['true strictness', { strict: true }, ERRORS],
  ['an error entry', { diagnostics: { [CODE]: 'error' } }, ERRORS],
  ['a kind entry', { diagnostics: { 'kind:bail': 'error' } }, ERRORS],
] as const)('development with %s', (_label, pluginOptions, report) => {
  let fixture: DevFixture;
  let adapter: DevServerAdapter;

  beforeAll(async () => {
    fixture = createDevFixture();
    adapter = createViteDevAdapter(pluginOptions);
    await adapter.start(fixture.root);
  });

  afterAll(async () => {
    await adapter?.close();
    fixture?.dispose();
  });

  it('an unsupported declaration is reported with its code and the server keeps publishing', async () => {
    fixture.write('src/Button.ts', wholeAxisButtonSource('41px'));

    const line = await until(
      () =>
        adapter.trace!().find(
          (entry) => entry.includes(report.channel) && entry.includes(CODE)
        ) ?? false,
      {
        what: `a ${report.channel} line carrying ${CODE}`,
        reassert: () =>
          fixture.write('src/Button.ts', wholeAxisButtonSource('41px')),
        describe: () => renderTrace(adapter),
      }
    );
    expect(line).toMatch(report.line);
    expect(line).toContain('src/Button.ts');

    await createWatcherBarrier(fixture.writeSentinel, adapter.read, () =>
      renderTrace(adapter)
    )();
    expect((await adapter.read()).componentCss).not.toContain('41px');
    expect(adapter.hotErrors!()).toEqual([]);
  });
});

suite('development with strictness and an unresolved asset() specifier', () => {
  let fixture: DevFixture;
  let adapter: DevServerAdapter;

  beforeAll(async () => {
    fixture = createDevFixture();
    adapter = createViteDevAdapter({ strict: true });
    await adapter.start(fixture.root);
  });

  afterAll(async () => {
    await adapter?.close();
    fixture?.dispose();
  });

  it('the specifier is reported as an error and the server keeps publishing', async () => {
    const hero = `import { ds } from './ds';

export const Hero = ds
  .styles({ backgroundImage: "url('animus-asset:@acme/missing.png')" })
  .asElement('section');
`;
    fixture.write('src/Hero.ts', hero);

    const line = await until(
      () =>
        adapter.trace!().find(
          (entry) =>
            entry.includes('log.error') &&
            entry.includes(
              '@acme/missing.png: asset(): no file answers this specifier, so its URL stays as written [animus.asset.unresolvable-specifier]'
            )
        ) ?? false,
      {
        what: 'a log.error line naming the unresolved specifier',
        reassert: () => fixture.write('src/Hero.ts', hero),
        describe: () => renderTrace(adapter),
      }
    );
    expect(line).toContain('@acme/missing.png');

    await createWatcherBarrier(fixture.writeSentinel, adapter.read, () =>
      renderTrace(adapter)
    )();
    expect(adapter.hotErrors!()).toEqual([]);
  });
});
