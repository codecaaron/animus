import { expect, test } from 'vitest';

import { analyzeProjectFull, clearAnalysisCache } from './run-pipeline';

const transitions = {
  transitions: {
    slide: {
      name: 'animus-vt-slide',
      slots: { old: { animationDuration: '250ms' } },
    },
  },
};

const system = {
  path: 'fixtures/transitions.ts',
  source: `import { createViewTransitions } from './setup';\nexport const transitions = createViewTransitions({ slide: { old: { animationDuration: '250ms' } } });\n`,
};

const rule = '::view-transition-old(*.animus-vt-slide)';

const sheetOf = (files: { path: string; source: string }[]): string => {
  clearAnalysisCache();
  const manifest = JSON.parse(
    analyzeProjectFull(JSON.stringify(files), {
      viewTransitionsJson: JSON.stringify(transitions),
      devMode: false,
    })
  ) as { sheets: { global: string } };
  return manifest.sheets.global;
};

const sheetFor = (page: string): string =>
  sheetOf([system, { path: 'fixtures/page.tsx', source: page }]);

test('a view transition referenced only from <ViewTransition> keeps its CSS under pruning', () => {
  const used = sheetFor(
    `import { ViewTransition } from '@animus-ui/react/view-transition';\nimport { transitions } from './transitions';\nexport const Page = () => <ViewTransition enter={transitions.slide}><main /></ViewTransition>;\n`
  );
  const unused = sheetFor(
    `import { ViewTransition } from '@animus-ui/react/view-transition';\nexport const Page = () => <ViewTransition><main /></ViewTransition>;\n`
  );

  expect(used).toContain(rule);
  expect(unused).not.toContain(rule);
});

test('a view transition is kept whenever its collection is reached in a way the analysis cannot bound', () => {
  const namespace = sheetFor(
    `import { ViewTransition } from '@animus-ui/react/view-transition';\nimport * as sys from './transitions';\nexport const Page = () => <ViewTransition enter={sys.transitions.slide}><main /></ViewTransition>;\n`
  );
  const dynamic = sheetFor(
    `export const load = () => import('./transitions').then((m) => m.transitions.slide);\n`
  );
  const unanalysedPackage = sheetOf([
    {
      path: 'fixtures/page.tsx',
      source: `import { ViewTransition } from '@animus-ui/react/view-transition';\nimport { transitions } from '@acme/ds';\nexport const Page = () => <ViewTransition enter={transitions.slide}><main /></ViewTransition>;\n`,
    },
  ]);

  expect(namespace).toContain(rule);
  expect(dynamic).toContain(rule);
  expect(unanalysedPackage).toContain(rule);
});
