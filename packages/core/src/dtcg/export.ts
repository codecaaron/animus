import { walkDotPath } from '../theme/utils';
import {
  aliasTarget,
  animusPath,
  ANIMUS_EXTENSION,
  BORDER_FIELDS,
  cssToColor,
  cssToCubicBezier,
  cssToFontFamily,
  cssToFontWeight,
  cssToMeasure,
  cssToNumber,
  cssToStrokeStyle,
  DIMENSION_UNITS,
  DURATION_UNITS,
  type Fail,
  failure,
  isRecord,
  type JsonRecord,
  METADATA_SCALE,
  RESOLVER_VERSION,
  SHADOW_FIELDS,
  splitTopLevel,
  TRANSITION_FIELDS,
  TYPOGRAPHY_FIELDS,
} from './values';

import type { SerializedTheme, ThemeManifest } from '../types/theme';
import type {
  ColorFallback,
  DTCGMetadata,
  GroupMetadata,
  LayerMetadata,
  TokenMetadata,
} from './metadata';
import type {
  DTCGDocument,
  DTCGJson,
  DTCGObject,
  DTCGModifier,
  DTCGResolverDocument,
  DTCGSet,
  DTCGTokenType,
} from './types';

export interface DTCGExportableTheme {
  readonly manifest: ThemeManifest;
  serialize(): SerializedTheme;
}

type Leaf = string | number;
type MutableObject = JsonRecord;

interface ExportToken {
  path: string;
  segments: string[];
  value: Leaf | DTCGObject;
  kind: 'scalar' | 'typography' | 'breakpoint';
  metadata?: TokenMetadata;
}

const STRUCTURAL: ReadonlySet<string> = new Set([
  'breakpoints',
  'mode',
  'modes',
  'systemPreference',
  'browserColorScheme',
  'modeBases',
]);

const COLOR_SYNTAX = /^(?:#|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\()/;
const MEASURE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?(px|rem|ms|s)$/;

function fallbackHex(
  fallback: ColorFallback | undefined,
  text: Leaf
): string | undefined {
  return fallback !== undefined && fallback.css === String(text).trim()
    ? fallback.hex
    : undefined;
}

function ownValue(theme: DTCGExportableTheme, key: string): DTCGJson {
  const descriptor: { value?: DTCGJson } | undefined =
    Object.getOwnPropertyDescriptor(theme, key);
  return descriptor?.value;
}

function isMetadata(value: DTCGJson): value is DTCGObject & DTCGMetadata {
  return isRecord(value) && isRecord(value.base);
}

function readMetadata(value: DTCGJson): DTCGMetadata {
  if (isMetadata(value)) return value;
  return { base: { tokens: {}, groups: {} } };
}

function leafSegments(
  fail: Fail,
  scale: DTCGObject,
  segments: string[],
  out: ExportToken[]
): void {
  for (const [key, value] of Object.entries(scale)) {
    const next = [...segments, key === '_' ? '$root' : key];
    if (isRecord(value)) {
      leafSegments(fail, value, next, out);
    } else if (typeof value === 'string' || typeof value === 'number') {
      out.push({ path: next.join('.'), segments: next, value, kind: 'scalar' });
    } else {
      failure(
        'toDTCG',
        next.join('.')
      )(`holds ${JSON.stringify(value)}, which is not a token value`);
    }
  }
}

function keySegments(
  scale: string,
  keys: string[],
  rooted: (path: string) => boolean
): string[][] {
  return keys.map((key) => {
    const segments = [scale, ...key.split('.')];
    return keys.some((other) => other.startsWith(`${key}.`)) ||
      rooted(`${segments.join('.')}.$root`)
      ? [...segments, '$root']
      : segments;
  });
}

function withAnimus(
  extensions: DTCGObject | undefined,
  values: { [key: string]: DTCGJson }
): DTCGObject | undefined {
  const carried = extensions?.[ANIMUS_EXTENSION];
  const own: MutableObject = isRecord(carried) ? { ...carried } : {};
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete own[key];
    else own[key] = value;
  }
  const rest: MutableObject = { ...extensions };
  delete rest[ANIMUS_EXTENSION];
  const result =
    Object.keys(own).length > 0 ? { ...rest, [ANIMUS_EXTENSION]: own } : rest;
  return Object.keys(result).length > 0 ? result : undefined;
}

function annotated(
  metadata: GroupMetadata | TokenMetadata | undefined
): MutableObject {
  const result: MutableObject = {};
  if (metadata?.$description !== undefined)
    result.$description = metadata.$description;
  if (metadata?.$deprecated !== undefined)
    result.$deprecated = metadata.$deprecated;
  if (metadata?.$extensions !== undefined)
    result.$extensions = metadata.$extensions;
  return result;
}

function place(
  document: MutableObject,
  segments: readonly string[],
  token: DTCGObject
): void {
  let cursor = document;
  for (const segment of segments.slice(0, -1)) {
    const next = cursor[segment];
    if (isRecord(next)) {
      cursor = next as MutableObject;
    } else {
      const group: MutableObject = {};
      cursor[segment] = group;
      cursor = group;
    }
  }
  cursor[segments[segments.length - 1]] = token;
}

function annotateGroups(
  document: MutableObject,
  groups: LayerMetadata['groups']
): MutableObject {
  const root = groups[''];
  const annotatedRoot: MutableObject = {};
  if (root?.$schema !== undefined) annotatedRoot.$schema = root.$schema;
  Object.assign(annotatedRoot, annotated(root), document);
  for (const [path, metadata] of Object.entries(groups)) {
    if (path === '') continue;
    const segments = path.split('.');
    let parent: MutableObject | undefined = annotatedRoot;
    for (const segment of segments.slice(0, -1)) {
      const next: DTCGJson = parent?.[segment];
      parent = isRecord(next) ? (next as MutableObject) : undefined;
    }
    const last = segments[segments.length - 1];
    const group = parent?.[last];
    if (parent === undefined || !isRecord(group) || '$value' in group) continue;
    const extras = annotated(metadata);
    if (Object.keys(extras).length > 0) parent[last] = { ...extras, ...group };
  }
  return annotatedRoot;
}

class Exporter {
  readonly byAnimusPath = new Map<string, ExportToken>();
  readonly inferring = new Set<string>();

  register(token: ExportToken): void {
    this.byAnimusPath.set(animusPath(token.segments), token);
  }

  translate(fail: Fail, reference: string): string {
    if (reference.includes('/')) {
      fail(
        `references {${reference}} with an opacity, which DTCG aliases cannot express`
      );
    }
    const token = this.byAnimusPath.get(reference);
    if (token === undefined)
      fail(`references {${reference}}, which names no exported token`);
    return `{${token.path}}`;
  }

  typeOf(token: ExportToken): DTCGTokenType {
    const { value } = token;
    const target = typeof value === 'string' ? aliasTarget(value) : undefined;
    const recorded = token.metadata?.$type;
    if (recorded !== undefined && target === undefined) return recorded;
    const fail: Fail = failure('toDTCG', token.path);
    if (token.kind === 'breakpoint') return 'dimension';
    if (token.segments[0] === 'colors') return 'color';
    if (token.kind === 'typography') {
      const fields = isRecord(value) ? Object.keys(value).sort().join(',') : '';
      if (fields !== Object.keys(TYPOGRAPHY_FIELDS).sort().join(',')) {
        fail(
          `is a declaration record of ${fields}; only records of ${Object.keys(TYPOGRAPHY_FIELDS).join(', ')} have a DTCG type (typography)`
        );
      }
      return 'typography';
    }
    if (typeof value === 'number') return 'number';
    if (typeof value !== 'string') return fail('has no token value');
    if (target !== undefined) {
      const found = this.byAnimusPath.get(target);
      if (found === undefined)
        fail(`references {${target}}, which names no exported token`);
      if (this.inferring.has(token.path)) fail('is part of a reference cycle');
      this.inferring.add(token.path);
      const type = this.typeOf(found);
      this.inferring.delete(token.path);
      return type;
    }
    if (COLOR_SYNTAX.test(value)) return 'color';
    const unit = MEASURE.exec(value)?.[1];
    if (unit === 'px' || unit === 'rem') return 'dimension';
    if (unit === 'ms' || unit === 's') return 'duration';
    if (value.startsWith('cubic-bezier(')) return 'cubicBezier';
    return fail(
      `holds ${JSON.stringify(value)}, which has no DTCG type; DTCG tokens are colors, px or rem dimensions, ms or s durations, cubic-bezier() curves or numbers unless imported with a $type`
    );
  }

  part(
    fail: Fail,
    text: Leaf,
    type: DTCGTokenType,
    fallback: ColorFallback | undefined
  ): DTCGJson {
    const target =
      typeof text === 'string' ? aliasTarget(text.trim()) : undefined;
    if (target !== undefined) return this.translate(fail, target);
    switch (type) {
      case 'color':
        return cssToColor(fail, text, fallbackHex(fallback, text));
      case 'dimension':
        return cssToMeasure(fail, text, DIMENSION_UNITS, 'dimension');
      case 'duration':
        return cssToMeasure(fail, text, DURATION_UNITS, 'duration');
      case 'number':
        return cssToNumber(fail, text);
      case 'fontWeight':
        return cssToFontWeight(fail, text);
      case 'fontFamily':
        return cssToFontFamily(fail, text);
      case 'cubicBezier':
        return cssToCubicBezier(fail, text);
      case 'strokeStyle':
        return cssToStrokeStyle(fail, text);
      default:
        return fail(`cannot hold a ${type} part`);
    }
  }

  fields(
    fail: Fail,
    token: ExportToken,
    words: Leaf[],
    fields: { readonly [field: string]: DTCGTokenType },
    prefix: string
  ): MutableObject {
    const result: MutableObject = {};
    for (const [index, [field, type]] of Object.entries(fields).entries()) {
      const fieldFail: Fail = failure(
        'toDTCG',
        `${token.path}.$value.${prefix}${field}`
      );
      result[field] = this.part(
        fieldFail,
        words[index],
        type,
        token.metadata?.fieldHex?.[`${prefix}${field}`]
      );
    }
    return result;
  }

  value(token: ExportToken, type: DTCGTokenType): DTCGJson {
    const fail: Fail = failure('toDTCG', token.path);
    const { value } = token;
    if (type === 'typography') {
      if (!isRecord(value)) return fail('is not a declaration record');
      const words = Object.keys(TYPOGRAPHY_FIELDS).map((field) => {
        const member = value[field];
        if (typeof member !== 'string' && typeof member !== 'number') {
          return fail(`has no '${field}' declaration`);
        }
        return member;
      });
      return this.fields(fail, token, words, TYPOGRAPHY_FIELDS, '');
    }
    if (isRecord(value))
      return fail(`holds a record where a ${type} value is required`);
    const target = typeof value === 'string' ? aliasTarget(value) : undefined;
    if (target !== undefined) return this.translate(fail, target);
    const text = String(value);
    const minimum = (words: string[], count: number) => {
      if (words.length < count)
        fail(`${JSON.stringify(text)} is not a ${type} value`);
      return words;
    };
    switch (type) {
      case 'shadow': {
        const texts = splitTopLevel(text, ',');
        const listed = token.metadata?.list === true || texts.length > 1;
        const layers = texts.map((layer, index) => {
          const layerTarget = aliasTarget(layer);
          if (layerTarget !== undefined)
            return this.translate(fail, layerTarget);
          const words = splitTopLevel(layer, ' ');
          const inset = words[0] === 'inset';
          const [x, y, blur, spread, ...color] = minimum(
            inset ? words.slice(1) : words,
            5
          );
          const prefix = listed ? `${index}.` : '';
          const parts = this.fields(
            fail,
            token,
            [x, y, blur, spread, color.join(' ')],
            SHADOW_FIELDS,
            prefix
          );
          return inset ? { ...parts, inset: true } : parts;
        });
        return listed ? layers : layers[0];
      }
      case 'border': {
        const [width, style, ...color] = minimum(splitTopLevel(text, ' '), 3);
        return this.fields(
          fail,
          token,
          [width, style, color.join(' ')],
          BORDER_FIELDS,
          ''
        );
      }
      case 'transition': {
        const words = minimum(splitTopLevel(text, ' '), 3);
        return this.fields(
          fail,
          token,
          [words[0], words.slice(1, -1).join(' '), words[words.length - 1]],
          TRANSITION_FIELDS,
          ''
        );
      }
      case 'gradient':
        return fail(
          'is typed gradient, which Animus does not import or export'
        );
      default:
        return this.part(fail, value, type, token.metadata?.hex);
    }
  }

  token(token: ExportToken): DTCGObject {
    const type = this.typeOf(token);
    return {
      $type: type,
      $value: this.value(token, type),
      ...annotated(token.metadata),
    };
  }
}

function themeEntries(theme: DTCGExportableTheme): [string, DTCGJson][] {
  return Object.entries(theme);
}

function emittedScales(manifest: ThemeManifest): Set<string> {
  return new Set(
    manifest.emittedScales ??
      Object.keys(manifest.variableMap).map((path) => path.split('.')[0])
  );
}

interface ModeTokens {
  initial: string;
  contexts: Map<string, ExportToken[]>;
}

function modeTokens(
  data: { readonly [key: string]: DTCGJson },
  metadata: DTCGMetadata
): ModeTokens | undefined {
  const { modes, mode, modeBases } = data;
  if (!isRecord(modes) || Object.keys(modes).length === 0) return undefined;
  const fail: Fail = failure('toDTCG', 'modes');
  if (typeof mode !== 'string') fail('has no initial mode');
  const authored = new Map<
    string,
    Map<string, { segments: string[]; value: string }>
  >();
  const all = new Map<string, string[]>();
  for (const [name, config] of Object.entries(modes)) {
    const entries = new Map<string, { segments: string[]; value: string }>();
    const walk = (node: DTCGJson, segments: string[]) => {
      if (!isRecord(node)) return;
      for (const [key, value] of Object.entries(node)) {
        const next = [...segments, key === '_' ? '$root' : key];
        if (typeof value === 'string') {
          entries.set(next.join('.'), { segments: next, value });
          all.set(next.join('.'), next);
        } else {
          walk(value, next);
        }
      }
    };
    walk(config, ['colors']);
    authored.set(name, entries);
  }
  const bases = isRecord(modeBases) ? modeBases : {};
  const contexts = new Map<string, ExportToken[]>();
  for (const name of authored.keys()) {
    const chain = [name];
    for (
      let base = bases[name];
      typeof base === 'string' && !chain.includes(base);
      base = bases[base]
    ) {
      chain.push(base);
    }
    if (!chain.includes(mode)) chain.push(mode);
    const tokens: ExportToken[] = [];
    for (const [path, segments] of all) {
      const source = chain
        .map((link) => authored.get(link)?.get(path))
        .find((entry) => entry !== undefined);
      const missing: Fail = failure('toDTCG', path);
      if (source === undefined) {
        missing(
          `has no value in mode '${name}', so a DTCG context cannot state it`
        );
      }
      tokens.push({
        path,
        segments,
        value: source.value,
        kind: 'scalar',
        metadata: metadata.modes?.[name]?.tokens[path] ?? { $type: 'color' },
      });
    }
    contexts.set(name, tokens);
  }
  return { initial: mode, contexts };
}

function modeValue(
  exporter: Exporter,
  token: ExportToken,
  palette: DTCGJson
): DTCGJson {
  const fail: Fail = failure('toDTCG', token.path);
  const value = String(token.value);
  const inPalette =
    isRecord(palette) && walkDotPath(palette, value) !== undefined;
  return !inPalette
    ? cssToColor(fail, value, fallbackHex(token.metadata?.hex, value))
    : exporter.translate(fail, `colors.${value}`);
}

function layerDocument(
  tokens: ExportToken[],
  metadata: LayerMetadata | undefined,
  convert: (token: ExportToken) => DTCGObject
): MutableObject {
  const document: MutableObject = {};
  for (const token of tokens) place(document, token.segments, convert(token));
  return annotateGroups(document, metadata?.groups ?? {});
}

export function toDTCG(theme: DTCGExportableTheme): DTCGDocument {
  const data = Object.fromEntries(themeEntries(theme));
  const metadata = readMetadata(data[METADATA_SCALE]);
  const { manifest } = theme;
  const contextual = Object.keys(manifest.contextualVars ?? {});
  if (contextual.length > 0) {
    failure(
      'toDTCG',
      contextual.join(', ')
    )('declares contextual variables, which have no DTCG form');
  }
  const emitted = emittedScales(manifest);
  const exporter = new Exporter();
  const tokens: ExportToken[] = [];
  const scalarScales: string[] = [];
  for (const [name, scale] of Object.entries(data)) {
    if (STRUCTURAL.has(name) || name.startsWith('_')) continue;
    const fail: Fail = failure('toDTCG', name);
    if (!isRecord(scale)) fail(`is not a scale, got ${JSON.stringify(scale)}`);
    leafSegments(fail, scale, [name], tokens);
    scalarScales.push(name);
  }
  const declarations = ownValue(theme, '__declarationScales');
  if (isRecord(declarations)) {
    const rooted = (path: string) => metadata.base.tokens[path] !== undefined;
    for (const [name, values] of Object.entries(declarations)) {
      if (!isRecord(values)) continue;
      const keys = Object.keys(values);
      for (const [index, segments] of keySegments(
        name,
        keys,
        rooted
      ).entries()) {
        const value = values[keys[index]];
        if (!isRecord(value)) continue;
        tokens.push({
          path: segments.join('.'),
          segments,
          value,
          kind: 'typography',
        });
      }
    }
  }
  const breakpoints = data.breakpoints;
  if (isRecord(breakpoints)) {
    for (const [name, width] of Object.entries(breakpoints)) {
      if (typeof width !== 'number') continue;
      const segments = ['breakpoints', name];
      tokens.push({
        path: segments.join('.'),
        segments,
        value: `${width}px`,
        kind: 'breakpoint',
      });
    }
  }
  for (const token of tokens) {
    token.metadata = metadata.base.tokens[token.path];
    exporter.register(token);
  }
  const modes = modeTokens(data, metadata);
  for (const contextTokens of modes?.contexts.values() ?? []) {
    for (const token of contextTokens) exporter.register(token);
  }

  const groups: LayerMetadata['groups'] = { ...metadata.base.groups };
  for (const name of scalarScales) {
    const extensions = withAnimus(groups[name]?.$extensions, {
      emit: emitted.has(name) ? undefined : false,
    });
    const group: GroupMetadata = { ...groups[name] };
    delete group.$extensions;
    if (extensions !== undefined) group.$extensions = extensions;
    groups[name] = group;
  }
  const base = layerDocument(tokens, { tokens: {}, groups }, (token) =>
    exporter.token(token)
  );
  if (modes === undefined) return base;

  const resolver = metadata.resolver ?? { set: 'tokens', modifier: 'mode' };
  const contexts: { [context: string]: DTCGObject[] } = {};
  for (const [name, contextTokens] of modes.contexts) {
    contexts[name] = [
      layerDocument(contextTokens, metadata.modes?.[name], (token) => ({
        $type: 'color',
        $value: modeValue(exporter, token, data.colors),
        ...annotated(token.metadata),
      })),
    ];
  }
  const modifierExtensions = withAnimus(resolver.modifierExtensions, {
    systemPreference: data.systemPreference,
    browserColorScheme: data.browserColorScheme,
    basedOn: data.modeBases,
  });
  const set: DTCGSet = { sources: [base] };
  if (resolver.setDescription !== undefined)
    set.description = resolver.setDescription;
  if (resolver.setExtensions !== undefined)
    set.$extensions = resolver.setExtensions;
  const modifier: DTCGModifier = { contexts, default: modes.initial };
  if (resolver.modifierDescription !== undefined) {
    modifier.description = resolver.modifierDescription;
  }
  if (modifierExtensions !== undefined)
    modifier.$extensions = modifierExtensions;
  const document: DTCGResolverDocument = {
    version: RESOLVER_VERSION,
    sets: { [resolver.set]: set },
    modifiers: { [resolver.modifier]: modifier },
    resolutionOrder: [
      { $ref: `#/sets/${resolver.set}` },
      { $ref: `#/modifiers/${resolver.modifier}` },
    ],
  };
  if (resolver.name !== undefined) document.name = resolver.name;
  if (resolver.description !== undefined)
    document.description = resolver.description;
  return document;
}
