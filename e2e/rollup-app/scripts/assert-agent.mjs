import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const lane = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(lane, 'node_modules', '.bin', 'animus');
const project = [
  '--root',
  '.',
  '--system',
  './src/ds.ts',
  '--strict',
  '--exclude',
  'fixtures/**',
];

const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) console.log(`  ✓ ${name}`);
  else {
    failures.push(name);
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
};
const run = (args, input) =>
  spawnSync(bin, args, { cwd: lane, encoding: 'utf-8', input });
const parsed = (result) => {
  try {
    return JSON.parse(result.stdout);
  } catch {
    return null;
  }
};

const described = run(['describe', ...project]);
const description = parsed(described);
check('describe exits 0', described.status === 0, described.stderr.slice(-300));
const button = description?.components.find(
  (component) => component.id === 'src/Button.tsx::Button'
);
check(
  'describe lists the lane Button with its tone variant',
  button?.element === 'button' &&
    button.variants.some(
      (variant) =>
        variant.prop === 'tone' && variant.options.join() === 'quiet,loud'
    ),
  JSON.stringify(button)
);
check(
  'describe lists the lane Box with its prop groups',
  description?.components
    .find((component) => component.id === 'src/Box.tsx::Box')
    ?.groups.join() === 'space,layout,positioning'
);
const blue = description?.scales
  .find((scale) => scale.name === 'colors')
  ?.tokens.find((token) => token.key === 'blue.500');
check(
  'describe lists the colors.blue.500 token with its value and variable',
  blue?.value === '#3b82f6' && blue.cssVariable === '--color-blue-500',
  JSON.stringify(blue)
);

const draft = `import { ds } from './ds';

export const Draft = ds
  .styles({ bg: 'blue.550', color: 'text' })
  .asElement('span');
`;
const checked = run(
  ['check', ...project, '--stdin-filepath', 'src/Draft.tsx'],
  draft
);
const report = parsed(checked);
check(
  'check of a strict token miss exits 1',
  checked.status === 1,
  `got ${checked.status}: ${checked.stderr.slice(-300)}`
);
const file = report?.files.find((entry) => entry.file === 'src/Draft.tsx');
check(
  'check pins the token miss to the line and column of the offending value',
  file?.tokenMisses.some(
    (miss) =>
      miss.code === 'animus.props.strict-token-miss' &&
      miss.property === 'bg' &&
      miss.value === "'blue.550'" &&
      miss.line === 4 &&
      miss.column === 17
  ) === true,
  JSON.stringify(file?.tokenMisses)
);
check(
  'check finds the unsaved component',
  file?.components.some((component) => component.name === 'Draft') === true
);

const exported = run([
  'tokens',
  'export',
  '--root',
  '.',
  '--system',
  './fixtures/ds-standalone.ts',
]);
const tokens = parsed(exported);
check(
  'tokens export prints a DTCG document containing the fixture tokens',
  exported.status === 0 &&
    tokens?.colors?.gray?.['100']?.$type === 'color' &&
    tokens.colors.gray['100'].$value?.hex === '#f5f5f5',
  `got ${exported.status}: ${exported.stderr.slice(-300)}`
);

if (failures.length > 0) {
  console.error(`\n${failures.length} assertion(s) failed`);
  process.exit(1);
}
console.log('\nall agent-surface assertions passed');
