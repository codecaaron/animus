import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { check, failures, lane, mutateUntil, until } from './watch-harness.mjs';

const rollup = join(lane, 'node_modules', '.bin', 'rollup');
const outDir = join(lane, `own-output-${process.pid}`);
const outRel = relative(lane, outDir);
const outputArgs = [
  '-c',
  'rollup.config.mjs',
  '--dir',
  outDir,
  '--entryFileNames',
  'bundle.js',
];
const sheet = () => readFileSync(join(outDir, 'animus.css'), 'utf-8');
const editedPath = join(lane, 'src', 'Box.tsx');
const editedSource = readFileSync(editedPath, 'utf-8');

const build = () =>
  spawnSync(rollup, outputArgs, { cwd: lane, encoding: 'utf-8' });

const srcFile = join(lane, 'src', `own-bundle-${process.pid}.js`);
const srcFileRel = relative(lane, srcFile);
const fileConfig = join(lane, `.own-file-${process.pid}.config.mjs`);
const besideSrcFile = [
  join(lane, 'src', 'animus.css'),
  join(lane, 'src', 'assets'),
].filter((path) => !existsSync(path));
const buildFile = () =>
  spawnSync(rollup, ['-c', fileConfig], { cwd: lane, encoding: 'utf-8' });

let watchRun = null;
const cleanup = () => {
  watchRun?.kill('SIGKILL');
  writeFileSync(editedPath, editedSource);
  rmSync(outDir, { recursive: true, force: true });
  for (const path of [srcFile, fileConfig, ...besideSrcFile]) {
    rmSync(path, { recursive: true, force: true });
  }
};

try {
  rmSync(outDir, { recursive: true, force: true });
  const first = build();
  check('a first build succeeds', first.status === 0, first.stderr);
  const second = build();
  check(
    'a new build that read its own output fails under strict',
    second.status !== 0,
    `exit ${second.status}`
  );
  check(
    'the failure names the output file and the exclude fix',
    second.stderr.includes(`${outRel}/bundle.js`) &&
      second.stderr.includes(`'${outRel}'`),
    second.stderr.slice(-600)
  );

  writeFileSync(
    fileConfig,
    `import config from './rollup.config.mjs';\n` +
      `export default { ...config, output: { file: ${JSON.stringify(srcFile)}, format: 'esm' } };\n`
  );
  const firstFile = buildFile();
  check(
    'a first build beside sources succeeds',
    firstFile.status === 0,
    firstFile.stderr.slice(-600)
  );
  const secondFile = buildFile();
  check(
    'a new build that read its output file fails naming that file alone',
    secondFile.status !== 0 &&
      secondFile.stderr.includes(srcFileRel) &&
      !secondFile.stderr.includes('src/Box.tsx'),
    secondFile.stderr.slice(-600)
  );

  rmSync(outDir, { recursive: true, force: true });
  let stderr = '';
  watchRun = spawn(rollup, [...outputArgs, '--watch'], {
    cwd: lane,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  watchRun.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const builds = () => stderr.match(/created /g)?.length ?? 0;
  await until(() => builds() >= 1, 'the first watch build');
  const firstSheet = sheet();
  await mutateUntil(
    () => writeFileSync(editedPath, `${editedSource}\n`),
    () => builds() >= 2,
    'the rebuild after an edit'
  );
  check(
    'a watch rebuild emits the same stylesheet',
    sheet() === firstSheet,
    `${firstSheet.length} bytes, then ${sheet().length}`
  );
  check(
    'a watch rebuild does not read its own output',
    !stderr.includes(`${outRel}/bundle.js`),
    stderr.slice(-600)
  );
} finally {
  cleanup();
}

if (failures.length > 0) {
  console.error(`\n${failures.length} own-output assertion(s) failed`);
  process.exit(1);
}
console.log('\nown output: never analysed silently');
