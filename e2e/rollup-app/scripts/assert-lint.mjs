import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const lane = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const oxlint = join(
  dirname(createRequire(import.meta.url).resolve('oxlint/package.json')),
  'bin',
  'oxlint'
);
const plugin = fileURLToPath(import.meta.resolve('@animus-ui/extract/oxlint'));

const root = mkdtempSync(join(lane, 'fixtures', '.lint-scratch-'));
const outDir = mkdtempSync(join(tmpdir(), 'animus-rollup-lint-'));
try {
  cpSync(join(lane, 'fixtures', 'lint-root'), root, { recursive: true });
  const build = spawnSync(
    join(lane, 'node_modules', '.bin', 'animus'),
    ['build', '--root', root, '--out-dir', outDir],
    { cwd: lane, encoding: 'utf-8' }
  );
  if (build.status !== 0) {
    throw new Error(
      `lint fixture build exited ${build.status}:\n${build.stderr}`
    );
  }
  const config = join(outDir, 'oxlintrc.json');
  writeFileSync(
    config,
    JSON.stringify({
      jsPlugins: [plugin],
      rules: {
        'animus/diagnostics-warn': 'warn',
        'animus/no-raw-token-value': 'warn',
        'animus/no-unused-variant': 'warn',
      },
    })
  );
  const card = join(root, 'Card.tsx');
  const lint = spawnSync(oxlint, ['-c', config, '--format', 'json', card], {
    cwd: lane,
    encoding: 'utf-8',
  });
  const findings = JSON.parse(lint.stdout).diagnostics;
  const miss = findings.find(
    ({ code, message, labels }) =>
      code === 'animus(diagnostics-warn)' &&
      message.endsWith('[animus.props.strict-token-miss]') &&
      labels[0]?.span.line === 4 &&
      labels[0]?.span.column === 20
  );
  if (miss === undefined) {
    throw new Error(
      `lint: no strict-token-miss finding at Card.tsx:4:20:\n${lint.stdout}${lint.stderr}`
    );
  }
  const unused = findings.filter(
    ({ code }) => code === 'animus(no-unused-variant)'
  );
  if (
    unused.length !== 1 ||
    !unused[0].message.startsWith("Variant option 'lg' of 'size'") ||
    unused[0].labels[0]?.span.line !== 7 ||
    unused[0].labels[0]?.span.column !== 49
  ) {
    throw new Error(
      `lint: no single unused-variant finding at Card.tsx:7:49:\n${lint.stdout}${lint.stderr}`
    );
  }
  const fix = spawnSync(oxlint, ['-c', config, '--fix', card], {
    cwd: lane,
    encoding: 'utf-8',
  });
  const fixed = readFileSync(card, 'utf-8');
  if (!fixed.includes("color: 'gray.900'") || fixed.includes("'#171717'")) {
    throw new Error(
      `lint: --fix did not replace '#171717' with 'gray.900':\n${fixed}\n${fix.stdout}${fix.stderr}`
    );
  }
  console.log(
    'lint: the token miss is reported at Card.tsx:4:20 and --fix writes its token; the unused option lg at Card.tsx:7:49'
  );
} finally {
  rmSync(root, { recursive: true, force: true });
  rmSync(outDir, { recursive: true, force: true });
}
