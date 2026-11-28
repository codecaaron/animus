import { execFileSync } from 'child_process';
import { existsSync, realpathSync } from 'fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'path';

import { matchesAnyPattern } from './core-options';
import { specifierCandidates } from './native-resolution';
import { isPathWithinRoot } from './source-identity';

import type { ExtensionOrder } from './native-resolution';
import type { HostReadings } from './probe-evidence';

export const GIT_SKIPPED =
  'git: ignored, or in a checkout of its own (analyzeIgnored analyses it)';

const posixKey = (relativePath: string): string =>
  sep === '/' ? relativePath : relativePath.split(sep).join('/');

const git = (rootDir: string, args: string[]): string =>
  execFileSync('git', args, {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 256 * 1024 * 1024,
  });

export function readGitIgnored(
  rootDir: string
): ((key: string) => boolean) | null {
  let listing: string;
  try {
    listing = git(rootDir, [
      'ls-files',
      '-z',
      '--others',
      '--ignored',
      '--exclude-standard',
      '--directory',
    ]);
  } catch {
    return null;
  }
  if (listing !== '' && !listing.endsWith('\0')) return null;
  const dirs = new Set<string>();
  const files = new Set<string>();
  for (const entry of listing.split('\0')) {
    if (entry === '' || entry === './') continue;
    if (entry.endsWith('/')) dirs.add(entry.slice(0, -1));
    else files.add(entry);
  }
  return (key) => {
    if (files.has(key) || dirs.has(key)) return true;
    for (
      let slash = key.indexOf('/');
      slash !== -1;
      slash = key.indexOf('/', slash + 1)
    ) {
      if (dirs.has(key.slice(0, slash))) return true;
    }
    return false;
  };
}

function gitIgnoresNow(rootDir: string, key: string): boolean {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', key], {
      cwd: rootDir,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function gitIgnoreInputs(
  rootDir: string
): { inputs: string[]; top: string; exclude: string } | null {
  let real: string;
  let top: string;
  let exclude: string;
  try {
    real = realpathSync(rootDir);
    [top, exclude] = git(real, [
      'rev-parse',
      '--show-toplevel',
      '--git-path',
      'info/exclude',
    ])
      .trim()
      .split('\n');
  } catch {
    return null;
  }
  const excludeFile = resolve(real, exclude);
  const inputs = new Set([excludeFile]);
  for (let dir = real; ; dir = dirname(dir)) {
    inputs.add(join(dir, '.gitignore'));
    if (dir === top || dirname(dir) === dir) break;
  }
  try {
    for (const entry of git(real, [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      ':(glob)**/.gitignore',
    ]).split('\0')) {
      if (entry !== '') inputs.add(join(real, entry));
    }
  } catch {}
  return { inputs: [...inputs], top, exclude: excludeFile };
}

function mayMatchBelow(patterns: readonly string[]): (key: string) => boolean {
  const prefixes = patterns.map((raw) => {
    let pattern = raw.split('\\').join('/');
    while (pattern.startsWith('./')) pattern = pattern.slice(2);
    if (!/[*?]/.test(pattern)) return null;
    const literal: string[] = [];
    for (const segment of pattern.split('/')) {
      if (/[*?]/.test(segment)) break;
      literal.push(segment);
    }
    return literal.join('/');
  });
  return (key) =>
    prefixes.some(
      (prefix) =>
        prefix === null ||
        prefix === '' ||
        key === prefix ||
        key.startsWith(`${prefix}/`) ||
        prefix.startsWith(`${key}/`)
    );
}

type FailedOpen =
  | { why: 'rounds' }
  | { why: 'load'; sites: readonly string[]; hostLists: boolean };

const TOP_LEVEL_SHOWN = 8;

function topLevel(paths: readonly string[]): string {
  const tops = [
    ...new Set(
      paths.map((path) => {
        const at = path.indexOf('/');
        return at === -1 ? path : `${path.slice(0, at)}/`;
      })
    ),
  ].sort();
  const more = tops.length - TOP_LEVEL_SHOWN;
  return `in ${tops.slice(0, TOP_LEVEL_SHOWN).join(', ')}${more > 0 ? `, +${more} more` : ''}`;
}

export class GitSkip {
  private authority = false;
  private open: FailedOpen | null = null;
  private skipped = new Set<string>();
  private enteredCheckouts = new Set<string>();
  private repository: { top: string; exclude: string } | null = null;
  private rootDir = '';
  private ignored: ((key: string) => boolean) | null = null;
  private walked: Set<string> | null = null;
  private sinceWalk = new Map<string, boolean>();
  private checkouts = new Map<string, boolean>();
  private skippedCheckouts: string[] = [];
  private pulled = new Set<string>();
  private awaited = new Set<string>();
  inputs: string[] = [];
  private readonly kept: (full: string, rel: string) => boolean;
  private readonly keptBelow: ((key: string) => boolean) | null;
  private readonly everything: boolean;

  constructor(
    analyzeIgnored: readonly string[] | undefined,
    private readonly sourceExtensions: ReadonlySet<string>
  ) {
    this.kept = matchesAnyPattern(analyzeIgnored ?? []);
    this.keptBelow =
      analyzeIgnored === undefined ? null : mayMatchBelow(analyzeIgnored);
    this.everything = (analyzeIgnored ?? []).includes('**');
  }

  beginPass(rootDir: string, pulled: Iterable<string> = []): boolean {
    this.rootDir = rootDir;
    this.open = null;
    this.skipped = new Set();
    this.enteredCheckouts = new Set();
    this.pulled = new Set(pulled);
    this.walked = null;
    this.ignored = this.everything ? null : readGitIgnored(rootDir);
    this.authority = this.ignored !== null;
    const inputs = this.authority ? gitIgnoreInputs(rootDir) : null;
    this.inputs = inputs?.inputs ?? [];
    this.repository = inputs && { top: inputs.top, exclude: inputs.exclude };
    return this.authority || this.everything;
  }

  beginWalk(): void {
    if (this.walked !== null && this.ignored !== null) {
      this.ignored = readGitIgnored(this.rootDir);
      if (this.ignored === null) this.authority = false;
    }
    this.walked = null;
    this.checkouts = new Map();
    this.skippedCheckouts = [];
  }

  endWalk(files: Iterable<string>): void {
    this.walked = new Set([...files].map(posixKey));
    this.sinceWalk = new Map();
  }

  pull(paths: Iterable<string>): void {
    for (const path of paths) this.pulled.add(path);
  }

  pulledFiles(): string[] {
    return [...this.pulled].sort();
  }

  failOpen(open: FailedOpen): void {
    this.open = open;
  }

  private get deciding(): boolean {
    return this.authority && this.open === null;
  }

  isIgnoreInput(path: string): boolean {
    const repository = this.repository;
    if (repository === null) return false;
    return (
      (basename(path) === '.gitignore' &&
        (isPathWithinRoot(this.rootDir, path) ||
          isPathWithinRoot(repository.top, path))) ||
      resolve(path) === repository.exclude
    );
  }

  private keptAnyway(full: string, rel: string, key: string): boolean {
    if (this.kept(full, rel)) return true;
    return (
      this.keptBelow !== null &&
      !this.sourceExtensions.has(extname(key)) &&
      this.keptBelow(key)
    );
  }

  skips(full: string, rel: string): boolean {
    if (!this.deciding) return false;
    const key = posixKey(rel);
    if (this.pulled.has(key) || this.awaited.has(key)) return false;
    const skipped =
      (this.ignored?.(key) ?? false) ||
      this.checkoutOf(full) !== null ||
      this.ignoredSinceWalk(key);
    return skipped && !this.keptAnyway(full, rel, key);
  }

  walkSkips(full: string, rel: string): boolean {
    const skipped = this.skips(full, rel);
    if (!skipped) return false;
    const key = posixKey(rel);
    const checkout = this.checkoutOf(full);
    if (
      checkout !== null &&
      !(this.ignored?.(key) ?? false) &&
      !this.ignoredSinceWalk(key)
    ) {
      this.enteredCheckouts.add(posixKey(relative(this.rootDir, checkout)));
    } else {
      this.skipped.add(key);
    }
    return true;
  }

  skipsDirectory(full: string, rel: string): boolean {
    if (!this.deciding) return false;
    if (!this.isCheckout(full)) return false;
    if (this.keptAnyway(full, rel, posixKey(rel))) return false;
    this.skippedCheckouts.push(posixKey(rel));
    return true;
  }

  private isCheckout(dir: string): boolean {
    let checkout = this.checkouts.get(dir);
    if (checkout === undefined) {
      checkout = existsSync(join(dir, '.git'));
      this.checkouts.set(dir, checkout);
    }
    return checkout;
  }

  private checkoutOf(full: string): string | null {
    if (!isPathWithinRoot(this.rootDir, full)) return null;
    for (
      let dir = dirname(full);
      dir.length > this.rootDir.length;
      dir = dirname(dir)
    ) {
      if (this.isCheckout(dir)) return dir;
    }
    return null;
  }

  private ignoredSinceWalk(key: string): boolean {
    if (this.ignored === null || this.walked === null || this.walked.has(key)) {
      return false;
    }
    let ignored = this.sinceWalk.get(key);
    if (ignored === undefined) {
      ignored = gitIgnoresNow(this.rootDir, key);
      this.sinceWalk.set(key, ignored);
    }
    return ignored;
  }

  readings(
    order: ExtensionOrder,
    excluded: (full: string, rel: string) => boolean
  ): Pick<HostReadings, 'skipped' | 'missing'> | undefined {
    if (!this.deciding) return undefined;
    const awaited = new Set<string>();
    this.awaited = awaited;
    return {
      skipped: (rel) => {
        const full = resolve(this.rootDir, rel);
        return !excluded(full, rel) && this.skips(full, rel);
      },
      missing: (base) => {
        for (const candidate of specifierCandidates(base.split('?')[0], {
          policy: order,
        })) {
          awaited.add(candidate);
        }
      },
    };
  }

  summary(rounds: number, earlierMs: number): string | null {
    if (this.open?.why === 'rounds') {
      return (
        `git: files git keeps out were still imported after ${rounds - 1} ` +
        `rounds, so this pass analysed every file git ignores`
      );
    }
    if (this.open?.why === 'load') {
      const { sites, hostLists } = this.open;
      const named = `${sites[0]}${sites.length > 1 ? ` (+${sites.length - 1} more)` : ''}`;
      return hostLists
        ? `git: the host cannot list exactly what ${named} loads, and it may ` +
            `load a file git keeps out, so this pass analysed every file git ignores`
        : `git: this host lists no computed load exactly (it bundles nothing), ` +
            `so ${named} may load a file git keeps out, and this pass analysed ` +
            `every file git ignores`;
    }
    if (!this.authority) return null;
    const checkouts = new Set([
      ...this.skippedCheckouts,
      ...this.enteredCheckouts,
    ]);
    const paths = [...this.skipped].filter(
      (path) => !this.pulled.has(path) && !checkouts.has(path)
    );
    const parts = [
      ...(this.ignored === null || (paths.length === 0 && checkouts.size > 0)
        ? []
        : [
            paths.length === 0
              ? 'no path git ignores, since the walk met none'
              : `${paths.length} ${paths.length === 1 ? 'path' : 'paths'} git ignores (${topLevel(paths)})`,
          ]),
      ...(checkouts.size === 0
        ? []
        : [`checkouts of their own (${[...checkouts].sort().join(', ')})`]),
    ];
    if (parts.length === 0) return null;
    const pulled = this.pulledFiles();
    return (
      `git: skipped ${parts.join(' and ')}` +
      (pulled.length === 0
        ? ''
        : `; analysed ${pulled.length} an analysed file imports ` +
          `(${pulled.join(', ')}) in ${rounds} rounds, the earlier ones ` +
          `taking ${Math.round(earlierMs)}ms`)
    );
  }
}
