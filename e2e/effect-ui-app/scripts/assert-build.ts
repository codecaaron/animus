import {
  AssertionError,
  compact,
  findJsFiles,
  readAllConcat,
  readRequiredCss,
  writeLaneReceipt,
} from '@animus-ui/assertions';
import effectUiManifest from '@effect/ui/package.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import manifest from '../package.json' with { type: 'json' };

import type { JsonValue } from '@animus-ui/assertions';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT_ROOT = resolve(APP_ROOT, 'dist/client');
const SSR_ENTRY = resolve(APP_ROOT, 'dist/server/ssr.js');

const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
] as const;

type DependencyField = (typeof DEPENDENCY_FIELDS)[number];

type SsrArtifact = typeof import('../src/ssr');

function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new AssertionError(message);
}

function parseDependencyMap(
  value: JsonValue | undefined,
  field: DependencyField
): ReadonlyMap<string, string> {
  if (value === undefined) return new Map();
  if (value === null || Array.isArray(value) || !(value instanceof Object)) {
    throw new AssertionError(
      `Effect UI canary manifest field ${field} must be a dependency object`
    );
  }

  const entries: [string, string][] = [];
  for (const [dependency, version] of Object.entries(value)) {
    if (Object.prototype.toString.call(version) !== '[object String]') {
      throw new AssertionError(
        `Effect UI canary manifest dependency ${field}.${dependency} must have a string version`
      );
    }
    entries.push([dependency, String(version)]);
  }
  return new Map(entries);
}

function parseManifestDependencies(
  value: JsonValue
): ReadonlyMap<DependencyField, ReadonlyMap<string, string>> {
  if (value === null || Array.isArray(value) || !(value instanceof Object)) {
    throw new AssertionError('Effect UI canary manifest must be a JSON object');
  }

  return new Map(
    DEPENDENCY_FIELDS.map((field) => [
      field,
      parseDependencyMap(value[field], field),
    ])
  );
}

function markedTag(html: string, element: string, probe: string): string {
  const match = html.match(
    new RegExp(`<${element}\\b[^>]*\\bdata-animus-probe=["']${probe}["'][^>]*>`)
  );
  if (!match) {
    throw new AssertionError(
      `SSR output has no <${element}> marked data-animus-probe="${probe}"`,
      { html }
    );
  }
  return match[0];
}

function attribute(tag: string, name: string): string {
  const match = tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`));
  if (!match) {
    throw new AssertionError(`Marked SSR element has no ${name} attribute`, {
      tag,
    });
  }
  return match[1];
}

function classToken(tag: string, pattern: RegExp, label: string): string {
  const tokens = attribute(tag, 'class').split(/\s+/);
  const matches = tokens.filter((token) => pattern.test(token));
  if (matches.length !== 1) {
    throw new AssertionError(
      `Expected one ${label} class on marked SSR element, found ${matches.length}`,
      { tag, matches }
    );
  }
  return matches[0];
}

function emitLaneReceipt(): void {
  const receipt = writeLaneReceipt(
    resolve(APP_ROOT, '.receipts', 'verify-assert-effect-ui.json'),
    {
      lane: '@animus-ui/effect-ui-app#verify:assert',
      host: 'effect-ui',
      hostVersion: effectUiManifest.version,
      mode: 'production',
      packageForm: 'workspace',
      engineConfigPath: resolve(APP_ROOT, 'vite.config.ts'),
    }
  );
  console.log(
    `[effect-ui-app:assert] receipt → .receipts/verify-assert-effect-ui.json (engine=${receipt.engineLoaded}, default=${receipt.engineDefault}, override=${receipt.engineOverride})`
  );
}

function assertFrameworkNeutralArtifact(
  label: string,
  javascript: string
): void {
  const forbidden = [
    ['React module import', /\bfrom\s*["']react(?:\/[^"']*)?["']/],
    ['React require', /\brequire\(\s*["']react(?:\/[^"']*)?["']\s*\)/],
    ['React JSX runtime', /react\/jsx-runtime/],
    ['React production runtime', /react\.production(?:\.min)?\.js/],
    ['React development runtime', /react\.development\.js/],
    ['React element symbol', /Symbol\.for\(["']react\./],
    ['React component API', /\b(?:forwardRef|cloneElement|isValidElement)\b/],
    ['createSystem builder', /\bcreateSystem\b/],
    ['createTheme builder', /\bcreateTheme\b/],
  ] as const;

  for (const [signature, pattern] of forbidden) {
    expect(
      !pattern.test(javascript),
      `${label} must omit ${signature} (${pattern})`
    );
  }
}

async function main(): Promise<void> {
  const css = await readRequiredCss(
    CLIENT_ROOT,
    'Effect UI canary client output'
  );
  const clientJsFiles = await findJsFiles(CLIENT_ROOT);
  expect(
    clientJsFiles.length > 0,
    'Effect UI canary client output must contain JavaScript'
  );
  const clientJavascript = await readAllConcat(clientJsFiles);
  const ssrJavascript = await readFile(SSR_ENTRY, 'utf8');
  assertFrameworkNeutralArtifact('Client JavaScript', clientJavascript);
  assertFrameworkNeutralArtifact('SSR JavaScript', ssrJavascript);

  // Zero-React proof: neither `react` nor `@types/react` may appear in any manifest field.
  const dependencies = parseManifestDependencies(manifest);
  for (const field of DEPENDENCY_FIELDS) {
    expect(
      !dependencies.get(field)?.has('react'),
      `Effect UI canary must not declare react in ${field}`
    );
    expect(
      !dependencies.get(field)?.has('@types/react'),
      `Effect UI canary must not declare @types/react in ${field}`
    );
  }

  const ssrModule: SsrArtifact = await import(pathToFileURL(SSR_ENTRY).href);
  const html = await ssrModule.renderCanaryHtml();

  // 1. Alert: required variant + conditional defaulted variant + state + static system prop + dynamic custom prop + caller class.
  const alertTag = markedTag(html, 'div', 'alert');
  const alertClasses = attribute(alertTag, 'class').split(/\s+/);
  const alertBase = classToken(
    alertTag,
    /^animus-Alert-[a-f0-9]+$/,
    'Alert base'
  );
  expect(
    alertClasses.includes(`${alertBase}--intent-danger`),
    `Alert SSR element must carry selected required variant ${alertBase}--intent-danger`
  );
  expect(
    alertClasses.includes(`${alertBase}--size-md`),
    `Alert SSR element must carry selected size variant ${alertBase}--size-md`
  );
  expect(
    alertClasses.includes(`${alertBase}--dismissible`),
    `Alert SSR element must carry active state ${alertBase}--dismissible`
  );
  expect(
    alertClasses.includes('caller-extra'),
    'Alert SSR element must preserve caller .class("caller-extra")'
  );
  expect(
    attribute(alertTag, 'role') === 'alert',
    'Alert contract must automatically apply role="alert" when intent="danger"'
  );
  expect(
    attribute(alertTag, 'style').includes('14px'),
    `Alert SSR element must carry inline CSS custom property for dynamic gap=14px (${alertTag})`
  );

  // 1b. InteractiveLink `.asPart(['button', 'a'])`: tag-bound href contract + unused variant pruning.
  const linkTag = markedTag(html, 'a', 'link-part');
  const linkBase = classToken(
    linkTag,
    /^animus-InteractiveLink-[a-f0-9]+$/,
    'InteractiveLink base'
  );
  expect(
    attribute(linkTag, 'href') === '/status',
    'InteractiveLink .asPart must keep discharged href="/status"'
  );
  expect(
    attribute(linkTag, 'class')
      .split(/\s+/)
      .includes(`${linkBase}--emphasis-strong`),
    'InteractiveLink .asPart must carry emphasis=strong'
  );

  // Unused defaulted variant & unused state & unused custom prop must prune from CSS.
  const compactedCss = compact(css);
  expect(
    compactedCss.includes(`.${alertBase}--size-sm`),
    'Alert conditional branch size=sm must survive extraction'
  );
  expect(
    compactedCss.includes(`.${alertBase}--size-md`),
    'Alert conditional branch size=md must survive extraction'
  );
  expect(
    !compactedCss.includes(`.${alertBase}--size-lg`),
    'Alert unused defaulted variant size=lg must prune'
  );
  expect(
    !compactedCss.includes(`.${alertBase}--unusedState`),
    'Alert unused state must prune'
  );
  expect(
    !compactedCss.includes('letter-spacing'),
    'Alert unused custom prop must prune'
  );
  expect(
    !compactedCss.includes(`.${linkBase}--emphasis-unusedEmphasis`),
    'InteractiveLink .asPart unused variant emphasis=unusedEmphasis must prune'
  );

  // 2. ActionButton composed with @effect/ui-kit Button + Collapsible trigger.
  const buttonTag = markedTag(html, 'button', 'button');
  const buttonBase = classToken(
    buttonTag,
    /^animus-ActionButton-[a-f0-9]+$/,
    'ActionButton base'
  );
  expect(
    attribute(buttonTag, 'class')
      .split(/\s+/)
      .includes(`${buttonBase}--tone-primary`),
    'ActionButton SSR element must carry tone=primary'
  );
  expect(
    attribute(buttonTag, 'type') === 'button',
    '@effect/ui-kit Button must keep type="button" alongside Animus styling'
  );
  expect(
    !compactedCss.includes(`.${buttonBase}--tone-unusedTone`),
    'ActionButton unused tone=unusedTone must prune'
  );
  expect(
    compactedCss.includes(':disabled') &&
      compactedCss.includes('[data-disabled]'),
    'Built-in _disabled selector must preserve native :disabled alongside [data-disabled]'
  );

  // 2b. Stored fluent builder (`const storedBanner = StoredBanner(h).tone('info'); storedBanner.tone('warn')...`)
  //     must NOT over-prune: variant, state, system prop, and dynamic custom prop all survive.
  const storedTag = markedTag(html, 'aside', 'stored-banner');
  const storedBase = classToken(
    storedTag,
    /^animus-StoredBanner-[a-f0-9]+$/,
    'StoredBanner base'
  );
  const storedClasses = attribute(storedTag, 'class').split(/\s+/);
  expect(
    storedClasses.includes(`${storedBase}--tone-warn`),
    'Stored fluent builder must carry tone=warn'
  );
  expect(
    storedClasses.includes(`${storedBase}--elevated`),
    'Stored fluent builder must carry elevated state'
  );
  expect(
    compactedCss.includes(`.${storedBase}--tone-warn`),
    'Stored fluent builder CSS must keep tone=warn'
  );
  expect(
    compactedCss.includes(`.${storedBase}--elevated`),
    'Stored fluent builder CSS must keep elevated state'
  );
  expect(
    compactedCss.includes('--animus-p') &&
      attribute(storedTag, 'style').includes('0.5rem'),
    'Stored fluent builder must keep p("sm") dynamic slot and 0.5rem value'
  );
  expect(
    attribute(storedTag, 'style').includes('14px'),
    'Stored fluent builder SSR element must keep dynamic custom prop note=14px'
  );
  expect(
    ssrModule.cardVarsName === '--card-pad',
    `compose({ vars }) must preserve Card.$vars after extraction (got ${String(ssrModule.cardVarsName)})`
  );

  // 3. Card compose() family: Root prunes unused standalone sizes & emits descendant cascade for Title.
  const cardRootTag = markedTag(html, 'section', 'card-root');
  const cardRootBase = classToken(
    cardRootTag,
    /^animus-CardRoot-[a-f0-9]+$/,
    'CardRoot base'
  );
  const cardTitleTag = markedTag(html, 'h2', 'card-title');
  const cardTitleBase = classToken(
    cardTitleTag,
    /^animus-CardTitle-[a-f0-9]+$/,
    'CardTitle base'
  );
  expect(
    attribute(cardRootTag, 'class')
      .split(/\s+/)
      .includes(`${cardRootBase}--size-lg`),
    'Card.Root SSR element must carry size=lg'
  );
  expect(
    !compactedCss.includes(`.${cardRootBase}--size-sm{`),
    'Card.Root unused standalone size=sm must prune'
  );
  expect(
    css.includes(`.${cardRootBase}--size-lg .${cardTitleBase}`),
    'Composed Card descendant cascade rule must emit for Root--size-lg Title'
  );
  expect(
    compactedCss.includes('padding:1rem'),
    'Static system prop p("md") must extract padding: 1rem utility class'
  );

  expect(
    compactedCss.includes('--card-pad:16px') &&
      compactedCss.includes('var(--card-pad)'),
    'defineVars() CardVars.pad.name and CardVars.pad.ref must extract statically into CSS'
  );

  // 3b. List rows inside `.map(...)` rendered directly into `h.ul(...)` prune unused variants.
  const statusRowTag = markedTag(html, 'li', 'status-api');
  const statusRowBase = classToken(
    statusRowTag,
    /^animus-StatusRow-[a-f0-9]+$/,
    'StatusRow base'
  );
  expect(
    attribute(statusRowTag, 'class')
      .split(/\s+/)
      .includes(`${statusRowBase}--level-ok`),
    'StatusRow .map() list item must carry level=ok'
  );
  expect(
    !compactedCss.includes(`.${statusRowBase}--level-unusedLevel`),
    'StatusRow .map() list item must prune unused level=unusedLevel'
  );

  // 4. StyledCollapsible via composeKit: closure-scoped density="compact" across root + trigger,
  //    and Panel carries data-open + kitVars.collapsible.panel.height.ref.
  const disclosureRootTag = markedTag(html, 'div', 'disclosure-root');
  const disclosureRootBase = classToken(
    disclosureRootTag,
    /^animus-DisclosureRoot-[a-f0-9]+$/,
    'DisclosureRoot base'
  );
  expect(
    attribute(disclosureRootTag, 'class')
      .split(/\s+/)
      .includes(`${disclosureRootBase}--density-compact`),
    'composeKit closure-scoped variants must apply density=compact onto DisclosureRoot'
  );
  expect(
    !compactedCss.includes(`.${disclosureRootBase}--density-unusedDensity`),
    'composeKit DisclosureRoot unused variant density=unusedDensity must prune'
  );
  const triggerTag = markedTag(html, 'button', 'trigger');
  const triggerBase = classToken(
    triggerTag,
    /^animus-DisclosureTrigger-[a-f0-9]+$/,
    'DisclosureTrigger base'
  );
  expect(
    attribute(triggerTag, 'class')
      .split(/\s+/)
      .includes(`${triggerBase}--density-compact`),
    'composeKit closure-scoped variants must propagate density=compact onto DisclosureTrigger'
  );
  expect(
    !compactedCss.includes(`.${triggerBase}--density-unusedDensity`),
    'composeKit DisclosureTrigger unused variant density=unusedDensity must prune'
  );

  const panelTag = markedTag(html, 'div', 'panel');
  const panelBase = classToken(
    panelTag,
    /^animus-Panel-[a-f0-9]+$/,
    'Panel base'
  );
  expect(
    panelBase.startsWith('animus-Panel-'),
    'Panel SSR element must carry Panel base class'
  );
  expect(
    compactedCss.includes('[data-open]') &&
      compactedCss.includes('[data-closed]'),
    'Custom _open and _closed selectors must extract into CSS'
  );
  expect(
    compactedCss.includes('var(--collapsible-panel-height)'),
    'kitVars.collapsible.panel.height.ref must extract into Panel CSS'
  );

  emitLaneReceipt();
  console.log('[effect-ui-app:assert] all assertions passed');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
