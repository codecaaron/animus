import MagicString, { Bundle } from 'magic-string';
import { createHash } from 'node:crypto';
import { dirname, join, relative, sep } from 'node:path';

import { readSheet } from './sheet';

import type { ImportStatement, Sheet } from './sheet';

export type Severity = 'error' | 'warning' | 'info';

export interface LayergateDiagnostic {
  code: string;
  severity: Severity;
  message: string;
  file?: string;
  line?: number;
  column?: number;
}

export interface ParsedSheet {
  text: string;
  sheet: Sheet;
}

export interface CompileOptions {
  layer: string;
  order: readonly string[];
  resolve(
    specifier: string,
    importer: string
  ): Promise<string | null> | string | null;
  read(file: string): Promise<string> | string;
  quarantined?(file: string): boolean;
  owns?(file: string): boolean;
  delivery?: string;
  url?(target: string): string;
  base?: string;
  remote?: 'hoist' | 'refuse';
  map?: boolean;
  cache?: Map<string, ParsedSheet>;
}

export interface CompiledUnit {
  css: string;
  map: ReturnType<Bundle['generateMap']> | null;
  files: string[];
  layered: boolean;
  diagnostics: LayergateDiagnostic[];
}

interface Frame {
  kind: 'media' | 'supports' | 'layer';
  text: string;
}

const open = (frame: Frame) =>
  frame.kind === 'media'
    ? `@media ${frame.text} {\n`
    : frame.kind === 'supports'
      ? `@supports (${frame.text}) {\n`
      : `@layer ${frame.text} {\n`;

const isRemote = (url: string) => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url);

const isLocationFree = (url: string) =>
  url === '' || /^(?:[a-z][a-z0-9+.-]*:|\/|#|%23)/i.test(url);

const quoted = (url: string) =>
  `"${url.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\a ')}"`;

function candidates(url: string): string[] {
  if (url.startsWith('~')) return [url.slice(1)];
  if (url.startsWith('.') || url.startsWith('/')) return [url];
  return [`./${url}`, url];
}

function locator(text: string) {
  const starts = [0];
  for (let at = 0; at < text.length; at++)
    if (text[at] === '\n') starts.push(at + 1);
  return (offset: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid]! <= offset) low = mid;
      else high = mid - 1;
    }
    return { line: low + 1, column: offset - starts[low]! + 1 };
  };
}

function splitSuffix(url: string): [string, string] {
  const at = url.search(/[?#]/);
  return at === -1 ? [url, ''] : [url.slice(0, at), url.slice(at)];
}

function importFrames(
  statement: ImportStatement,
  anonymous: () => string
): Frame[] {
  const frames: Frame[] = [];
  if (statement.media) frames.push({ kind: 'media', text: statement.media });
  if (statement.supports !== null)
    frames.push({ kind: 'supports', text: statement.supports });
  if (statement.layer.kind === 'named')
    frames.push({ kind: 'layer', text: statement.layer.name });
  else if (statement.layer.kind === 'anonymous')
    frames.push({ kind: 'layer', text: anonymous() });
  return frames;
}

function remoteImport(url: string, frames: Frame[]): string {
  const of = (kind: Frame['kind']) =>
    frames.filter((frame) => frame.kind === kind).map((frame) => frame.text);
  const [layers, supports, media] = [of('layer'), of('supports'), of('media')];
  return [
    `@import url(${quoted(url)})`,
    layers.length > 0 ? ` layer(${layers.join('.')})` : '',
    supports.length > 0
      ? ` supports(${supports.map((text) => `(${text})`).join(' and ')})`
      : '',
    media.length > 0 ? ` ${combinedMedia(media)}` : '',
    ';',
  ].join('');
}

function combinedMedia(media: string[]): string {
  return media.every((text) => text.startsWith('(') && !text.includes(','))
    ? media.join(' and ')
    : media.at(-1)!;
}

function layerPath(frames: Frame[]): string[] {
  return frames
    .filter((frame) => frame.kind === 'layer')
    .flatMap((frame) => frame.text.split('.'));
}

export async function compileUnit(
  roots: readonly string[],
  options: CompileOptions
): Promise<CompiledUnit> {
  const deliveryDir = dirname(options.delivery ?? roots[0]!);
  const url =
    options.url ??
    ((target: string) => relative(deliveryDir, target).split(sep).join('/'));
  const layered = new Set<string>();
  const optedOut = new Set<string>();
  const bundle = new Bundle({ separator: '' });
  const diagnostics: LayergateDiagnostic[] = [];
  const loaded = new Map<
    string,
    | (ParsedSheet & {
        source: MagicString;
        locate: ReturnType<typeof locator>;
      })
    | null
  >();
  const remote: string[] = [];
  const created = new Set<string>();
  const create = (path: string[]) => {
    for (let depth = 1; depth <= path.length; depth++) {
      const name = path.slice(0, depth).join('.');
      created.add(name);
    }
  };

  const report = (
    code: string,
    severity: Severity,
    message: string,
    file: string,
    at: number
  ) => {
    diagnostics.push({
      code,
      severity,
      message,
      file,
      ...loaded.get(file)!.locate(at),
    });
  };

  const anonymousName = (occurrence: string) => () =>
    `layergate-anonymous-${createHash('sha256').update(occurrence).digest('hex').slice(0, 10)}`;

  const reportEffects = (file: string, sheet: Sheet) => {
    const effect = (offsets: number[], code: string, what: string) => {
      if (offsets.length === 0) return;
      const them = offsets.length === 1 ? 'it' : 'them';
      report(
        code,
        'warning',
        `${offsets.length} ${what} kept: the quarantine layer does not hold ${them} back`,
        file,
        offsets[0]!
      );
    };
    effect(sheet.important, 'layergate.important', '!important declaration(s)');
    effect(sheet.keyframes, 'layergate.animation', '@keyframes rule(s)');
    effect(sheet.animations, 'layergate.animation', 'animation declaration(s)');
  };

  const reportFile = (file: string, sheet: Sheet, placed: boolean) => {
    for (const at of sheet.ignoredImports) {
      report(
        'layergate.ignored-import',
        'warning',
        '@import after other rules is ignored by browsers, and layergate leaves it as written',
        file,
        at
      );
    }
    if (placed && sheet.namespaces.length > 0) {
      report(
        'layergate.namespace',
        'error',
        '@namespace applies to a whole stylesheet, which layergate cannot place yet',
        file,
        sheet.namespaces[0]!
      );
    }
  };

  const load = async (file: string) => {
    if (loaded.has(file)) return loaded.get(file)!;
    let entry = null;
    try {
      let parsed = options.cache?.get(file);
      if (!parsed) {
        const text = String(await options.read(file));
        parsed = { text, sheet: readSheet(text) };
        options.cache?.set(file, parsed);
      }
      const source = new MagicString(parsed.text);
      const kept = !options.url && dirname(file) === deliveryDir;
      for (const reference of kept ? [] : parsed.sheet.urls) {
        if (isLocationFree(reference.url) || isRemote(reference.url)) continue;
        const [path, suffix] = splitSuffix(reference.url);
        const rebased = url(join(dirname(file), path)) + suffix;
        if (rebased === reference.url) continue;
        source.overwrite(
          reference.start,
          reference.end,
          reference.kind === 'token'
            ? `url(${quoted(rebased)})`
            : quoted(rebased)
        );
      }
      for (const [from, to] of parsed.sheet.removed) source.remove(from, to);
      entry = { ...parsed, source, locate: locator(parsed.text) };
    } catch (error) {
      diagnostics.push({
        code: 'layergate.unreadable',
        severity: 'error',
        message: `cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`,
        file,
      });
    }
    loaded.set(file, entry);
    return entry;
  };

  const emit = (file: string, frames: Frame[], from: number, to: number) => {
    const entry = loaded.get(file)!;
    let content = false;
    let at = from;
    for (const [start, end] of entry.sheet.removed) {
      if (end <= at || start >= to) continue;
      content ||= /\S/.test(entry.text.slice(at, start));
      at = end;
    }
    if (!content && !/\S/.test(entry.text.slice(at, to))) return;
    if (frames.length > 0)
      bundle.addSource({ content: new MagicString(frames.map(open).join('')) });
    bundle.addSource({ filename: file, content: entry.source.snip(from, to) });
    bundle.addSource({
      content: new MagicString(`\n${'}\n'.repeat(frames.length)}`),
    });
  };

  const visit = async (
    file: string,
    frames: Frame[],
    stack: string[],
    occurrence: string,
    insideOwned: boolean
  ) => {
    const first = !loaded.has(file);
    const entry = await load(file);
    if (!entry) return;
    const owned = insideOwned || (options.owns?.(file) ?? true);
    const quarantined = owned && (options.quarantined?.(file) ?? true);
    if (owned && !quarantined) optedOut.add(file);
    if (first) reportFile(file, entry.sheet, quarantined || stack.length > 1);
    if (quarantined && !layered.has(file)) {
      layered.add(file);
      reportEffects(file, entry.sheet);
    }
    const own: Frame[] = quarantined
      ? [{ kind: 'layer', text: options.layer }, ...frames]
      : frames;
    const ownPath = layerPath(own);
    const createLayers = (from: number, to: number) => {
      for (const { at, names } of entry.sheet.layers) {
        if (at >= from && at < to)
          for (const name of names) create([...ownPath, ...name.split('.')]);
      }
    };
    create(ownPath);
    let cursor = 0;
    for (const [index, statement] of entry.sheet.imports.entries()) {
      createLayers(cursor, statement.start);
      emit(file, own, cursor, statement.start);
      cursor = statement.end;
      const added = importFrames(
        statement,
        anonymousName(`${occurrence}/${index}`)
      );
      if (isRemote(statement.url)) {
        const chain = [...own, ...added];
        if (
          options.remote === 'refuse' &&
          chain.some((frame) => frame.kind !== 'media')
        ) {
          report(
            'layergate.remote',
            'error',
            `@import "${statement.url}" is remote, and this host cannot load it inside a layer: vendor the sheet locally, or opt this file out explicitly if unlayered is acceptable`,
            file,
            statement.start
          );
          continue;
        }
        const media = chain.filter((frame) => frame.kind === 'media').length;
        const kept =
          media > 1
            ? `; its ${media} media conditions are joined where each is a bare condition, else only the innermost is kept`
            : '';
        report(
          'layergate.remote',
          'warning',
          `@import "${statement.url}" stays remote, so its contents are not inspected${kept}`,
          file,
          statement.start
        );
        create(layerPath(chain));
        remote.push(remoteImport(statement.url, chain));
        continue;
      }
      let child: string | null = null;
      for (const candidate of candidates(statement.url)) {
        child = await options.resolve(candidate, file);
        if (child) break;
      }
      if (!child) {
        report(
          'layergate.unresolved',
          'error',
          `cannot resolve @import "${statement.url}"`,
          file,
          statement.start
        );
      } else if (stack.includes(child)) {
        report(
          'layergate.cycle',
          'warning',
          `@import "${statement.url}" imports a stylesheet already being imported; skipped`,
          file,
          statement.start
        );
      } else {
        await visit(
          child,
          [...frames, ...added],
          [...stack, child],
          `${occurrence}/${index}`,
          owned
        );
      }
    }
    createLayers(cursor, entry.text.length);
    emit(file, own, cursor, entry.text.length);
  };

  for (const root of roots) {
    const name = relative(options.base ?? deliveryDir, root)
      .split(sep)
      .join('/');
    await visit(root, [], [root], name, false);
  }

  bundle.prepend(
    [
      `@layer ${options.order.join(', ')};\n`,
      ...(remote.length > 0 ? [`@layer ${[...created].join(', ')};\n`] : []),
      ...remote.map((line) => `${line}\n`),
    ].join('')
  );
  for (const file of optedOut) {
    diagnostics.push({
      code: 'layergate.opt-out',
      severity: 'info',
      message: `opted out: its own rules stay outside @layer ${options.layer}`,
      file,
    });
  }
  return {
    css: bundle.toString(),
    map:
      options.map === false
        ? null
        : bundle.generateMap({ hires: 'boundary', includeContent: true }),
    files: [...loaded.keys()],
    layered: layered.size > 0,
    diagnostics,
  };
}
