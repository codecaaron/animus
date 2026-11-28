import { buildDynamicPropConfig } from '@animus-ui/extract/pipeline';
import { createSystem, createTheme } from '@animus-ui/react';
import { afterEach, expect, test, vi } from 'vitest';

import { resolveClasses } from '../../core/src/runtime/resolveClasses';
import { analyzeProject } from './run-pipeline';

const theme = createTheme().addBreakpoints({ sm: 640 }).build().serialize();
const config = createSystem()
  .addGroup('space', { p: { property: 'padding' } })
  .build()
  .seal()
  .toConfig();

const path = 'fixtures/pruned-slot.tsx';
const source = `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const App = () => <Box p={8} />;`;
const analyze = (devMode: boolean) =>
  JSON.parse(
    analyzeProject(JSON.stringify([{ path, source }]), {
      ...theme,
      propConfigJson: config.propConfig,
      groupRegistryJson: config.groupRegistry,
      devMode,
    })
  );

afterEach(() => {
  vi.restoreAllMocks();
});

test('a runtime value reaching a slot production removes warns in development', () => {
  expect(analyze(false).dynamic_props).not.toHaveProperty('p');

  const manifest = analyze(true);
  const dynamicProps = buildDynamicPropConfig(manifest.dynamic_props);
  expect(dynamicProps.p.productionConditions).toEqual([]);

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const resolved = resolveClasses(
    'animus-Box',
    { p: '12px' },
    { systemPropNames: ['p'] },
    manifest.system_prop_map,
    dynamicProps
  );
  expect(resolved.dynamicStyle).toEqual({ [dynamicProps.p.varName]: '12px' });
  expect(warn).toHaveBeenCalledWith(
    expect.stringMatching(
      /^\[animus:drop\] animus-Box: value 12px on prop 'p' uses its runtime slot at _, which a production build removes/
    )
  );
});

test('an entry a static class serves does not warn', () => {
  const hybrid = `import { ds } from './setup';
export const Box = ds.system({ space: true }).asElement('div');
export const App = ({ n }) => <><Box p={n + 1} /><Box p={{ sm: '8px!' }} /></>;`;
  const manifest = JSON.parse(
    analyzeProject(JSON.stringify([{ path, source: hybrid }]), {
      ...theme,
      propConfigJson: config.propConfig,
      groupRegistryJson: config.groupRegistry,
      devMode: true,
    })
  );
  const dynamicProps = buildDynamicPropConfig(manifest.dynamic_props);
  expect(dynamicProps.p.productionConditions).toEqual(['_']);

  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const resolved = resolveClasses(
    'animus-Hybrid',
    { p: { _: 12, sm: '8px!' } },
    { systemPropNames: ['p'] },
    manifest.system_prop_map,
    dynamicProps
  );
  expect(resolved.classes).toContain(manifest.system_prop_map.p['sm:8px!']);
  expect(warn).not.toHaveBeenCalled();
});
