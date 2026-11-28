import {
  unsupportedFeatures,
  withoutLoweredFeatures,
} from '@animus-ui/extract/pipeline';
import { expect, test } from 'vitest';

import { analyzeProject } from './run-pipeline';

import type {
  LightningTargets,
  ManifestDiagnostic,
} from '@animus-ui/extract/pipeline';

const path = 'fixtures/target-support.tsx';
const source = `import { ds } from './setup';
export const Tip = ds
  .styles({
    anchorName: '--tip',
    '@supports (position-anchor: --tip)': { positionAnchor: '--tip' },
  })
  .asElement('div');
export const App = () => <Tip />;
`;

function reported(
  targets: LightningTargets,
  styled = source
): ManifestDiagnostic[] {
  const manifest = JSON.parse(
    analyzeProject(JSON.stringify([{ path, source: styled }]), {
      analysisContextJson: JSON.stringify({
        unsupportedFeatures: Object.fromEntries(unsupportedFeatures(targets)),
      }),
    })
  ) as { diagnostics: ManifestDiagnostic[] };
  return withoutLoweredFeatures(manifest.diagnostics, {
    targets,
    features: {},
  }).filter((d) => d.code === 'animus.style.unsupported-feature');
}

test('a property the targets lack is reported at the property, unless the targets support it or it sits inside a matching @supports', () => {
  const lacking = reported({ safari: (16 << 16) | (4 << 8) });
  expect(lacking).toHaveLength(1);
  expect(lacking[0]).toMatchObject({
    file: path,
    component: 'Tip',
    property: 'anchor-name',
    reason: 'unsupported-property',
    line: 4,
    column: 17,
  });
  expect(lacking[0]!.message).toContain('safari 16.4');

  expect(reported({ chrome: 130 << 16 })).toEqual([]);
});

test('a property with only a partial implementation in a target browser is not reported', () => {
  const outlined = `import { ds } from './setup';
export const Ring = ds.styles({ outline: '2px solid' }).asElement('div');
export const App = () => <Ring />;
`;
  expect(reported({ safari: 15 << 16 }, outlined)).toEqual([]);
});
