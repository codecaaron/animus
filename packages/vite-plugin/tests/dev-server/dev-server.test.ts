/** @vitest-environment node */
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';

import { probeEnginePrerequisites } from '../../../extract/tests/engine-prerequisites';
import {
  brokenThemeSource,
  componentSource,
  createDevFixture,
  INITIAL_BRAND_HEX,
  INITIAL_BUTTON_PADDING,
  INITIAL_USAGE_STEP,
  paletteSource,
  systemComponentSource,
  systemSource,
  themeSource,
  themeViaPaletteSource,
  usageSource,
  variantComponentSource,
} from './fixture';
import {
  canonicalizeCss,
  createWatcherBarrier,
  renderTrace,
  until,
} from './scenario';
import { createViteDevAdapter } from './vite-adapter';

import type { DevFixture } from './fixture';
import type { DevArtifacts, DevServerAdapter } from './scenario';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const EDITED_BRAND_HEX = '#ff0000';
const REPAIRED_BRAND_HEX = '#00ff00';
const EDITED_BUTTON_PADDING = '24px';
const RESTYLED_BUTTON_PADDING = '32px';
const EDITED_USAGE_STEP = 16;

function exportLine(source: string, name: string): string {
  const line = source
    .split('\n')
    .find((candidate) => candidate.startsWith(`export const ${name} =`));
  if (line === undefined) {
    throw new Error(`system-props module has no '${name}' export:\n${source}`);
  }
  return line;
}

const prerequisites = probeEnginePrerequisites();

it('dev-server test prerequisites are materialized', (context) => {
  if (!prerequisites.ok) context.skip(prerequisites.reason);
  expect(prerequisites.reason).toBe('');
});

const suite = prerequisites.ok ? describe : describe.skip;

suite(
  prerequisites.ok
    ? 'vite dev server conformance'
    : `vite dev server conformance — SKIPPED: ${prerequisites.reason}`,
  () => {
    let fixture: DevFixture;
    let adapter: DevServerAdapter;
    let barrier: () => Promise<void>;
    let buttonClass: string;

    beforeAll(async () => {
      fixture = createDevFixture();
      adapter = createViteDevAdapter();
      await adapter.start(fixture.root);
      barrier = createWatcherBarrier(
        (marker) => fixture.writeSentinel(marker),
        () => adapter.read(),
        () => renderTrace(adapter)
      );
    });

    afterAll(async () => {
      await adapter?.close();
      fixture?.dispose();
    });

    it('cold start serves the variable sheet and the component sheet', async () => {
      const served = await adapter.read();

      expect(served.staticCss).toContain(':root');
      expect(served.staticCss).toContain(INITIAL_BRAND_HEX);
      expect(served.staticCss).toContain('--color-primary');

      const match = served.componentCss.match(/animus-Button-[0-9a-f]+/);
      expect(
        match,
        `component CSS had no Button class:\n${served.componentCss}`
      ).not.toBeNull();
      buttonClass = match![0];
      expect(served.componentCss).toContain('8px');
    });

    it('the served document carries the HMR bridge, and the URL resolves', async () => {
      const html = await adapter.indexHtml();

      expect(html, `served document:\n${html}`).toContain('data-animus-bridge');

      const src = /<script[^>]*data-animus-bridge[^>]*>/
        .exec(html)?.[0]
        .match(/src="([^"]+)"/)?.[1];
      expect(src, `no src on the bridge tag:\n${html}`).toBeTruthy();

      const bridgeModule = await adapter.requestUrl(src!);
      expect(bridgeModule).toContain('adoptedStyleSheets');
      expect(bridgeModule).toContain('virtual:animus/components.js');

      expect(html.indexOf('data-animus-bridge')).toBeLessThan(
        html.indexOf('/src/main.ts')
      );

      const transformed = await adapter.requestSource('src/Button.ts');
      expect(transformed).toContain('hmr-bridge');
    });

    it('editing a component re-analyzes and changes the served component CSS', async () => {
      const before = await adapter.read();

      fixture.write(
        'src/Button.ts',
        componentSource('Button', 'button', EDITED_BUTTON_PADDING)
      );

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(EDITED_BUTTON_PADDING)
            ? served
            : false;
        },
        {
          what: `component CSS picks up padding ${EDITED_BUTTON_PADDING}`,
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      expect(after.componentCss).not.toEqual(before.componentCss);
      expect(after.componentCss).toContain(buttonClass);
      expect(after.componentRevision).toBeGreaterThan(before.componentRevision);
    });

    it('a style-only edit leaves the shared system prop map undelivered', async () => {
      const before = await adapter.read();
      expect(
        before.systemProps,
        `system props module:\n${before.systemProps}`
      ).toContain(`"${INITIAL_USAGE_STEP}"`);

      fixture.write(
        'src/Button.ts',
        componentSource('Button', 'button', RESTYLED_BUTTON_PADDING)
      );

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(RESTYLED_BUTTON_PADDING)
            ? served
            : false;
        },
        {
          what: `component CSS picks up padding ${RESTYLED_BUTTON_PADDING}`,
          reassert: () =>
            fixture.write(
              'src/Button.ts',
              componentSource('Button', 'button', RESTYLED_BUTTON_PADDING)
            ),
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      expect(after.componentRevision).toBeGreaterThan(before.componentRevision);
      expect(after.systemProps).toEqual(before.systemProps);
      expect(after.systemPropsRevision).toBe(before.systemPropsRevision);
    });

    it('a new system-prop value re-delivers the map and drops the replaced one', async () => {
      const before = await adapter.read();
      const replacedClass = new RegExp(
        `"${INITIAL_USAGE_STEP}":"([^"]+)"`
      ).exec(exportLine(before.systemProps, 'systemPropMap'))?.[1];
      expect(
        replacedClass,
        `system props module:\n${before.systemProps}`
      ).toBeTruthy();
      expect(before.componentCss).toContain(replacedClass);

      fixture.write('src/Usage.tsx', usageSource(EDITED_USAGE_STEP));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return exportLine(served.systemProps, 'systemPropMap').includes(
            `"${EDITED_USAGE_STEP}"`
          )
            ? served
            : false;
        },
        {
          what: `system prop map picks up the p=${EDITED_USAGE_STEP} utility`,
          describe: async () =>
            `system props module:\n${(await adapter.read()).systemProps}${renderTrace(adapter)}`,
        }
      );

      expect(after.systemPropsRevision).toBeGreaterThan(
        before.systemPropsRevision
      );
      expect(exportLine(after.systemProps, 'systemPropMap')).not.toContain(
        `"${INITIAL_USAGE_STEP}":`
      );
      expect(after.componentCss).not.toContain(replacedClass);
    });

    it('removing a variant option from a definition drops its CSS', async () => {
      fixture.write(
        'src/Button.ts',
        variantComponentSource({ sm: '6px', lg: '12px' })
      );
      const smClass = `${buttonClass}--size-sm`;
      const lgClass = `${buttonClass}--size-lg`;
      await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(lgClass) ? served : false;
        },
        {
          what: `component CSS serves ${lgClass}`,
          reassert: () =>
            fixture.write(
              'src/Button.ts',
              variantComponentSource({ sm: '6px', lg: '12px' })
            ),
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      fixture.write('src/Button.ts', variantComponentSource({ sm: '6px' }));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(lgClass) ? false : served;
        },
        {
          what: `component CSS drops ${lgClass} after the option is removed`,
          reassert: () =>
            fixture.write(
              'src/Button.ts',
              variantComponentSource({ sm: '6px' })
            ),
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );
      expect(after.componentCss).toContain(smClass);
    });

    it('widening a component system opt-in re-delivers the module', async () => {
      const before = await adapter.read();

      fixture.write('src/Box.ts', systemComponentSource(['space', 'surface']));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.systemProps === before.systemProps ? false : served;
        },
        {
          what: 'the served system-props module changes after widening the opt-in',
          describe: async () =>
            `system props module:\n${(await adapter.read()).systemProps}${renderTrace(adapter)}`,
        }
      );

      expect(exportLine(after.systemProps, 'systemPropMap')).toEqual(
        exportLine(before.systemProps, 'systemPropMap')
      );
      expect(exportLine(after.systemProps, 'dynamicPropConfig')).not.toEqual(
        exportLine(before.systemProps, 'dynamicPropConfig')
      );
      expect(after.systemPropsRevision).toBeGreaterThan(
        before.systemPropsRevision
      );
    });

    it('editing the theme file the system imports triggers the system reload', async () => {
      const before = await adapter.read();

      fixture.write('src/theme.ts', themeSource(EDITED_BRAND_HEX));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.staticCss.includes(EDITED_BRAND_HEX) ? served : false;
        },
        {
          what: `variable CSS picks up ${EDITED_BRAND_HEX} after a transitive theme edit`,
          describe: async () =>
            `variable CSS:\n${(await adapter.read()).staticCss}${renderTrace(adapter)}`,
        }
      );
      expect(after.staticCss).not.toContain(INITIAL_BRAND_HEX);
      expect(after.staticRevision).toBeGreaterThan(before.staticRevision);
    });

    it('a system-entry edit still triggers the system reload', async () => {
      const before = await adapter.read();

      fixture.write('src/ds.ts', systemSource('reset-after-theme-edit'));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.staticRevision > before.staticRevision ? served : false;
        },
        {
          what: 'a fresh static revision after a system-entry change',
          describe: async () =>
            `revision: ${(await adapter.read()).staticRevision}${renderTrace(adapter)}`,
        }
      );

      expect(after.staticCss).toContain(EDITED_BRAND_HEX);
      expect(after.staticCss).not.toContain(INITIAL_BRAND_HEX);
      expect(after.componentCss).toContain(buttonClass);
    });

    it('deleting a component file retracts its class', async () => {
      const before = await adapter.read();
      expect(before.componentCss).toContain(buttonClass);

      fixture.remove('src/Button.ts');

      await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(buttonClass) ? false : served;
        },
        {
          what: `component CSS retracts ${buttonClass} after deletion`,
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );
    });

    it('recreating the component file restores its class', async () => {
      fixture.write(
        'src/Button.ts',
        componentSource('Button', 'button', EDITED_BUTTON_PADDING)
      );
      await barrier();

      await adapter.requestSource('src/Button.ts');

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(buttonClass) ? served : false;
        },
        {
          what: `component CSS restores ${buttonClass} after recreation`,
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );
      expect(after.componentCss).toContain(EDITED_BUTTON_PADDING);
    });

    it('a component file created after start-up is folded in at transform time', async () => {
      fixture.write('src/Card.ts', componentSource('Card', 'section', '4px'));
      await barrier();

      const transformed = await adapter.requestSource('src/Card.ts');
      expect(transformed).toContain('createComponent');

      const after = await until(
        async () => {
          const served = await adapter.read();
          return /animus-Card-[0-9a-f]+/.test(served.componentCss)
            ? served
            : false;
        },
        {
          what: 'component CSS picks up the newly created Card',
          describe: async () =>
            `no animus-Card-* class in component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      expect(after.componentCss).toContain(buttonClass);
    });

    it('a new imported extension parent recovers mid-session (ANI-035)', async () => {
      fixture.write(
        'src/Card.ts',
        "import { LedgerParent } from './LedgerParent';\n\n" +
          'export const Card = LedgerParent.extend()\n' +
          "  .styles({ padding: '6px' })\n" +
          "  .asElement('section');\n"
      );
      fixture.write(
        'src/Button.ts',
        "import { LedgerParent } from './LedgerParent';\n\n" +
          'export const Button = LedgerParent.extend()\n' +
          "  .styles({ padding: '40px' })\n" +
          "  .asElement('button');\n"
      );
      await barrier();

      fixture.write(
        'src/LedgerParent.ts',
        "import { ds } from './ds';\n\n" +
          'export const LedgerParent = ds\n' +
          "  .styles({ margin: '2px', bg: 'primary' })\n" +
          "  .asElement('div');\n"
      );
      await barrier();

      const card = await until(
        async () => {
          const served = await adapter.requestSource('src/Card.ts');
          return served.includes('createComponent') ? served : false;
        },
        {
          what: 'consumer Card serves extracted after the parent appears',
          describe: async () =>
            `served Card:\n${await adapter.requestSource('src/Card.ts')}${renderTrace(adapter)}`,
        }
      );
      expect(card).not.toContain('.extend()');

      const button = await adapter.requestSource('src/Button.ts');
      expect(button).toContain('createComponent');
      expect(button).not.toContain('.extend()');

      const parent = await adapter.requestSource('src/LedgerParent.ts');
      expect(parent).toContain('createComponent');

      const after = await until(
        async () => {
          const served = await adapter.read();
          return /animus-LedgerParent-[0-9a-f]+/.test(served.componentCss) &&
            served.componentCss.includes('40px')
            ? served
            : false;
        },
        {
          what: 'parent and both extended consumers reach the served CSS',
          describe: async () =>
            `component CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );
      expect(after.componentCss).toContain(buttonClass);
      expect(after.componentCss).toContain('6px');
    });

    it('a broken system dependency keeps the server up on the last good config', async () => {
      const before = await adapter.read();

      fixture.write('src/theme.ts', brokenThemeSource());
      fixture.write('src/ds.ts', systemSource('reset-over-broken-theme'));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.staticRevision > before.staticRevision ? served : false;
        },
        {
          what: 'static module is invalidated by the reset over a broken theme',
          describe: async () =>
            `static revision stuck at ${(await adapter.read()).staticRevision} (was ${before.staticRevision})${renderTrace(adapter)}`,
        }
      );

      const warnings = adapter.trace!().filter((line) =>
        line.includes('log.warn')
      );
      expect(
        warnings.some((line) => line.includes('system reload failed')),
        `expected a failed-system-load warning, saw: ${JSON.stringify(warnings)}`
      ).toBe(true);
      expect(after.staticCss).toEqual(before.staticCss);
      expect(after.staticCss).toContain(EDITED_BRAND_HEX);
      expect(after.componentCss).toContain(buttonClass);
    });

    it('repairing the system dependency recovers without a restart', async () => {
      const before = await adapter.read();

      fixture.write('src/theme.ts', themeSource(REPAIRED_BRAND_HEX));
      fixture.write('src/ds.ts', systemSource('reset-after-repair'));

      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.staticCss.includes(REPAIRED_BRAND_HEX) ? served : false;
        },
        {
          what: `variable CSS picks up the repaired ${REPAIRED_BRAND_HEX}`,
          describe: async () =>
            `variable CSS:\n${(await adapter.read()).staticCss}${renderTrace(adapter)}`,
        }
      );

      expect(after.staticCss).not.toContain(EDITED_BRAND_HEX);
      expect(after.staticRevision).toBeGreaterThan(before.staticRevision);
      expect(after.componentCss).toContain(buttonClass);
    });

    it('a two-hop transitive dependency joins the reset set after a reload', async () => {
      const TRANSITIVE_HEX = '#123456';
      const before = await adapter.read();

      fixture.write('src/palette.ts', paletteSource(REPAIRED_BRAND_HEX));
      fixture.write('src/theme.ts', themeViaPaletteSource());
      await until(
        async () => {
          const served = await adapter.read();
          return served.staticRevision > before.staticRevision ? served : false;
        },
        {
          what: 'a fresh static revision after re-rooting the theme through palette.ts',
          describe: async () =>
            `revision: ${(await adapter.read()).staticRevision}${renderTrace(adapter)}`,
        }
      );

      fixture.write('src/palette.ts', paletteSource(TRANSITIVE_HEX));
      const after = await until(
        async () => {
          const served = await adapter.read();
          return served.staticCss.includes(TRANSITIVE_HEX) ? served : false;
        },
        {
          what: `variable CSS picks up ${TRANSITIVE_HEX} after a two-hop palette edit`,
          describe: async () =>
            `variable CSS:\n${(await adapter.read()).staticCss}${renderTrace(adapter)}`,
        }
      );
      expect(after.staticCss).not.toContain(REPAIRED_BRAND_HEX);
      expect(after.componentCss).toContain(buttonClass);
    });

    it('a second cold server serves the same CSS as the incremental one', async () => {
      const incremental: DevArtifacts = await adapter.read();

      const coldAdapter = createViteDevAdapter();
      await coldAdapter.start(fixture.root);
      try {
        const cold = await coldAdapter.read();

        expect(canonicalizeCss(cold.staticCss)).toEqual(
          canonicalizeCss(incremental.staticCss)
        );
        expect(canonicalizeCss(cold.componentCss)).toEqual(
          canonicalizeCss(incremental.componentCss)
        );
        expect(cold.staticCss).toEqual(incremental.staticCss);
        expect(cold.componentCss).toEqual(incremental.componentCss);
      } finally {
        await coldAdapter.close();
      }
    });
  }
);

suite(
  prerequisites.ok
    ? 'presentation-only HMR identity gate'
    : `presentation-only HMR identity gate — SKIPPED: ${prerequisites.reason}`,
  () => {
    let fixture: DevFixture;
    let adapter: DevServerAdapter;

    const STYLE_ONLY_PADDING = '11px';
    const MIXED_EDIT_PADDING = '13px';
    const FOLLOWUP_PADDING = '17px';

    const updatesSince = (mark: number): string[] =>
      adapter.hotUpdatePaths!().slice(mark);

    beforeAll(async () => {
      fixture = createDevFixture();
      adapter = createViteDevAdapter();
      await adapter.start(fixture.root);
      await adapter.read();
      await adapter.requestSource('src/main.ts');
      await adapter.requestSource('src/Button.ts');
      await adapter.requestUrl('/@id/__x00__virtual:animus/hmr-bridge.js');
    });

    afterAll(async () => {
      await adapter?.close();
      fixture?.dispose();
    });

    it('a style-only edit delivers CSS without re-executing the module', async () => {
      const mark = adapter.hotUpdatePaths!().length;
      fixture.write(
        'src/Button.ts',
        componentSource('Button', 'button', STYLE_ONLY_PADDING)
      );

      await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(STYLE_ONLY_PADDING) &&
            updatesSince(mark).some((p) => p.includes('components.js'))
            ? served
            : false;
        },
        {
          what: `suppressed delivery of padding ${STYLE_ONLY_PADDING} (CSS + components.js update)`,
          describe: async () =>
            `payloads since mark: ${JSON.stringify(updatesSince(mark))}\ncomponent CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      const paths = updatesSince(mark);
      expect(paths.filter((p) => p.includes('Button.ts'))).toEqual([]);
      expect(paths).not.toContain('full-reload');

      await until(async () => adapter.isModuleWarm!('src/Button.ts') || false, {
        what: 'suppressed module re-warmed (transformResult present)',
        describe: async () => renderTrace(adapter),
      });
    });

    it('reverting the style-only edit is suppressed the same way', async () => {
      const mark = adapter.hotUpdatePaths!().length;
      const revert = (): void =>
        fixture.write(
          'src/Button.ts',
          componentSource('Button', 'button', INITIAL_BUTTON_PADDING)
        );
      revert();

      await until(
        async () => {
          const served = await adapter.read();
          return served.componentCss.includes(INITIAL_BUTTON_PADDING) &&
            !served.componentCss.includes(STYLE_ONLY_PADDING) &&
            updatesSince(mark).some((p) => p.includes('components.js'))
            ? served
            : false;
        },
        {
          what: `revert to ${INITIAL_BUTTON_PADDING} delivered with suppression`,
          reassert: revert,
          describe: async () =>
            `payloads since mark: ${JSON.stringify(updatesSince(mark))}\ncomponent CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      const paths = updatesSince(mark);
      expect(paths.filter((p) => p.includes('Button.ts'))).toEqual([]);
      expect(paths).not.toContain('full-reload');
    });

    it('a mixed style+code edit still delivers the module update', async () => {
      const mark = adapter.hotUpdatePaths!().length;
      const writeMixed = (): void =>
        fixture.write(
          'src/Button.ts',
          componentSource('Button', 'button', MIXED_EDIT_PADDING) +
            'export const buttonMeta = 1;\n'
        );
      writeMixed();

      await until(
        async () => {
          const served = await adapter.read();
          const paths = updatesSince(mark);
          const delivered =
            paths.some((p) => p.includes('Button.ts')) ||
            paths.includes('full-reload');
          return served.componentCss.includes(MIXED_EDIT_PADDING) && delivered
            ? served
            : false;
        },
        {
          what: `mixed edit (padding ${MIXED_EDIT_PADDING} + new export) delivers a module update`,
          reassert: writeMixed,
          describe: async () =>
            `payloads since mark: ${JSON.stringify(updatesSince(mark))}\ncomponent CSS:\n${(await adapter.read()).componentCss}${renderTrace(adapter)}`,
        }
      );

      const transformed = await adapter.requestSource('src/Button.ts');
      expect(transformed).toContain('buttonMeta');
    });

    it('suppression state survives a later unrelated update', async () => {
      const styleOnly = (): void =>
        fixture.write(
          'src/Button.ts',
          componentSource('Button', 'button', FOLLOWUP_PADDING) +
            'export const buttonMeta = 1;\n'
        );
      const markA = adapter.hotUpdatePaths!().length;
      styleOnly();
      await until(
        async () =>
          (await adapter.read()).componentCss.includes(FOLLOWUP_PADDING) &&
          updatesSince(markA).some((p) => p.includes('components.js')),
        {
          what: `style-only follow-up (${FOLLOWUP_PADDING}) suppressed`,
          reassert: styleOnly,
          describe: async () =>
            `payloads since mark: ${JSON.stringify(updatesSince(markA))}${renderTrace(adapter)}`,
        }
      );
      expect(
        updatesSince(markA).filter((p) => p.includes('Button.ts'))
      ).toEqual([]);

      const markB = adapter.hotUpdatePaths!().length;
      fixture.writeSentinel('41px');
      await until(
        async () =>
          (await adapter.read()).componentCss.includes('41px') &&
          updatesSince(markB).some((p) => p.includes('components.js')),
        {
          what: 'unrelated sentinel edit delivered',
          reassert: () => fixture.writeSentinel('41px'),
          describe: async () =>
            `payloads since mark: ${JSON.stringify(updatesSince(markB))}${renderTrace(adapter)}`,
        }
      );

      const windowPaths = updatesSince(markB);
      expect(windowPaths.filter((p) => p.includes('Button.ts'))).toEqual([]);
      expect(windowPaths).not.toContain('full-reload');
      expect(adapter.isModuleWarm!('src/Button.ts')).toBe(true);
    });
  }
);
