import { isExcludedPackageRelativePath } from '@animus-ui/extract/pipeline';
import { sep } from 'path';

export type WatchIgnoreEntry = string | RegExp;

export type WatchIgnoreMatcher = (path: string) => boolean;

export type WatchIgnored =
  | WatchIgnoreEntry
  | WatchIgnoreEntry[]
  | WatchIgnoreMatcher
  | null
  | undefined;

export interface WatchOptions {
  ignored?: WatchIgnored;
}

const isWatchIgnoreString = (ignored: WatchIgnored): ignored is string =>
  typeof ignored === 'string';

const isWatchIgnoreMatcher = (
  ignored: WatchIgnored
): ignored is WatchIgnoreMatcher => typeof ignored === 'function';

function globSource(glob: string): string {
  let source = '';
  let inGroup = false;
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index]!;
    switch (char) {
      case '/':
      case '$':
      case '^':
      case '+':
      case '.':
      case '(':
      case ')':
      case '=':
      case '!':
      case '|':
        source += `\\${char}`;
        break;
      case '?':
        source += '.';
        break;
      case '{':
        inGroup = true;
        source += '(';
        break;
      case '}':
        inGroup = false;
        source += ')';
        break;
      case ',':
        source += inGroup ? '|' : '\\,';
        break;
      case '*': {
        const before = glob[index - 1];
        let stars = 1;
        while (glob[index + 1] === '*') {
          stars += 1;
          index += 1;
        }
        const after = glob[index + 1];
        if (
          stars > 1 &&
          (before === '/' || before === undefined) &&
          (after === '/' || after === undefined)
        ) {
          source += '((?:[^/]*(?:/|$))*)';
          index += 1;
        } else {
          source += '([^/]*)';
        }
        break;
      }
      default:
        source += char;
    }
  }
  return `^${source}(?:$|\\/)`;
}

export function ignoredMatcher(ignored: WatchIgnored): WatchIgnoreMatcher {
  const slashed = (path: string) => path.replace(/\\/g, '/');
  if (ignored === undefined || ignored === null) return () => false;
  if (isWatchIgnoreMatcher(ignored)) return (path) => Boolean(ignored(path));
  if (ignored instanceof RegExp) return (path) => ignored.test(slashed(path));
  const entries = isWatchIgnoreString(ignored) ? [ignored] : ignored;
  const sources = entries
    .map((entry) =>
      entry instanceof RegExp
        ? entry.source
        : entry.length > 0
          ? globSource(entry)
          : null
    )
    .filter((source): source is string => source !== null);
  if (sources.length === 0) return () => false;
  const pattern = new RegExp(sources.join('|'));
  return (path) => pattern.test(slashed(path));
}

const comparable =
  process.platform === 'win32'
    ? (path: string) => path.toLowerCase()
    : (path: string) => path;

export function withinDirectories(
  directories: readonly string[]
): (path: string) => boolean {
  const prefixes = directories
    .map((dir) => comparable(dir.endsWith(sep) ? dir : dir + sep))
    .sort((a, b) => b.length - a.length);
  return (path) => {
    const key = comparable(path) + sep;
    const prefix = prefixes.find((candidate) => key.startsWith(candidate));
    return (
      prefix !== undefined &&
      !isExcludedPackageRelativePath(key.slice(prefix.length))
    );
  };
}
