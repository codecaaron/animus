import { readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, posix, relative, resolve, sep } from 'node:path';

import type {
  ExpandedPath,
  HostLoadExpander,
  ListedLoad,
  RegexLiteral,
} from './host-expansions';

export interface WebpackResolveReading {
  extensions: readonly string[];
  mainFiles: readonly string[];
  modules: ReadonlyArray<string | readonly string[]>;
  fullySpecified: boolean;
  enforceExtension: boolean;
  aliasNames: readonly string[];
  symlinks: boolean | undefined;
}

interface Context {
  dir: string;
  recursive: boolean;
  regExp: RegExp;
  include: RegExp | undefined;
  exclude: RegExp | undefined;
  query: string;
  category: 'esm' | 'commonjs';
}

function quoteMeta(text: string): string {
  return text.replace(/[-[\]\\/{}()*+?.^$|]/g, '\\$&');
}

function regex(literal: RegexLiteral | null): RegExp | undefined | null {
  if (literal === null) return undefined;
  if (/[gy]/.test(literal.flags)) return null;
  try {
    return new RegExp(literal.source, literal.flags);
  } catch {
    return null;
  }
}

function splitContextFromPrefix(prefix: string): {
  context: string;
  prefix: string;
} {
  const at = prefix.lastIndexOf('/');
  return at >= 0
    ? { context: prefix.slice(0, at), prefix: `.${prefix.slice(at)}` }
    : { context: '.', prefix };
}

function contextDir(importerDir: string, context: string): string | undefined {
  return context === '.' ||
    context.startsWith('./') ||
    context.startsWith('../')
    ? resolve(importerDir, context)
    : undefined;
}

const SELECTING_COMMENT = /webpack(?:Include|Exclude|Ignore)\b/;

function specifierContext(
  load: ListedLoad,
  importerDir: string
): Context | undefined {
  const { args } = load;
  if (args === null || !('quasis' in args)) return undefined;
  if (args.options !== null) return undefined;
  if (args.comments.some((comment) => SELECTING_COMMENT.test(comment))) {
    return undefined;
  }
  const { quasis, template } = args;
  if (quasis.length < 2 || (!template && quasis.length > 2)) return undefined;
  const { context, prefix } = splitContextFromPrefix(quasis[0]!);
  const postfixRaw = quasis[quasis.length - 1]!;
  if (postfixRaw.includes('#')) return undefined;
  const at = postfixRaw.indexOf('?');
  const postfix = at === -1 ? postfixRaw : postfixRaw.slice(0, at);
  const query = at === -1 ? '' : postfixRaw.slice(at);
  const inner = template
    ? quasis
        .slice(1, -1)
        .map((quasi) => `${quoteMeta(quasi)}.*`)
        .join('')
    : '';
  const dir = contextDir(importerDir, context);
  if (dir === undefined) return undefined;
  return {
    dir,
    recursive: true,
    regExp: new RegExp(`^${quoteMeta(prefix)}.*${inner}${quoteMeta(postfix)}$`),
    include: undefined,
    exclude: undefined,
    query,
    category: load.kind === 'require' ? 'commonjs' : 'esm',
  };
}

function directContext(
  load: ListedLoad,
  importerDir: string
): Context | undefined {
  const { args } = load;
  if (args === null || !('dir' in args)) return undefined;
  const regExp = regex(args.regExp);
  const include = regex(args.include);
  const exclude = regex(args.exclude);
  if (regExp === null || include === null || exclude === null) {
    return undefined;
  }
  const dir = contextDir(importerDir, args.dir);
  if (dir === undefined) return undefined;
  return {
    dir,
    recursive: args.recursive ?? true,
    regExp: regExp ?? /^\.\/.*$/,
    include,
    exclude,
    query: '',
    category: load.kind === 'context' ? 'commonjs' : 'esm',
  };
}

function isModuleGroup(
  modules: string | readonly string[]
): modules is readonly string[] {
  return Array.isArray(modules);
}

function alternatives(
  context: string,
  request: string,
  reading: WebpackResolveReading
): string[] {
  let items = [request];
  if (!reading.fullySpecified) {
    const extended: string[] = [];
    for (const item of items) {
      for (const extension of reading.extensions) {
        if (item.endsWith(extension)) {
          extended.push(item.slice(0, -extension.length));
        }
      }
      if (!reading.enforceExtension) extended.push(item);
    }
    items = [];
    for (const item of extended) {
      for (const mainFile of reading.mainFiles) {
        if (item.endsWith(`/${mainFile}`)) {
          items.push(item.slice(0, -mainFile.length));
          items.push(item.slice(0, -mainFile.length - 1));
        }
      }
      items.push(item);
    }
  }
  const requests: string[] = [];
  for (const item of items) {
    let hidden = false;
    for (const modules of reading.modules) {
      if (isModuleGroup(modules)) {
        for (const name of modules) {
          if (item.startsWith(`./${name}/`)) {
            requests.push(item.slice(name.length + 3));
            hidden = true;
          }
        }
      } else {
        const dir = modules.replace(/\\/g, '/');
        const full = context.replace(/\\/g, '/') + item.slice(1);
        if (full.startsWith(dir)) requests.push(full.slice(dir.length + 1));
      }
    }
    if (!hidden) requests.push(item);
  }
  return requests;
}

function contextFiles(
  context: Context,
  reading: WebpackResolveReading
): string[] {
  const files: string[] = [];
  const visit = (dir: string, visited: ReadonlySet<string>) => {
    const real = realpathSync(dir);
    const names = readdirSync(dir).map((name) => name.normalize('NFC'));
    if (visited.has(real)) return;
    const inside = new Set(visited).add(real);
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const path = `${dir}${sep}${name}`;
      if (context.exclude?.test(path)) continue;
      const stat = statSync(path);
      if (stat.isDirectory()) {
        if (context.recursive) visit(path, inside);
      } else if (
        stat.isFile() &&
        (!context.include || context.include.test(path))
      ) {
        const request = `.${path.slice(context.dir.length).replace(/\\/g, '/')}`;
        const requests = alternatives(context.dir, request, reading);
        if (requests.some((alternative) => context.regExp.test(alternative))) {
          files.push(reading.symlinks ? realpathSync(path) : path);
        }
      }
    }
  };
  visit(context.dir, new Set());
  return files.sort();
}

export function webpackLoadExpander(
  resolveReading: (
    category: 'esm' | 'commonjs'
  ) => WebpackResolveReading | undefined,
  wrappedDefaults: boolean
): HostLoadExpander {
  return {
    expand(load: ListedLoad, rootDir: string): ExpandedPath[] | undefined {
      const importerDir = dirname(resolve(rootDir, load.importer));
      let context: Context | undefined;
      if (load.kind === 'import' || load.kind === 'require') {
        context = wrappedDefaults
          ? specifierContext(load, importerDir)
          : undefined;
      } else if (load.kind === 'context' || load.kind === 'webpackContext') {
        context = directContext(load, importerDir);
      }
      if (context === undefined) return undefined;
      const reading = resolveReading(context.category);
      if (
        reading === undefined ||
        reading.aliasNames.length > 0 ||
        reading.symlinks === undefined
      ) {
        return undefined;
      }
      let files: string[];
      let base: string;
      try {
        files = contextFiles(context, reading);
        base = reading.symlinks ? realpathSync(rootDir) : rootDir;
      } catch {
        return undefined;
      }
      return files.map((file) => ({
        path: relative(base, file).split(sep).join(posix.sep),
        query: context.query,
      }));
    },
  };
}

export type WebpackRuleEntry =
  | WebpackRuleReading
  | string
  | false
  | 0
  | null
  | undefined;

export interface WebpackRuleReading {
  resolve?: object;
  parser?: object;
  rules?: ReadonlyArray<WebpackRuleEntry>;
  oneOf?: ReadonlyArray<WebpackRuleEntry>;
}

function isRule(rule: WebpackRuleEntry): rule is WebpackRuleReading {
  return rule instanceof Object;
}

function everyRule(
  rules: ReadonlyArray<WebpackRuleEntry>
): WebpackRuleReading[] {
  return rules
    .filter(isRule)
    .flatMap((rule) => [
      rule,
      ...everyRule(rule.rules ?? []),
      ...everyRule(rule.oneOf ?? []),
    ]);
}

export interface WebpackOptionsReading {
  rules: ReadonlyArray<WebpackRuleEntry>;
  defaultRulesAreWebpacks: boolean;
  wrappedDefaults: boolean;
}

export function webpackHostExpander(reading: {
  resolveReading: (
    category: 'esm' | 'commonjs'
  ) => WebpackResolveReading | undefined;
  options: () => WebpackOptionsReading;
}): HostLoadExpander {
  return {
    expand(load, rootDir) {
      let options: WebpackOptionsReading;
      try {
        options = reading.options();
      } catch {
        return undefined;
      }
      const unread = everyRule(options.rules).some(
        (rule) =>
          rule.resolve !== undefined ||
          Object.keys(rule.parser ?? {}).some((key) => key.includes('Context'))
      );
      if (unread || !options.defaultRulesAreWebpacks) return undefined;
      return webpackLoadExpander(
        reading.resolveReading,
        options.wrappedDefaults
      ).expand(load, rootDir);
    },
  };
}
