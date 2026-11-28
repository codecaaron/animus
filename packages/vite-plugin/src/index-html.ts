import { outputEvidence } from '@animus-ui/extract/pipeline';
import { posix } from 'path';

import { BRIDGE_SCRIPT_SRC, SPLIT_STYLESHEET_MARKER_RE } from './constants';

import type { PluginContext } from './context';
import type { HtmlTagDescriptor, Rolldown } from 'vite';

const LINK_TAG_RE = /<link\b[^>]*>/gi;
const ANIMUS_PRELOAD_MARKER = 'data-animus-preload';
const MARKER_RE = /\sdata-animus-preload(?=[\s=/>])/i;
const REL_RE = /\srel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const HREF_RE = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

function attribute(tag: string, re: RegExp): string | undefined {
  const match = re.exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

function* preloadLinks(html: string): Generator<[tag: string, href: string]> {
  for (const [tag] of html.matchAll(LINK_TAG_RE)) {
    const rel = attribute(tag, REL_RE)?.toLowerCase().split(/\s+/) ?? [];
    const href = attribute(tag, HREF_RE);
    if (rel.includes('preload') && href !== undefined) yield [tag, href];
  }
}

const ENTITY_RE = /&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi;
const NAMED_ENTITIES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
]);

function attributeText(value: string): string {
  return value.replace(ENTITY_RE, (_, hex, decimal, named) =>
    named === undefined
      ? String.fromCodePoint(Number.parseInt(hex ?? decimal, hex ? 16 : 10))
      : NAMED_ENTITIES.get(named.toLowerCase())!
  );
}

export function duplicatedFontPreloads(
  html: string,
  pageUrl: string
): string[] {
  const resolved = (href: string) => {
    try {
      return new URL(attributeText(href), pageUrl).href;
    } catch {
      return href;
    }
  };
  const ours = new Map<string, string>();
  const others = new Set<string>();
  for (const [tag, href] of preloadLinks(html)) {
    if (MARKER_RE.test(tag)) ours.set(resolved(href), href);
    else others.add(resolved(href));
  }
  return [...ours].filter(([url]) => others.has(url)).map(([, href]) => href);
}

function preloadedHrefs(html: string): Set<string> {
  return new Set([...preloadLinks(html)].map(([, href]) => href));
}

const HEAD_SCAN_RE =
  /<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script\s*>|<\/head\s*>|<style\b|<(?:meta|link)\b[^>]*>/gi;

function headTagOffset(html: string): number {
  const open = /<head\b[^>]*>/i.exec(html);
  if (open === null) return -1;
  const start = open.index + open[0].length;
  let offset = start;
  for (const match of html.slice(start).matchAll(HEAD_SCAN_RE)) {
    const [element] = match;
    const lower = element.toLowerCase();
    if (lower.startsWith('</head') || lower.startsWith('<style')) break;
    if (lower.startsWith('<link')) {
      const rel = attribute(element, REL_RE)?.toLowerCase().split(/\s+/);
      if (rel?.includes('stylesheet')) break;
    } else if (
      lower.startsWith('<meta') &&
      (/\scharset\s*=/i.test(element) ||
        /\shttp-equiv\s*=\s*["']?content-type\b/i.test(element) ||
        /\sname\s*=\s*["']?viewport\b/i.test(element))
    ) {
      offset = start + match.index + element.length;
    }
  }
  return offset;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeTag({
  tag,
  attrs = {},
  children,
}: HtmlTagDescriptor): string {
  const serialized = Object.entries(attrs)
    .map(([key, value]) => {
      if (value === true) return ` ${key}`;
      if (value === false || value === undefined) return '';
      return ` ${key}="${escapeHtml(value)}"`;
    })
    .join('');
  if (tag === 'link' || tag === 'meta' || tag === 'base') {
    return `<${tag}${serialized}>`;
  }
  const body = Array.isArray(children) ? '' : (children ?? '');
  return `<${tag}${serialized}>${body}</${tag}>`;
}

export function injectHeadTags(
  html: string,
  tags: HtmlTagDescriptor[]
): string | HtmlTagDescriptor[] {
  const offset = headTagOffset(html);
  if (offset === -1) return tags;
  if (tags.length === 0) return html;
  const lineStart = html.lastIndexOf('\n', offset - 1) + 1;
  const indent = /^[ \t]*/.exec(html.slice(lineStart))![0];
  const inserted = tags
    .map((tag) => `\n${indent}${serializeTag(tag)}`)
    .join('');
  return html.slice(0, offset) + inserted + html.slice(offset);
}

function fontPreloadTags(
  ctx: PluginContext,
  html: string
): HtmlTagDescriptor[] {
  if (!ctx.served?.fontPreloads.length) return [];
  const existing = preloadedHrefs(html);
  const preloads = ctx.fontPreloads.filter(({ href }) => !existing.has(href));
  return preloads.map(({ href, type, fetchpriority }): HtmlTagDescriptor => {
    const attrs: NonNullable<HtmlTagDescriptor['attrs']> = {
      rel: 'preload',
      href,
      as: 'font',
    };
    if (type !== undefined) attrs.type = type;
    if (fetchpriority !== undefined) attrs.fetchpriority = fetchpriority;
    attrs.crossorigin = true;
    attrs[ANIMUS_PRELOAD_MARKER] = true;
    return { tag: 'link', attrs, injectTo: 'head-prepend' };
  });
}

export function buildIndexHtmlTags(
  ctx: PluginContext,
  html = ''
): HtmlTagDescriptor[] {
  const tags: HtmlTagDescriptor[] = [];

  const bootstrap = ctx.options.appearanceBootstrap;
  if (bootstrap?.code) {
    tags.push({
      tag: 'script',
      attrs: { 'data-animus-bootstrap': '' },
      children: bootstrap.code,
      injectTo: 'head-prepend',
    });
  }

  if (ctx.layerDeclaration) {
    tags.push({
      tag: 'style',
      attrs: { 'data-animus-layers': '' },
      children: ctx.layerDeclaration,
      injectTo: 'head-prepend',
    });
  }

  tags.push(...fontPreloadTags(ctx, html));

  if (!ctx.isProd) {
    tags.push({
      tag: 'script',
      attrs: {
        type: 'module',
        src: BRIDGE_SCRIPT_SRC,
        'data-animus-bridge': '',
      },
      injectTo: 'head-prepend',
    });
  }

  return tags;
}

function builtUrl(ctx: PluginContext, page: string, fileName: string): string {
  let relative = ctx.base === '' || ctx.base === './';
  const rendered = ctx.renderBuiltUrl?.(fileName, {
    hostId: page,
    hostType: 'html',
    type: 'asset',
    ssr: false,
  });
  if (rendered instanceof Object) {
    if (rendered.runtime !== undefined) {
      throw new Error(
        `[animus-extract] renderBuiltUrl returned { runtime } for ${fileName}, which a page's <link> cannot load`
      );
    }
    if (rendered.relative !== undefined) relative = rendered.relative;
  } else if (rendered) {
    return rendered;
  }
  if (relative) {
    return `${posix.join(posix.relative(page, '').slice(0, -2), './')}${fileName}`;
  }
  return `${decodeURI(ctx.base).replace(/\/$/, '')}/${fileName}`;
}

function linkingInstead(tag: string, href: string, attributes = ''): string {
  return tag
    .replace(HREF_RE, ` href="${escapeHtml(href)}"`)
    .replace(/\s*\/?>$/, `${attributes}>`);
}

export function sliceIdOf(
  file: Rolldown.OutputAsset | Rolldown.OutputChunk,
  sliceIds: readonly string[]
): string | undefined {
  if (file.type !== 'asset') return undefined;
  return sliceIds.find((slice) =>
    file.originalFileNames.some((name) => name.endsWith(slice))
  );
}

export function replaceInOrder(
  imported: Set<string>,
  replacement: (css: string) => readonly string[]
): void {
  const sequence = [...imported].flatMap(replacement);
  imported.clear();
  for (const css of sequence) imported.add(css);
}

export function placeStylesheetSlices(
  ctx: PluginContext,
  bundle: Rolldown.OutputBundle,
  sliceIds: readonly string[],
  manifests: ReadonlySet<string>,
  emitAsset: (name: string, source: string) => string,
  replace?: (file: Rolldown.OutputAsset) => string | null
): void {
  const fileOf = new Map<string, string>();
  const pages: Rolldown.OutputAsset[] = [];
  const carriers: Rolldown.OutputAsset[] = [];
  for (const file of Object.values(bundle)) {
    if (file.type !== 'asset') continue;
    if (file.fileName.endsWith('.html')) pages.push(file);
    if (
      file.fileName.endsWith('.css') &&
      SPLIT_STYLESHEET_MARKER_RE.test(String(file.source))
    ) {
      carriers.push(file);
    }
    const id = sliceIdOf(file, sliceIds);
    if (id === undefined) continue;
    const replacement = replace?.(file);
    if (replacement === undefined || replacement === null) {
      fileOf.set(id, file.fileName);
      continue;
    }
    delete bundle[file.fileName];
    fileOf.set(id, replacement);
  }
  const slices = sliceIds.map((id) => {
    const fileName = fileOf.get(id);
    if (fileName === undefined) {
      throw new Error(
        `[animus-extract] stylesheets: 'split' emitted ${id}, and the bundle holds no file for it, so the stylesheet would load without it.`
      );
    }
    return fileName;
  });
  if (carriers.length === 0) {
    for (const fileName of slices) delete bundle[fileName];
    return;
  }
  if (carriers.length > 1) {
    throw new Error(
      `[animus-extract] stylesheets: 'split' found Animus's stylesheet in ${carriers.map((file) => file.fileName).join(' and ')}, and places it once.`
    );
  }
  const carrier = carriers[0]!;
  const text = String(carrier.source);
  const marker = SPLIT_STYLESHEET_MARKER_RE.exec(text)!;
  const before = text.slice(0, marker.index);
  const after = text.slice(marker.index + marker[0].length);
  const precedes = before.trim() !== '';
  const follows = after.trim() !== '';
  carrier.source = precedes ? before : after;
  const rest =
    precedes && follows
      ? emitAsset(carrier.names[0] ?? 'index.css', after)
      : null;
  const sequence: Array<string | null> = [
    ...(precedes ? [null] : []),
    ...slices,
    ...(follows ? [rest] : []),
  ];
  let linked = false;
  for (const page of pages) {
    const html = Buffer.from(page.source).toString('utf8');
    const carrierUrl = builtUrl(ctx, page.fileName, carrier.fileName);
    const placed = html.replace(LINK_TAG_RE, (tag, offset: number) => {
      const rel = attribute(tag, REL_RE)?.toLowerCase().split(/\s+/) ?? [];
      const href = attribute(tag, HREF_RE);
      if (!rel.includes('stylesheet') || href === undefined) return tag;
      if (attributeText(href) !== carrierUrl) return tag;
      linked = true;
      const lineStart = html.lastIndexOf('\n', offset - 1) + 1;
      const indent = /^[ \t]*/.exec(html.slice(lineStart))![0];
      return sequence
        .map((fileName) =>
          fileName === null
            ? tag
            : linkingInstead(
                tag,
                builtUrl(ctx, page.fileName, fileName),
                fileName === rest ? '' : ' data-animus-stylesheet'
              )
        )
        .join(`\n${indent}`);
    });
    page.source = placed;
  }
  if (!linked) {
    throw new Error(
      `[animus-extract] stylesheets: 'split' links the stylesheet's files where a page links ${carrier.fileName}, which holds Animus's stylesheet, and no page links it: it loads with a lazy chunk, or the build has no HTML page. Import Animus's components from the page's entry, or leave \`stylesheets\` unset for one sheet.`
    );
  }
  if (!precedes && !follows) {
    dropEmptyCarrier(bundle, carrier.fileName, slices, manifests);
  }
}

function dropEmptyCarrier(
  bundle: Rolldown.OutputBundle,
  carrier: string,
  slices: readonly string[],
  manifests: ReadonlySet<string>
): void {
  const owners = new Map<string, Set<string>>();
  for (const file of Object.values(bundle)) {
    if (file.type === 'chunk' && file.viteMetadata?.importedCss.has(carrier)) {
      owners.set(file.fileName, file.viteMetadata.importedCss);
    }
  }
  if (mayPreload(bundle, owners) || namedOutside(bundle, carrier, manifests)) {
    return;
  }
  const relinked = new Map<Rolldown.OutputAsset, string>();
  for (const fileName of manifests) {
    const file = bundle[fileName];
    if (file?.type !== 'asset') continue;
    const source = relinkManifest(
      Buffer.from(file.source).toString('utf8'),
      carrier,
      slices
    );
    if (source === null) return;
    relinked.set(file, source);
  }
  for (const [file, source] of relinked) file.source = source;
  for (const imported of owners.values()) {
    replaceInOrder(imported, (css) => (css === carrier ? slices : [css]));
  }
  delete bundle[carrier];
}

function mayPreload(
  bundle: Rolldown.OutputBundle,
  owners: ReadonlyMap<string, unknown>
): boolean {
  for (const importer of Object.values(bundle)) {
    if (importer.type !== 'chunk') continue;
    const seen = new Set([importer.fileName]);
    const pending = [...importer.dynamicImports];
    for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
      if (seen.has(name)) continue;
      seen.add(name);
      const chunk = bundle[name];
      if (chunk?.type !== 'chunk' || owners.has(name)) return true;
      pending.push(...chunk.imports);
    }
  }
  return false;
}

function namedOutside(
  bundle: Rolldown.OutputBundle,
  carrier: string,
  manifests: ReadonlySet<string>
): boolean {
  const names = [posix.basename(carrier), encodeURI(posix.basename(carrier))];
  const { texts, unreadable } = outputEvidence(
    Object.values(bundle).flatMap((file) =>
      file.type === 'asset' && !manifests.has(file.fileName)
        ? [{ fileName: file.fileName, bytes: Buffer.from(file.source) }]
        : []
    ),
    new Set([carrier])
  );
  return (
    unreadable !== null ||
    texts.some(({ text }) => names.some((name) => text.includes(name)))
  );
}

type ViteManifest = Record<string, string[] | { file: string; css?: string[] }>;

function relinkManifest(
  source: string,
  carrier: string,
  slices: readonly string[]
): string | null {
  const relinkList = (urls: string[]) =>
    urls.flatMap((url) => {
      if (!url.endsWith(carrier)) return [url];
      const base = url.slice(0, -carrier.length);
      return base === '' || base.endsWith('/')
        ? slices.map((slice) => base + slice)
        : [url];
    });
  const manifest: ViteManifest = JSON.parse(source);
  for (const [key, entry] of Object.entries(manifest)) {
    if (Array.isArray(entry)) {
      manifest[key] = relinkList(entry);
    } else if (entry.file === carrier) {
      delete manifest[key];
    } else if (entry.css) {
      entry.css = relinkList(entry.css);
    }
  }
  const relinked = JSON.stringify(manifest, null, 2);
  return relinked.includes(`${JSON.stringify(carrier).slice(1, -1)}"`)
    ? null
    : relinked;
}
