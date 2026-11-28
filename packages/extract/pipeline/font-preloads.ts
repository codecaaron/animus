import { ASSET_PLACEHOLDER_PREFIX } from './asset-placeholders';
import { FONT_FACE_PRELOAD_COSTLY, severityFor } from './manifest-diagnostics';

import type { ManifestDiagnostic } from './manifest-diagnostics';
import type { ManifestFontPreload } from './manifest-schema';

export interface FontPreload {
  href: string;
  type?: string;
  faces?: PreloadedFontFace[];
  fetchpriority?: FetchPriority;
}

export type FetchPriority = 'high' | 'low' | 'auto';

export interface PreloadedFontFace {
  family: string;
  weight?: string;
  style?: string;
  unicodeRange?: string;
}

export function substituteFontPreloads(
  preloads: readonly FontPreload[] | undefined,
  urlBySpecifier: ReadonlyMap<string, string>
): FontPreload[] {
  return (preloads ?? []).map((preload) => {
    const href = preload.href.startsWith(ASSET_PLACEHOLDER_PREFIX)
      ? urlBySpecifier.get(preload.href.slice(ASSET_PLACEHOLDER_PREFIX.length))
      : undefined;
    return href === undefined ? preload : { ...preload, href };
  });
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

export function renderFontPreloads(
  preloads: readonly FontPreload[],
  options: { base?: string; exclude?: Iterable<string> } = {}
): string {
  const base =
    options.base === undefined ? '' : options.base.replace(/\/?$/, '/');
  const exclude = new Set(options.exclude ?? []);
  const resolved = preloads
    .map(({ href, type, fetchpriority }) => ({
      href: href.startsWith('./') ? `${base}${href.slice(2)}` : href,
      type,
      fetchpriority,
    }))
    .filter(({ href }) => !exclude.has(href));
  return resolved
    .map(({ href, type, fetchpriority }) => {
      const typed =
        type === undefined ? '' : ` type="${escapeAttribute(type)}"`;
      const prioritized =
        fetchpriority === undefined
          ? ''
          : ` fetchpriority="${escapeAttribute(fetchpriority)}"`;
      return `<link rel="preload" href="${escapeAttribute(href)}" as="font"${typed}${prioritized} crossorigin>`;
    })
    .join('\n');
}

export function fontPreloadsModule(preloads: readonly FontPreload[]): string {
  const entries = preloads.map(({ href, type, faces, fetchpriority }) => {
    const url = href.startsWith('./')
      ? `new URL(${JSON.stringify(href)}, import.meta.url).href`
      : JSON.stringify(href);
    const typed = type === undefined ? '' : `, type: ${JSON.stringify(type)}`;
    const declared =
      faces === undefined ? '' : `, faces: ${JSON.stringify(faces)}`;
    const prioritized =
      fetchpriority === undefined
        ? ''
        : `, fetchpriority: ${JSON.stringify(fetchpriority)}`;
    return `  { href: ${url}${typed}${declared}${prioritized} },\n`;
  });
  return `export default [\n${entries.join('')}];\n`;
}

export const COSTLY_FONT_PRELOAD_BYTES = 150 * 1024;

const FONT_FORMATS = new Map([
  ['font/woff2', 'WOFF2'],
  ['font/woff', 'WOFF'],
  ['font/ttf', 'TrueType'],
  ['font/otf', 'OpenType'],
]);

export function costlyFontPreloadDiagnostics(
  preloads: readonly ManifestFontPreload[] | undefined,
  selected: boolean,
  sizeOf: (specifier: string) => number | undefined
): ManifestDiagnostic[] {
  const diagnostics: ManifestDiagnostic[] = [];
  const remedy = selected
    ? 'leave the face out of `fontPreloads`'
    : 'drop `preload`';
  for (const { href, type, names } of preloads ?? []) {
    const format = type === undefined ? undefined : FONT_FORMATS.get(type);
    const specifier = href.startsWith(ASSET_PLACEHOLDER_PREFIX)
      ? href.slice(ASSET_PLACEHOLDER_PREFIX.length)
      : undefined;
    const size = specifier === undefined ? undefined : sizeOf(specifier);
    const compressed = format === 'WOFF2' || format === 'WOFF';
    if (compressed && (size === undefined || size <= COSTLY_FONT_PRELOAD_BYTES))
      continue;
    const file = (specifier ?? href).split(/[?#]/)[0]!.split('/').pop();
    const what = `${format === undefined ? 'a font of unknown format' : `a ${format} font`}${size === undefined ? '' : ` of ${Math.round(size / 1024)} KB`}`;
    for (const face of names) {
      diagnostics.push({
        file: 'system',
        component: face,
        kind: 'warn',
        message: `the font face preloads ${file}, ${what}: a preload competes with the critical CSS and JavaScript for first paint, so a large or uncompressed font delays it — preload a WOFF2 file, subset the font, or ${remedy}`,
        code: FONT_FACE_PRELOAD_COSTLY,
        severity: severityFor(FONT_FACE_PRELOAD_COSTLY),
      });
    }
  }
  return diagnostics;
}
