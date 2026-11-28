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

const sheetFor = (page: string): string => {
  clearAnalysisCache();
  const manifest = JSON.parse(
    analyzeProjectFull(
      JSON.stringify([
        {
          path: 'fixtures/transitions.ts',
          source: `import { createViewTransitions } from './setup';\nexport const transitions = createViewTransitions({ slide: { old: { animationDuration: '250ms' } } });\n`,
        },
        { path: 'fixtures/page.tsx', source: page },
      ]),
      { viewTransitionsJson: JSON.stringify(transitions), devMode: false }
    )
  ) as { sheets: { global: string } };
  return manifest.sheets.global;
};

test('a view transition referenced only from <ViewTransition> keeps its CSS under pruning', () => {
  const rule = '::view-transition-old(*.animus-vt-slide)';
  const used = sheetFor(
    `import { ViewTransition } from '@animus-ui/react/view-transition';\nimport { transitions } from './transitions';\nexport const Page = () => <ViewTransition enter={transitions.slide}><main /></ViewTransition>;\n`
  );
  const unused = sheetFor(
    `import { ViewTransition } from '@animus-ui/react/view-transition';\nexport const Page = () => <ViewTransition><main /></ViewTransition>;\n`
  );

  expect(used).toContain(rule);
  expect(unused).not.toContain(rule);
});
