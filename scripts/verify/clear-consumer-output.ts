import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BUILD_OUTPUT_NAMES = [
  '.animus',
  '.next',
  'build',
  'dist',
  'tsconfig.tsbuildinfo',
] as const;

const USAGE =
  'clear-consumer-output.ts takes exactly one build root. Run: bun scripts/verify/clear-consumer-output.ts <build root>';

function gitListFiles(
  buildRoot: string,
  selection: readonly string[],
  paths: readonly string[]
): string[] {
  const result = spawnSync(
    'git',
    ['--literal-pathspecs', 'ls-files', '-z', ...selection, '--', ...paths],
    { cwd: buildRoot, encoding: 'utf8' }
  );
  if (result.status !== 0) {
    const reason = result.error?.message ?? result.stderr.trim();
    throw new Error(
      `git is needed to tell tracked and unignored files from build output in ${buildRoot}, and git ls-files failed (${reason}). Run: git -C ${buildRoot} status`
    );
  }
  return result.stdout.split('\0').filter(Boolean);
}

function clearStaleBuildOutput(buildRoot: string): string[] {
  if (!statSync(buildRoot, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(
      `build root ${buildRoot} missing. Run: bun scripts/verify/clear-consumer-output.ts <existing build root>`
    );
  }

  const entries = new Set(readdirSync(buildRoot));
  const stale = BUILD_OUTPUT_NAMES.filter((name) => entries.has(name));
  if (stale.length === 0) return [];

  const tracked = gitListFiles(buildRoot, ['--cached'], stale);
  if (tracked.length > 0) {
    throw new Error(
      `git tracks files inside build output in ${buildRoot}, so nothing was cleared: ${tracked.join(', ')}. Run: git -C ${buildRoot} rm -r --cached -- ${tracked.join(' ')}, or move them out of the build output`
    );
  }

  const unignored = gitListFiles(
    buildRoot,
    ['--others', '--exclude-standard'],
    stale
  );
  if (unignored.length > 0) {
    throw new Error(
      `git does not ignore files inside build output in ${buildRoot}, so nothing was cleared: ${unignored.join(', ')}. Run: add the output directory to ${join(buildRoot, '.gitignore')}, or move those files out of it`
    );
  }

  for (const name of stale) {
    rmSync(join(buildRoot, name), { recursive: true, force: true });
  }
  return stale;
}

function main(args: readonly string[]): number {
  const [buildRoot] = args;
  if (!buildRoot || args.length !== 1) {
    console.error(`ERROR: ${USAGE}`);
    return 2;
  }

  try {
    for (const name of clearStaleBuildOutput(resolve(buildRoot))) {
      console.log(`cleared ${join(buildRoot, name)}`);
    }
    return 0;
  } catch (error) {
    console.error(`ERROR: ${(error as Error).message}`);
    return 1;
  }
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
