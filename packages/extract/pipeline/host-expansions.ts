import { join } from 'node:path';

export interface RegexLiteral {
  source: string;
  flags: string;
}

export type StaticValue =
  | string
  | number
  | boolean
  | null
  | StaticValue[]
  | { [key: string]: StaticValue };

export type ListedArgs =
  | {
      quasis: string[];
      template: boolean;
      options: { [key: string]: StaticValue } | null;
      comments: string[];
    }
  | {
      dir: string;
      recursive: boolean | null;
      regExp: RegexLiteral | null;
      include: RegexLiteral | null;
      exclude: RegexLiteral | null;
      mode: string | null;
    }
  | {
      patterns: string[];
      options: { [key: string]: StaticValue } | null;
    };

export interface ListedLoad {
  importer: string;
  start: number;
  kind:
    | 'import'
    | 'require'
    | 'context'
    | 'webpackContext'
    | 'glob'
    | 'globEager';
  args: ListedArgs | null;
}

export function lineAtByte(source: Uint8Array, start: number): number | null {
  if (start > source.length) return null;
  let line = 1;
  for (let at = 0; at < start; at++) if (source[at] === 0x0a) line++;
  return line;
}

export function describeLoad(load: ListedLoad, line: number | null): string {
  const at = line === null ? load.importer : `${load.importer}:${line}`;
  const args = load.args;
  const quote = (text: string) => `'${text}'`;
  let call: string;
  if (args === null)
    call = `a ${load.kind} load whose argument is not written out`;
  else if ('patterns' in args) {
    const callee =
      load.kind === 'globEager' ? 'import.meta.globEager' : 'import.meta.glob';
    call = `${callee}(${args.patterns.map(quote).join(', ')})`;
  } else if ('quasis' in args) {
    const specifier = args.template
      ? `\`${args.quasis.join('${…}')}\``
      : args.quasis.map(quote).join(' + … + ');
    call = `${load.kind === 'require' ? 'require' : 'import'}(${specifier})`;
  } else {
    const regex = (literal: RegexLiteral) =>
      `/${literal.source}/${literal.flags}`;
    if (load.kind === 'webpackContext') {
      const options = [
        args.recursive === null ? null : `recursive: ${args.recursive}`,
        args.regExp === null ? null : `regExp: ${regex(args.regExp)}`,
        args.include === null ? null : `include: ${regex(args.include)}`,
        args.exclude === null ? null : `exclude: ${regex(args.exclude)}`,
        args.mode === null ? null : `mode: ${quote(args.mode)}`,
      ].filter((option) => option !== null);
      call = `import.meta.webpackContext(${quote(args.dir)}${options.length === 0 ? '' : `, { ${options.join(', ')} }`})`;
    } else {
      call = `require.context(${quote(args.dir)}${args.recursive === null ? '' : `, ${args.recursive}`}${args.regExp === null ? '' : `, ${regex(args.regExp)}`}${args.mode === null ? '' : `, ${quote(args.mode)}`})`;
    }
  }
  return `${at} ${call}`;
}

export interface ExpandedPath {
  path: string;
  query: string;
}

export interface HostLoadExpander {
  expand(
    load: ListedLoad,
    rootDir: string,
    realpaths?: Map<string, string>
  ): readonly ExpandedPath[] | undefined;
}

export interface HostExpansion {
  importer: string;
  start: number;
  closed: boolean;
  files: Array<{
    path: string;
    status: 'analysed' | 'opaque' | 'unanalysed';
  }>;
}

export function hostExpansions(
  loads: readonly ListedLoad[],
  rootDir: string,
  analysed: ReadonlySet<string>,
  expander: HostLoadExpander,
  isAsset: ((file: string, query: string) => boolean) | undefined,
  adapted?: ReadonlyMap<string, readonly string[]>
): HostExpansion[] {
  const expansions: HostExpansion[] = [];
  const realpaths = new Map<string, string>();
  for (const load of loads) {
    const expanded = expander.expand(load, rootDir, realpaths);
    if (expanded === undefined) continue;
    const files = new Map<string, HostExpansion['files'][number]>();
    for (const { path, query } of expanded) {
      const children =
        query === ''
          ? (adapted?.get(path) ?? []).filter((child) => analysed.has(child))
          : [];
      if (children.length > 0) {
        for (const child of children) {
          files.set(child, { path: child, status: 'analysed' });
        }
        continue;
      }
      const opaque = isAsset?.(join(rootDir, path), query) ?? false;
      const status =
        query === '' && analysed.has(path)
          ? 'analysed'
          : opaque
            ? 'opaque'
            : 'unanalysed';
      const key = `${path}${query}`;
      files.set(key, { path: status === 'analysed' ? path : key, status });
    }
    expansions.push({
      importer: load.importer,
      start: load.start,
      closed: true,
      files: [...files.values()],
    });
  }
  return expansions;
}
