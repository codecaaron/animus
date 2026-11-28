import { beforeAll, describe, expect, test } from 'vitest';

import { assertNoUnresolvedTokens } from './assert-no-unresolved-tokens';
import { clearAnalysisCache, runPipeline } from './run-pipeline';

import type { ManifestDiagnostic } from '@animus-ui/extract/pipeline';

const ANIMUS = {
  path: 'possible-miss/animus.tsx',
  source: `import { ds } from '../../setup';
export const Text = ds.styles({ display: 'block' }).system({ color: true }).asElement('p');
`,
};

const APP = {
  path: 'possible-miss/app.tsx',
  source: `import { Text as AnimusText } from './animus';
import { Text } from 'other-kit';
export const Proven = () => <AnimusText color="nope" />;
export const Named = () => <Text color="nope">x</Text>;
export const Valid = () => <Text color="primary">x</Text>;
`,
};

const WRAPPER = {
  path: 'possible-miss/wrapper.tsx',
  source: `import { Text as AnimusText } from './animus';
export const Text = (props) => <AnimusText {...props} />;
`,
};

const WRAPPED = {
  path: 'possible-miss/wrapped.tsx',
  source: `import { Text } from './wrapper';
export const Wrapped = () => <Text color="nope" />;
`,
};

const SPREAD = {
  path: 'possible-miss/spread.tsx',
  source: `import { Text as AnimusText } from './animus';
import { Text } from 'other-kit';
const handoff = { as: AnimusText };
export const Spread = () => <Text {...handoff} color="nope" />;
`,
};

const HANDED = {
  path: 'possible-miss/handed.tsx',
  source: `import { Text as AnimusText } from './animus';
import { Text } from 'other-kit';
export const Handed = () => <Text asChild color="nope"><AnimusText /></Text>;
`,
};

function misses(manifest: { diagnostics?: ManifestDiagnostic[] }) {
  return (manifest.diagnostics ?? [])
    .filter((d) =>
      /strict-token-miss|possible-system-prop-miss/.test(d.code ?? '')
    )
    .map((d) => [d.code, d.severity, d.file, d.line, d.column]);
}

describe('strict misses by the certainty of their render', () => {
  let named: ReturnType<typeof runPipeline>;
  let foreign: ReturnType<typeof runPipeline>;

  beforeAll(() => {
    clearAnalysisCache();
    named = runPipeline([ANIMUS, APP, HANDED, WRAPPER, WRAPPED, SPREAD]);
    assertNoUnresolvedTokens(named.css);
    clearAnalysisCache();
    foreign = runPipeline([ANIMUS, APP, HANDED, WRAPPER, WRAPPED, SPREAD], {
      inputs: {
        analysisContextJson: JSON.stringify({ foreignPackages: ['other-kit'] }),
      },
    });
    assertNoUnresolvedTokens(foreign.css);
  });

  test('one value errors at its proven render and warns where it matches by name', () => {
    expect(misses(named.manifest)).toEqual([
      ['animus.props.strict-token-miss', 'error', APP.path, 3, 41],
      ['animus.usage.possible-system-prop-miss', 'warn', APP.path, 4, 34],
      ['animus.usage.possible-system-prop-miss', 'warn', HANDED.path, 3, 43],
      ['animus.usage.possible-system-prop-miss', 'warn', SPREAD.path, 4, 48],
      ['animus.props.strict-token-miss', 'error', WRAPPED.path, 2, 36],
    ]);
  });

  test('a foreign tag matches nothing by name, unless the file hands it a component', () => {
    expect(misses(foreign.manifest)).toEqual([
      ['animus.props.strict-token-miss', 'error', APP.path, 3, 41],
      ['animus.usage.possible-system-prop-miss', 'warn', HANDED.path, 3, 43],
      ['animus.usage.possible-system-prop-miss', 'warn', SPREAD.path, 4, 48],
      ['animus.props.strict-token-miss', 'error', WRAPPED.path, 2, 36],
    ]);
    expect(
      Object.keys(foreign.manifest.system_prop_map.color ?? {})
    ).not.toContain('primary');
    expect(Object.keys(named.manifest.system_prop_map.color ?? {})).toContain(
      'primary'
    );
  });
});
