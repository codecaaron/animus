import { defineRule } from '@oxlint/plugins';

import { decodeTokensFile, TOKENS_SCHEMA_VERSION } from '../session/lint-files';
import { TOKENS_ARTIFACT } from '../session/session-paths';
import { attributeName, freshEntry, keepFixes, tagText } from './artifact';

import type { StyleSite, TokensFile } from '../session/lint-files';
import type { Edit } from './artifact';
import type { Context, ESTree, Fixer } from '@oxlint/plugins';

type Holders = Map<string, string[]>;

const holdersByFile = new WeakMap<object, Map<string, Holders>>();

function holdersOf(scales: TokensFile['scales'], scale: string): Holders {
  let byScale = holdersByFile.get(scales);
  if (byScale === undefined) {
    byScale = new Map();
    holdersByFile.set(scales, byScale);
  }
  let holders = byScale.get(scale);
  if (holders === undefined) {
    holders = new Map();
    for (const [key, value] of Object.entries(scales[scale] ?? {})) {
      holders.set(value, [...(holders.get(value) ?? []), key]);
    }
    byScale.set(scale, holders);
  }
  return holders;
}

interface Linted {
  context: Context;
  hash: string;
  scales: TokensFile['scales'];
  props: TokensFile['props'];
}

function rawValue(node: ESTree.Expression): string | null {
  if (node.type === 'Literal') {
    const { value } = node;
    if (typeof value === 'string') return value;
    return typeof value === 'number' ? String(value) : null;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? null;
  }
  return null;
}

function replacement(node: ESTree.Expression, key: string): string | null {
  const quote =
    node.type === 'Literal' && typeof node.value === 'string' && node.raw
      ? node.raw[0]
      : "'";
  if (!key.includes(quote) && !key.includes('\\')) {
    return `${quote}${key}${quote}`;
  }
  return node.parent.type === 'JSXAttribute' ? null : JSON.stringify(key);
}

function checkValue(
  linted: Linted,
  node: ESTree.Expression,
  prop: string,
  scale: string
): void {
  if (node.type === 'ObjectExpression') {
    for (const entry of node.properties) {
      if (entry.type === 'Property') {
        checkValue(linted, entry.value, prop, scale);
      }
    }
    return;
  }
  if (node.type === 'ArrayExpression') {
    for (const element of node.elements) {
      if (element !== null && element.type !== 'SpreadElement') {
        checkValue(linted, element, prop, scale);
      }
    }
    return;
  }
  const raw = rawValue(node);
  const tokens = linted.scales[scale] ?? {};
  if (raw === null || Object.hasOwn(tokens, raw)) return;
  const keys = holdersOf(linted.scales, scale).get(raw);
  if (keys === undefined) return;
  const { context } = linted;
  const shown = context.sourceCode.getText(node);
  const named = keys.map((key) => `'${key}'`).join(', ');
  const text = keys.length === 1 ? replacement(node, keys[0]) : null;
  if (text === null) {
    context.report({
      node,
      message:
        keys.length === 1
          ? `\`${prop}: ${shown}\` is the value of the ${scale} token ${named}; write the token instead. Not fixed automatically: the key cannot be written as this literal.`
          : `\`${prop}: ${shown}\` is the value of several ${scale} tokens (${named}); write one of them instead. Not fixed automatically: more than one token holds this value.`,
    });
    return;
  }
  const edit: Edit = [node.range, text];
  keepFixes(linted.hash, [edit], context);
  context.report({
    node,
    message: `\`${prop}: ${shown}\` is the value of the ${scale} token ${named}; write the token instead.`,
    fix: (fixer: Fixer) => fixer.replaceTextRange(edit[0], text),
  });
}

function propertyName(key: ESTree.ObjectProperty['key']): string | null {
  if (key.type === 'Identifier') return key.name;
  return key.type === 'Literal' && typeof key.value === 'string'
    ? key.value
    : null;
}

function checkStyles(linted: Linted, node: ESTree.Expression): void {
  if (node.type !== 'ObjectExpression') return;
  for (const entry of node.properties) {
    if (entry.type !== 'Property' || entry.computed) continue;
    const name = propertyName(entry.key);
    const scale = name === null ? undefined : linted.props[name];
    if (name !== null && scale !== undefined) {
      checkValue(linted, entry.value, name, scale);
    } else {
      checkStyles(linted, entry.value);
    }
  }
}

function valuesOf(node: ESTree.Expression): ESTree.Expression[] {
  if (node.type !== 'ObjectExpression') return [];
  return node.properties.flatMap((entry) =>
    entry.type === 'Property' ? [entry.value] : []
  );
}

function memberOf(
  node: ESTree.ObjectExpression,
  name: string
): ESTree.Expression | null {
  for (const entry of node.properties) {
    if (
      entry.type === 'Property' &&
      !entry.computed &&
      propertyName(entry.key) === name
    ) {
      return entry.value;
    }
  }
  return null;
}

function checkSite(linted: Linted, site: StyleSite): void {
  const { sourceCode } = linted.context;
  const start = site.start - (sourceCode.hasBOM ? 1 : 0);
  const node = sourceCode.getNodeByRangeIndex(start);
  if (node?.type !== 'ObjectExpression' || node.range[0] !== start) return;
  switch (site.method) {
    case 'styles':
    case 'compound':
      checkStyles(linted, node);
      return;
    case 'states':
      for (const body of valuesOf(node)) checkStyles(linted, body);
      return;
    case 'variant': {
      const base = memberOf(node, 'base');
      if (base !== null) checkStyles(linted, base);
      const variants = memberOf(node, 'variants');
      for (const body of variants === null ? [] : valuesOf(variants)) {
        checkStyles(linted, body);
      }
    }
  }
}

export const noRawTokenValueRule = defineRule({
  meta: {
    type: 'suggestion',
    fixable: 'code',
    docs: {
      description:
        'Write a theme token instead of a raw value that equals exactly one token in the scale the property reads.',
    },
    schema: [],
  },
  createOnce(context) {
    let linted: Linted | null = null;
    let tags: Record<string, string[]> = {};
    return {
      before() {
        linted = null;
        tags = {};
      },
      Program() {
        const fresh = freshEntry(
          context,
          TOKENS_ARTIFACT,
          TOKENS_SCHEMA_VERSION,
          decodeTokensFile
        );
        if (fresh === null) return;
        const { scales, props } = fresh.file;
        linted = { context, hash: fresh.entry.hash, scales, props };
        tags = fresh.entry.tags;
        for (const site of fresh.entry.styles) checkSite(linted, site);
      },
      JSXOpeningElement(node) {
        const tag = tagText(node.name);
        const names = tag === null ? undefined : tags[tag];
        if (linted === null || names === undefined) return;
        for (const attribute of node.attributes) {
          const name = attributeName(attribute);
          const scale = name === null ? undefined : linted.props[name];
          if (
            attribute.type !== 'JSXAttribute' ||
            name === null ||
            scale === undefined ||
            !names.includes(name)
          ) {
            continue;
          }
          const { value } = attribute;
          if (value?.type === 'Literal') {
            checkValue(linted, value, name, scale);
          } else if (
            value?.type === 'JSXExpressionContainer' &&
            value.expression.type !== 'JSXEmptyExpression'
          ) {
            checkValue(linted, value.expression, name, scale);
          }
        }
      },
    };
  },
});
