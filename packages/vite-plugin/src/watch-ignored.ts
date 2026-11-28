import { PACKAGE_SRC_EXCLUDES } from '@animus-ui/extract/pipeline';

function literal(path: string): string {
  return path.replace(/\\/g, '/').replace(/[()[\]{}*?!+@|]/g, '[$&]');
}

export function kitWatchNegations(roots: readonly string[]): string[] {
  const excluded = PACKAGE_SRC_EXCLUDES.map((name) => `*${literal(name)}`).join(
    '|'
  );
  return roots.map((root) => `!${literal(root)}*(/(?!${excluded})*)`);
}
