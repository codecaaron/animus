import { AssertionError, compact } from './assert-css';

export type OsScheme = 'light' | 'dark';

const DEFAULT_GUARD = ':root:not([data-color-mode])';

function declarationList(body: string): string[] {
  return body
    .split(';')
    .map((declaration) => declaration.replace(/\s+/g, ' ').trim())
    .filter((declaration) => declaration !== '');
}

function matchBrace(css: string, openIndex: number): number {
  let depth = 0;
  for (let cursor = openIndex; cursor < css.length; cursor += 1) {
    if (css[cursor] === '{') depth += 1;
    else if (css[cursor] === '}') {
      depth -= 1;
      if (depth === 0) return cursor;
    }
  }
  return -1;
}

interface Rule {
  prelude: string;
  body: string;
  index: number;
}

function styleRules(css: string, offset = 0): Rule[] {
  const rules: Rule[] = [];
  let cursor = 0;
  let preludeStart = 0;
  while (cursor < css.length) {
    const char = css[cursor];
    if (char === '}' || char === ';') {
      cursor += 1;
      preludeStart = cursor;
      continue;
    }
    if (char !== '{') {
      cursor += 1;
      continue;
    }
    const close = matchBrace(css, cursor);
    if (close === -1) break;
    const raw = css.slice(preludeStart, cursor);
    const prelude = raw.trim();
    const body = css.slice(cursor + 1, close);
    if (prelude.startsWith('@')) {
      rules.push(...styleRules(body, offset + cursor + 1));
    } else {
      rules.push({
        prelude,
        body,
        index: offset + preludeStart + (raw.length - raw.trimStart().length),
      });
    }
    cursor = close + 1;
    preludeStart = cursor;
  }
  return rules;
}

interface SchemeBlock {
  scheme: OsScheme;
  index: number;
  rules: Rule[];
}

function schemeBlocks(css: string): SchemeBlock[] {
  const blocks: SchemeBlock[] = [];
  const openRe = /@media[^{]*prefers-color-scheme\s*:\s*(light|dark)[^{]*\{/g;
  for (const match of css.matchAll(openRe)) {
    if (match.index === undefined) continue;
    const open = match.index + match[0].length - 1;
    const close = matchBrace(css, open);
    if (close === -1) continue;
    blocks.push({
      scheme: match[1] as OsScheme,
      index: match.index,
      rules: styleRules(css.slice(open + 1, close), open + 1),
    });
  }
  return blocks;
}

function targetsRoot(selector: string): boolean {
  return selector
    .split(',')
    .some((part) => /(^|[\s>+~]):root\b/.test(part.trim()));
}

function foldedFallback(
  css: string,
  guard = DEFAULT_GUARD
): { mode: string; rule: Rule } | undefined {
  const inScheme = schemeBlocks(css).map(
    (block) =>
      [block.index, matchBrace(css, css.indexOf('{', block.index))] as const
  );
  for (const rule of styleRules(css)) {
    if (
      inScheme.some(([open, close]) => rule.index > open && rule.index < close)
    ) {
      continue;
    }
    const parts = rule.prelude.split(',').map((part) => compact(part));
    if (parts.length !== 2 || !parts.includes(compact(guard))) continue;
    const mode = /^\[data-color-mode=["']?([\w-]+)["']?\]$/.exec(
      parts.find((part) => part !== compact(guard)) ?? ''
    );
    if (mode) return { mode: mode[1], rule };
  }
  return undefined;
}

function guardedRules(block: SchemeBlock, guard = DEFAULT_GUARD): Rule[] {
  return block.rules.filter((rule) => compact(rule.prelude) === compact(guard));
}

function customProperties(body: string): string[] {
  return declarationList(body)
    .filter((declaration) => declaration.startsWith('--'))
    .map((declaration) => declaration.split(':')[0].trim());
}

function foldedFallbackFor(
  css: string,
  scheme: OsScheme,
  guard = DEFAULT_GUARD
): { mode: string; rule: Rule } | undefined {
  const fallbacks = schemeBlocks(css).filter(
    (block) => guardedRules(block, guard).length > 0
  );
  if (fallbacks.some((block) => block.scheme === scheme)) return undefined;
  const folded = foldedFallback(css, guard);
  if (
    !folded ||
    fallbacks.length === 0 ||
    fallbacks.some((block) => block.index < folded.rule.index)
  ) {
    return undefined;
  }
  const overridden = new Set(
    fallbacks
      .flatMap((block) => guardedRules(block, guard))
      .flatMap((rule) => customProperties(rule.body))
  );
  return customProperties(folded.rule.body).every((name) =>
    overridden.has(name)
  )
    ? folded
    : undefined;
}

function modeRule(css: string, mode: string): Rule | undefined {
  const re = new RegExp(
    `\\[data-color-mode\\s*=\\s*["']?${mode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?\\]`
  );
  return styleRules(css).find((rule) => re.test(rule.prelude));
}

export function systemSchemeVariableSpans(css: string): [number, number][] {
  const firstLayerBlock = css.match(/@layer\s+[\w-]+\s*\{/)?.index ?? -1;

  const spans: [number, number][] = [];
  for (const block of schemeBlocks(css)) {
    if (block.rules.length === 0) continue;

    if (firstLayerBlock !== -1 && block.index > firstLayerBlock) continue;

    const allGuarded = block.rules.every(
      (rule) => compact(rule.prelude) === compact(DEFAULT_GUARD)
    );
    if (!allGuarded) continue;

    const open = css.indexOf('{', block.index);
    const close = matchBrace(css, open);
    if (open === -1 || close === -1) continue;

    if (/@[a-zA-Z-]/.test(css.slice(open + 1, close))) continue;

    spans.push([block.index, close]);
  }
  return spans;
}

export interface SystemSchemeGuardConfig {
  expectSchemes?: readonly OsScheme[];
  guard?: string;
}

export function assertSystemSchemeGuard(
  css: string,
  config?: SystemSchemeGuardConfig
): void {
  const guard = config?.guard ?? DEFAULT_GUARD;
  const compactGuard = compact(guard);
  const blocks = schemeBlocks(css);

  const offenders: Array<{ scheme: string; selector: string; index: number }> =
    [];
  for (const block of blocks) {
    for (const rule of block.rules) {
      if (!targetsRoot(rule.prelude)) continue;
      if (compact(rule.prelude) === compactGuard) continue;
      offenders.push({
        scheme: block.scheme,
        selector: rule.prelude,
        index: rule.index,
      });
    }
  }
  if (offenders.length > 0) {
    throw new AssertionError(
      `assertSystemSchemeGuard: ${offenders.length} root-targeting rule(s) inside a prefers-color-scheme block lack the '${guard}' guard: ${offenders
        .map((o) => `${o.selector}@${o.index}`)
        .join(', ')}`,
      { offenders, guard }
    );
  }

  for (const scheme of config?.expectSchemes ?? []) {
    const folded = foldedFallbackFor(css, scheme, guard);
    const guarded = [
      ...blocks
        .filter((block) => block.scheme === scheme)
        .flatMap((block) => guardedRules(block, guard)),
      ...(folded ? [folded.rule] : []),
    ];
    const withVariables = guarded.filter(
      (rule) => customProperties(rule.body).length > 0
    );
    if (withVariables.length === 0) {
      throw new AssertionError(
        `assertSystemSchemeGuard: expected a '@media (prefers-color-scheme: ${scheme})' block whose '${guard}' rule assigns custom properties, found none`,
        {
          scheme,
          guardedRuleCount: guarded.length,
          schemeBlockCount: blocks.length,
        }
      );
    }
  }
}

export interface ColorSchemeEmissionConfig {
  root: string;
  modes: Readonly<Record<string, string>>;
  system?: Readonly<Partial<Record<OsScheme, string>>>;
}

export function assertColorSchemeEmission(
  css: string,
  config: ColorSchemeEmissionConfig
): void {
  const declarationOf = (body: string): string | undefined =>
    declarationList(body)
      .find((declaration) => /^color-scheme\s*:/.test(declaration))
      ?.replace(/^color-scheme\s*:\s*/, '');

  const rootRule = styleRules(css).find(
    (rule) => compact(rule.prelude) === ':root'
  );
  if (!rootRule) {
    throw new AssertionError(
      'assertColorSchemeEmission: no `:root` rule found in the CSS'
    );
  }
  const rootScheme = declarationOf(rootRule.body);
  if (rootScheme !== config.root) {
    throw new AssertionError(
      `assertColorSchemeEmission: :root expected 'color-scheme: ${config.root}', found ${rootScheme ?? 'none'}`,
      { expected: config.root, found: rootScheme ?? null }
    );
  }

  for (const [mode, expected] of Object.entries(config.modes)) {
    const rule = modeRule(css, mode);
    if (!rule) {
      throw new AssertionError(
        `assertColorSchemeEmission: no '[data-color-mode="${mode}"]' block found`,
        { mode }
      );
    }
    const found = declarationOf(rule.body);
    if (found !== expected) {
      throw new AssertionError(
        `assertColorSchemeEmission: [data-color-mode="${mode}"] expected 'color-scheme: ${expected}', found ${found ?? 'none'}`,
        { mode, expected, found: found ?? null }
      );
    }
  }

  for (const [scheme, expected] of Object.entries(config.system ?? {})) {
    const folded = foldedFallbackFor(css, scheme as OsScheme);
    const guarded = [
      ...schemeBlocks(css)
        .filter((block) => block.scheme === scheme)
        .flatMap((block) => guardedRules(block)),
      ...(folded ? [folded.rule] : []),
    ];
    const found = guarded.map((rule) => declarationOf(rule.body));
    if (!found.includes(expected)) {
      throw new AssertionError(
        `assertColorSchemeEmission: guarded '(prefers-color-scheme: ${scheme})' block expected 'color-scheme: ${expected}', found ${found.join(', ') || 'no guarded block'}`,
        {
          scheme,
          expected,
          found: found.map((declaration) => declaration ?? null),
        }
      );
    }
  }
}

export interface SystemFallbackParityConfig {
  mapping: Readonly<Partial<Record<OsScheme, string>>>;
}

export function assertSystemFallbackParity(
  css: string,
  config: SystemFallbackParityConfig
): void {
  const rootRule = styleRules(css).find(
    (rule) => compact(rule.prelude) === ':root'
  );
  if (!rootRule) {
    throw new AssertionError(
      'assertSystemFallbackParity: no `:root` rule found in the CSS'
    );
  }

  const blocks = schemeBlocks(css);
  for (const [scheme, mode] of Object.entries(config.mapping)) {
    if (!mode) continue;
    const block =
      blocks.find(
        (candidate) =>
          candidate.scheme === scheme && guardedRules(candidate).length > 0
      ) ?? blocks.find((candidate) => candidate.scheme === scheme);
    const folded = foldedFallbackFor(css, scheme as OsScheme);
    if (folded) {
      if (folded.mode !== mode || folded.rule.index < rootRule.index) {
        throw new AssertionError(
          `assertSystemFallbackParity: the folded '${scheme}' fallback names '${folded.mode}' (offset ${folded.rule.index}), expected '${mode}' after :root (offset ${rootRule.index})`,
          { scheme, mode, folded: folded.mode, rootIndex: rootRule.index }
        );
      }
      continue;
    }
    if (!block) {
      throw new AssertionError(
        `assertSystemFallbackParity: no '@media (prefers-color-scheme: ${scheme})' block found`,
        { scheme, mode }
      );
    }
    if (block.index < rootRule.index) {
      throw new AssertionError(
        `assertSystemFallbackParity: the '(prefers-color-scheme: ${scheme})' fallback (offset ${block.index}) must follow the :root block (offset ${rootRule.index})`,
        { scheme, mediaIndex: block.index, rootIndex: rootRule.index }
      );
    }

    const guarded = block.rules.find(
      (rule) => compact(rule.prelude) === compact(DEFAULT_GUARD)
    );
    if (!guarded) {
      throw new AssertionError(
        `assertSystemFallbackParity: the '(prefers-color-scheme: ${scheme})' block has no '${DEFAULT_GUARD}' rule`,
        { scheme, selectors: block.rules.map((rule) => rule.prelude) }
      );
    }

    const attribute = modeRule(css, mode);
    if (!attribute) {
      throw new AssertionError(
        `assertSystemFallbackParity: no '[data-color-mode="${mode}"]' block to compare the '${scheme}' fallback against`,
        { scheme, mode }
      );
    }

    const fallbackDeclarations = declarationList(guarded.body);
    const modeDeclarations = declarationList(attribute.body);
    if (fallbackDeclarations.join(';') !== modeDeclarations.join(';')) {
      throw new AssertionError(
        `assertSystemFallbackParity: '(prefers-color-scheme: ${scheme})' declarations differ from '[data-color-mode="${mode}"]'`,
        {
          scheme,
          mode,
          onlyInFallback: fallbackDeclarations.filter(
            (declaration) => !modeDeclarations.includes(declaration)
          ),
          onlyInMode: modeDeclarations.filter(
            (declaration) => !fallbackDeclarations.includes(declaration)
          ),
        }
      );
    }
  }
}
