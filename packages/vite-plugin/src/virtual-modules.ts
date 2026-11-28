import {
  assembleStylesheet,
  reportSurvivingAssetPlaceholders,
  stableStringify,
  stripLeadingLayerDeclaration,
} from '@animus-ui/extract/pipeline';
import { createHash } from 'crypto';

import {
  RESOLVED_BRIDGE_ID,
  RESOLVED_COMPONENTS_ID,
  RESOLVED_CSS_ID,
  RESOLVED_FONT_PRELOADS_ID,
  RESOLVED_SLICE_IDS,
  RESOLVED_SYSTEM_PROPS_ID,
  SPLIT_STYLESHEET_MARKER,
  VIRTUAL_BRIDGE_ID,
  VIRTUAL_COMPONENTS_ID,
  VIRTUAL_CSS_ID,
  VIRTUAL_FONT_PRELOADS_ID,
  VIRTUAL_PREFIX,
  VIRTUAL_SYSTEM_PROPS_ID,
} from './constants';
import { postProcessCss } from './css';

import type { PluginContext } from './context';
import type { ManifestDiagnostic } from '@animus-ui/extract/pipeline';

function sheetRegistryHash(ctx: PluginContext): string {
  return createHash('md5')
    .update(stableStringify(ctx.options))
    .digest('hex')
    .slice(0, 8);
}

export function resolveVirtualId(
  ctx: PluginContext,
  id: string
): string | { id: string; moduleSideEffects: boolean } | null {
  if (id === VIRTUAL_CSS_ID) return RESOLVED_CSS_ID;
  if (id.startsWith(VIRTUAL_PREFIX) && RESOLVED_SLICE_IDS.has(`\0${id}`)) {
    return `\0${id}`;
  }
  if (id === VIRTUAL_COMPONENTS_ID) return RESOLVED_COMPONENTS_ID;
  if (id === VIRTUAL_BRIDGE_ID) return RESOLVED_BRIDGE_ID;
  if (id === VIRTUAL_SYSTEM_PROPS_ID) return RESOLVED_SYSTEM_PROPS_ID;
  if (id === VIRTUAL_FONT_PRELOADS_ID) return RESOLVED_FONT_PRELOADS_ID;

  const srcEntry = ctx.externalSourceEntries.get(id);
  if (srcEntry) {
    const moduleSideEffects = ctx.externalSourceSideEffects.get(id);
    return moduleSideEffects === undefined
      ? srcEntry
      : { id: srcEntry, moduleSideEffects };
  }

  return null;
}

function lightningOptions(ctx: PluginContext) {
  return {
    minify: ctx.options.minify ?? ctx.emissionProd,
    targets: ctx.lightning?.targets ?? {},
    features: ctx.lightning?.features,
    keepDirSelector: ctx.options.keepDirSelector,
    reportFailure: (diagnostic: ManifestDiagnostic) =>
      ctx.surfaceDiagnostics([diagnostic]),
  };
}

function checked(ctx: PluginContext, css: string): string {
  reportSurvivingAssetPlaceholders(
    css,
    (message) => ctx.warn(message),
    ctx.diagnosticPolicy()
  );
  return css;
}

export function stylesheetSource(ctx: PluginContext): string {
  const bridged = !ctx.isProd && Boolean(ctx.storedManifest);
  const { variables, body } = assembleStylesheet({
    layers: ctx.options.layers,
    variableCss: ctx.variableCss,
    globalCss: ctx.globalCss,
    componentCss: bridged ? undefined : ctx.resolvedComponentCss,
    split: true,
  });
  const lcssOpts = lightningOptions(ctx);
  if (bridged) lcssOpts.minify = false;
  const processedBody = postProcessCss(body, lcssOpts);
  if (ctx.isProd && !ctx.servedDirSelector) {
    ctx.servedDirSelector = processedBody.includes(':dir(');
  }
  return checked(ctx, [variables, processedBody].filter(Boolean).join('\n'));
}

export function loadVirtualModule(
  ctx: PluginContext,
  id: string,
  environmentName?: string
): string | null {
  if (id === RESOLVED_CSS_ID) {
    return ctx.splitsStylesheet
      ? SPLIT_STYLESHEET_MARKER
      : stylesheetSource(ctx);
  }

  if (id === RESOLVED_COMPONENTS_ID) {
    const componentCss = ctx.resolvedComponentCss;
    if (environmentName !== undefined) {
      ctx.servedComponentCss.set(environmentName, componentCss);
    }
    const strippedCss = stripLeadingLayerDeclaration(componentCss);
    const css = checked(
      ctx,
      postProcessCss(strippedCss, {
        ...lightningOptions(ctx),
        minify: false,
      })
    );
    const escaped = css
      .replace(/\\/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\$/g, '\\$');
    return `export default \`${escaped}\`;`;
  }

  if (id === RESOLVED_BRIDGE_ID) {
    const sheetHash = sheetRegistryHash(ctx);
    return `
import css from '${VIRTUAL_COMPONENTS_ID}';

const GLOBAL_KEY = '__animus_sheet_${sheetHash}__';
const named = (text) => text + '\\n/*# sourceURL=animus-components.css */';
let sheet = globalThis[GLOBAL_KEY] || null;

// Server evaluation is a no-op: only the browser pass owns a document.
if (typeof document !== 'undefined') {
  if (typeof CSSStyleSheet !== 'undefined' && 'adoptedStyleSheets' in document) {
    if (!sheet) {
      sheet = new CSSStyleSheet();
      globalThis[GLOBAL_KEY] = sheet;
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    sheet.replaceSync(named(css));
  } else {
    let el = document.querySelector('style[data-animus-components="${sheetHash}"]');
    if (!el) {
      el = document.createElement('style');
      el.setAttribute('data-animus-components', '${sheetHash}');
      document.head.appendChild(el);
    }
    el.textContent = named(css);
  }
}

if (import.meta.hot) {
  import.meta.hot.accept('${VIRTUAL_COMPONENTS_ID}', (newModule) => {
    // The server module runner has a hot channel too, but owns no document.
    if (typeof document === 'undefined') return;
    if (sheet) {
      sheet.replaceSync(named(newModule.default));
    } else {
      const el = document.querySelector('style[data-animus-components="${sheetHash}"]');
      if (el) el.textContent = named(newModule.default);
    }
  });
}
`;
  }

  if (id === RESOLVED_SYSTEM_PROPS_ID) {
    return ctx.systemPropsModule;
  }

  if (id === RESOLVED_FONT_PRELOADS_ID) return fontPreloadsSource(ctx);

  return null;
}

function fontPreloadsSource(ctx: PluginContext): string {
  const imports: string[] = [];
  const entries = ctx.fontPreloads.map(({ href, ...rest }) => {
    if (!ctx.isProd || !ctx.servesRootRelative(href) || /[?#]/.test(href)) {
      return JSON.stringify({ href, ...rest });
    }
    const name = `href${imports.length}`;
    imports.push(`import ${name} from ${JSON.stringify(`${href}?url`)};\n`);
    return `{ href: ${name}, ...${JSON.stringify(rest)} }`;
  });
  return `${imports.join('')}export default [${entries.join(', ')}];\n`;
}
