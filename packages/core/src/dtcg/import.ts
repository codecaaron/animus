import { createTheme } from '../theme/createTheme';
import {
  aliasTarget,
  animusPath,
  ANIMUS_EXTENSION,
  BORDER_FIELDS,
  colorToCss,
  cubicBezierToCss,
  describe,
  DIMENSION_UNITS,
  DURATION_UNITS,
  type Fail,
  failure,
  fontFamilyToCss,
  fontWeightToCss,
  isList,
  isRecord,
  isTokenType,
  measureToCss,
  METADATA_SCALE,
  numberToCss,
  RESOLVER_VERSION,
  SHADOW_FIELDS,
  strokeStyleToCss,
  TRANSITION_FIELDS,
  TYPOGRAPHY_FIELDS,
} from './values';

import type { ColorModeOptions, ThemeStructuralKey } from '../types/theme';
import type {
  DTCGMetadata,
  GroupMetadata,
  LayerMetadata,
  ResolverMetadata,
  TokenMetadata,
} from './metadata';
import type {
  DTCGContextName,
  DTCGImportOptions,
  DTCGJson,
  DTCGObject,
  DTCGSources,
  DTCGThemeBuilder,
  DTCGTokenType,
} from './types';

interface SourceToken {
  path: string;
  segments: string[];
  node: DTCGObject;
  declared?: DTCGTokenType;
  inherited?: DTCGTokenType;
}

interface Layer {
  tokens: Map<string, SourceToken>;
  groupTypes: Map<string, DTCGTokenType>;
  metadata: LayerMetadata;
}

interface ModeSource {
  name: string;
  initial: string;
  contexts: Map<string, Layer>;
  description?: string;
  extensions?: DTCGObject;
}

interface ScaleTree {
  [key: string]: string | number | ScaleTree;
}

type TypographyValues = { [field: string]: string | number };

interface ThemeSteps {
  addBreakpoints(breakpoints: { [name: string]: number }): ThemeSteps;
  addScale(config: {
    name: string;
    values: ScaleTree | DTCGMetadata;
    emit?: boolean;
  }): ThemeSteps;
  addDeclarationScale(config: {
    name: string;
    values: { [key: string]: TypographyValues };
  }): ThemeSteps;
  addColorModes(
    initialMode: string,
    modeConfig: { [mode: string]: ScaleTree },
    options?: ColorModeOptions<Record<string, true>>
  ): ThemeSteps;
}

const TOKEN_KEYS = new Set([
  '$value',
  '$type',
  '$description',
  '$deprecated',
  '$extensions',
]);
const GROUP_KEYS = new Set([
  '$type',
  '$description',
  '$deprecated',
  '$extensions',
]);
const RESERVED_SCALES: ReadonlySet<string> = new Set([
  'modes',
  'mode',
  'systemPreference',
  'browserColorScheme',
  'modeBases',
  '__emitted',
  '__declarationScales',
  'manifest',
  'serialize',
  'varRef',
] satisfies ThemeStructuralKey[]);

function annotations(fail: Fail, node: DTCGObject): GroupMetadata {
  const { $description, $deprecated, $extensions } = node;
  if ($description !== undefined && typeof $description !== 'string') {
    fail(`$description must be a string, got ${describe($description)}`);
  }
  if (
    $deprecated !== undefined &&
    typeof $deprecated !== 'boolean' &&
    typeof $deprecated !== 'string'
  ) {
    fail(
      `$deprecated must be a boolean or a string, got ${describe($deprecated)}`
    );
  }
  if ($extensions !== undefined && !isRecord($extensions)) {
    fail(`$extensions must be an object, got ${describe($extensions)}`);
  }
  const metadata: GroupMetadata = {};
  if ($description !== undefined) metadata.$description = $description;
  if ($deprecated !== undefined) metadata.$deprecated = $deprecated;
  if ($extensions !== undefined) metadata.$extensions = $extensions;
  return metadata;
}

function declaredType(fail: Fail, node: DTCGObject): DTCGTokenType | undefined {
  const type = node.$type;
  if (type === undefined) return undefined;
  if (!isTokenType(type))
    fail(`$type ${describe(type)} is not a DTCG token type`);
  return type;
}

function readGroup(layer: Layer, group: DTCGObject, segments: string[]): void {
  const path = segments.join('.');
  const fail: Fail = failure(
    'fromDTCG',
    path === '' ? '(document root)' : path
  );
  for (const key of Object.keys(group)) {
    if (!key.startsWith('$') || key === '$root') continue;
    if (key === '$extends') {
      fail(
        'uses $extends, which Animus does not support; inline the extended group'
      );
    }
    if (key === '$schema' && segments.length === 0) continue;
    if (!GROUP_KEYS.has(key)) fail(`has an unknown group property '${key}'`);
  }
  const type = declaredType(fail, group);
  if (type !== undefined) layer.groupTypes.set(path, type);
  const metadata: GroupMetadata = annotations(fail, group);
  if (segments.length === 0 && typeof group.$schema === 'string') {
    metadata.$schema = group.$schema;
  }
  if (Object.keys(metadata).length > 0) {
    layer.metadata.groups[path] = {
      ...layer.metadata.groups[path],
      ...metadata,
    };
  }
  for (const [key, child] of Object.entries(group)) {
    if (key.startsWith('$') && key !== '$root') continue;
    const childSegments = [...segments, key];
    const childFail: Fail = failure('fromDTCG', childSegments.join('.'));
    if (/[.{}]/.test(key)) {
      childFail(
        "is not a valid name: DTCG names cannot contain '.', '{' or '}'"
      );
    }
    if (key === '_') {
      childFail(
        "uses the name '_', which Animus reserves for a group's default token; use $root"
      );
    }
    if (!isRecord(child)) {
      childFail(`must be a token or a group, got ${describe(child)}`);
    }
    if ('$value' in child) {
      if (segments.length === 0) {
        childFail(
          'is a token at the document root; Animus scales are top-level groups, so put it in one'
        );
      }
      readToken(layer, child, childSegments);
    } else if (key === '$root') {
      childFail('must be a token');
    } else {
      readGroup(layer, child, childSegments);
    }
  }
}

function readToken(layer: Layer, node: DTCGObject, segments: string[]): void {
  const path = segments.join('.');
  const fail: Fail = failure('fromDTCG', path);
  for (const key of Object.keys(node)) {
    if (!TOKEN_KEYS.has(key)) fail(`has an unknown token property '${key}'`);
  }
  if (segments.length === 2 && segments[1] === '$root') {
    fail(
      'is a $root token directly in a top-level group; an Animus scale has no root value'
    );
  }
  annotations(fail, node);
  layer.tokens.set(path, {
    path,
    segments,
    node,
    declared: declaredType(fail, node),
  });
}

function emptyLayer(): Layer {
  return {
    tokens: new Map(),
    groupTypes: new Map(),
    metadata: { tokens: {}, groups: {} },
  };
}

function readLayer(documents: DTCGObject[]): Layer {
  const layer = emptyLayer();
  for (const document of documents) readGroup(layer, document, []);
  return layer;
}

function assertTree(paths: ReadonlySet<string>): void {
  for (const path of paths) {
    for (
      let dot = path.lastIndexOf('.');
      dot > 0;
      dot = path.lastIndexOf('.', dot - 1)
    ) {
      if (paths.has(path.slice(0, dot))) {
        failure(
          'fromDTCG',
          path.slice(0, dot)
        )(
          `is a token in one source and a group in another (it contains '${path}')`
        );
      }
    }
  }
}

function inheritTypes(
  tokens: Iterable<SourceToken>,
  scopes: readonly ReadonlyMap<string, DTCGTokenType>[]
): void {
  for (const token of tokens) {
    for (let depth = token.segments.length - 1; depth >= 0; depth -= 1) {
      const group = token.segments.slice(0, depth).join('.');
      const scope = scopes.findLast((types) => types.has(group));
      if (scope !== undefined) {
        token.inherited = scope.get(group);
        break;
      }
    }
  }
}

function expandSources(
  label: string,
  list: DTCGJson,
  sets: DTCGObject,
  files: DTCGSources,
  trail: string[]
): DTCGObject[] {
  const fail: Fail = failure('fromDTCG', label);
  if (!isList(list)) fail(`sources must be an array, got ${describe(list)}`);
  return list.flatMap((source, index) => {
    const sourceFail: Fail = failure('fromDTCG', `${label}[${index}]`);
    if (!isRecord(source))
      sourceFail(
        `must be a token document or a { $ref }, got ${describe(source)}`
      );
    const ref = source.$ref;
    if (ref === undefined) return [source];
    if (typeof ref !== 'string')
      sourceFail(`$ref must be a string, got ${describe(ref)}`);
    const setName = /^#\/sets\/(.+)$/.exec(ref)?.[1];
    if (setName !== undefined) {
      const set = sets[setName];
      if (!isRecord(set))
        sourceFail(
          `references set '${setName}', which the resolver does not define`
        );
      if (trail.includes(setName)) {
        sourceFail(
          `references set '${setName}' circularly (${[...trail, setName].join(' → ')})`
        );
      }
      return expandSources(
        `sets.${setName}.sources`,
        set.sources,
        sets,
        files,
        [...trail, setName]
      );
    }
    if (ref.startsWith('#')) {
      sourceFail(
        `$ref '${ref}' is a JSON Pointer Animus does not follow; reference a set or a provided source`
      );
    }
    const file = Object.hasOwn(files, ref) ? files[ref] : undefined;
    if (file === undefined) {
      sourceFail(
        `$ref '${ref}' was not provided; pass its document in options.sources['${ref}']`
      );
    }
    return [file];
  });
}

interface Normalized {
  base: Layer;
  after: Layer;
  modes?: ModeSource;
  resolver?: ResolverMetadata;
}

function stringField(
  fail: Fail,
  value: DTCGJson,
  field: string
): string | undefined {
  if (value !== undefined && typeof value !== 'string') {
    fail(`${field} must be a string, got ${describe(value)}`);
  }
  return value;
}

function extensionsField(fail: Fail, value: DTCGJson): DTCGObject | undefined {
  if (value !== undefined && !isRecord(value)) {
    fail(`$extensions must be an object, got ${describe(value)}`);
  }
  return value;
}

function normalize(document: DTCGObject, files: DTCGSources): Normalized {
  if (!('resolutionOrder' in document)) {
    return { base: readLayer([document]), after: emptyLayer() };
  }
  const fail: Fail = failure('fromDTCG', '(resolver)');
  if (document.version !== RESOLVER_VERSION) {
    fail(
      `version must be '${RESOLVER_VERSION}', got ${describe(document.version)}`
    );
  }
  const sets = isRecord(document.sets) ? document.sets : {};
  const modifiers = isRecord(document.modifiers) ? document.modifiers : {};
  const order = document.resolutionOrder;
  if (!isList(order))
    fail(`resolutionOrder must be an array, got ${describe(order)}`);
  const baseSources: DTCGObject[] = [];
  const afterSources: DTCGObject[] = [];
  const setEntries: { name: string; set: DTCGObject }[] = [];
  let modes: ModeSource | undefined;
  for (const [index, item] of order.entries()) {
    const itemFail: Fail = failure('fromDTCG', `resolutionOrder[${index}]`);
    if (!isRecord(item))
      itemFail(
        `must be a { $ref } or an inline set or modifier, got ${describe(item)}`
      );
    let kind: 'set' | 'modifier';
    let name: string;
    let entry: DTCGJson;
    if (typeof item.$ref === 'string') {
      const match = /^#\/(sets|modifiers)\/(.+)$/.exec(item.$ref);
      if (match === null)
        itemFail(
          `$ref '${item.$ref}' must point at #/sets/<name> or #/modifiers/<name>`
        );
      kind = match[1] === 'sets' ? 'set' : 'modifier';
      name = match[2];
      entry = (kind === 'set' ? sets : modifiers)[name];
      if (!isRecord(entry))
        itemFail(
          `references ${kind} '${name}', which the resolver does not define`
        );
    } else if (item.type === 'set' || item.type === 'modifier') {
      kind = item.type;
      if (typeof item.name !== 'string')
        itemFail('an inline set or modifier needs a name');
      name = item.name;
      entry = item;
    } else {
      itemFail(
        'must be a { $ref } or an inline item with type "set" or "modifier"'
      );
    }
    if (!isRecord(entry)) itemFail('is not an object');
    if (kind === 'set') {
      const sources = expandSources(
        `sets.${name}.sources`,
        entry.sources,
        sets,
        files,
        [name]
      );
      (modes === undefined ? baseSources : afterSources).push(...sources);
      setEntries.push({ name, set: entry });
      continue;
    }
    if (modes !== undefined) {
      itemFail(
        `is a second modifier ('${name}' after '${modes.name}'); Animus has one color-mode axis`
      );
    }
    const contextsEntry = entry.contexts;
    if (!isRecord(contextsEntry) || Object.keys(contextsEntry).length === 0) {
      itemFail(`modifier '${name}' must declare at least one context`);
    }
    const contexts = new Map<string, Layer>();
    for (const [context, sources] of Object.entries(contextsEntry)) {
      contexts.set(
        context,
        readLayer(
          expandSources(
            `modifiers.${name}.contexts.${context}`,
            sources,
            sets,
            files,
            []
          )
        )
      );
    }
    const initial = entry.default ?? Object.keys(contextsEntry)[0];
    if (typeof initial !== 'string' || !contexts.has(initial)) {
      itemFail(
        `modifier '${name}' default ${describe(initial)} is not one of its contexts`
      );
    }
    modes = {
      name,
      initial,
      contexts,
      description: stringField(itemFail, entry.description, 'description'),
      extensions: extensionsField(itemFail, entry.$extensions),
    };
  }
  const single = setEntries.length === 1 ? setEntries[0] : undefined;
  const resolver: ResolverMetadata = {
    set: single?.name ?? 'tokens',
    modifier: modes?.name ?? 'mode',
  };
  const name = stringField(fail, document.name, 'name');
  const description = stringField(fail, document.description, 'description');
  const setDescription =
    single && stringField(fail, single.set.description, 'description');
  const setExtensions = single && extensionsField(fail, single.set.$extensions);
  if (name !== undefined) resolver.name = name;
  if (description !== undefined) resolver.description = description;
  if (setDescription !== undefined) resolver.setDescription = setDescription;
  if (setExtensions !== undefined) resolver.setExtensions = setExtensions;
  if (modes?.description !== undefined)
    resolver.modifierDescription = modes.description;
  if (modes?.extensions !== undefined)
    resolver.modifierExtensions = modes.extensions;
  const normalized: Normalized = {
    base: readLayer(baseSources),
    after: readLayer(afterSources),
    resolver,
  };
  if (modes !== undefined) normalized.modes = modes;
  return normalized;
}

function setNested(
  tree: ScaleTree,
  segments: readonly string[],
  value: string | number
): void {
  let cursor = tree;
  for (const segment of segments.slice(0, -1)) {
    const key = segment === '$root' ? '_' : segment;
    const next = cursor[key];
    if (typeof next === 'object') {
      cursor = next;
    } else {
      const branch: ScaleTree = {};
      cursor[key] = branch;
      cursor = branch;
    }
  }
  const last = segments[segments.length - 1];
  cursor[last === '$root' ? '_' : last] = value;
}

class Importer {
  readonly types = new Map<string, DTCGTokenType>();

  constructor(
    readonly lookup: (path: string) => SourceToken | undefined,
    readonly metadata: LayerMetadata
  ) {}

  typeOf(token: SourceToken, trail: string[] = []): DTCGTokenType {
    const known = this.types.get(token.path);
    if (known !== undefined) return known;
    const fail: Fail = failure('fromDTCG', token.path);
    let type = token.declared;
    const target = aliasTarget(token.node.$value);
    if (type === undefined && target !== undefined) {
      if (trail.includes(token.path)) {
        fail(
          `is part of an alias cycle (${[...trail, token.path].join(' → ')})`
        );
      }
      const found = this.lookup(target);
      if (found === undefined)
        fail(`aliases {${target}}, which names no token`);
      type = this.typeOf(found, [...trail, token.path]);
    }
    type ??= token.inherited;
    if (type === undefined) {
      fail('has no $type; declare one on the token or on a parent group');
    }
    this.types.set(token.path, type);
    return type;
  }

  reference(fail: Fail, target: string, expected: DTCGTokenType): string {
    const found = this.lookup(target);
    if (found === undefined) fail(`aliases {${target}}, which names no token`);
    const type = this.typeOf(found);
    if (type !== expected) {
      fail(
        `aliases {${target}}, a ${type} token, where a ${expected} is required`
      );
    }
    if (found.segments[0] === 'breakpoints') {
      fail(
        `aliases {${target}}; Animus breakpoints cannot be referenced from token values`
      );
    }
    return `{${animusPath(found.segments)}}`;
  }

  field(
    fail: Fail,
    token: SourceToken,
    field: string,
    value: DTCGJson,
    type: DTCGTokenType
  ): string | number {
    const fieldFail: Fail = failure(
      'fromDTCG',
      `${token.path}.$value.${field}`
    );
    const target = aliasTarget(value);
    if (target !== undefined) return this.reference(fieldFail, target, type);
    if (type === 'color') {
      const color = colorToCss(fieldFail, value);
      if (color.hex !== undefined) {
        const entry = this.entry(token);
        entry.fieldHex = {
          ...entry.fieldHex,
          [field]: { css: color.css, hex: color.hex },
        };
      }
      return color.css;
    }
    return this.literal(fieldFail, value, type);
  }

  literal(fail: Fail, value: DTCGJson, type: DTCGTokenType): string | number {
    switch (type) {
      case 'dimension':
        return measureToCss(fail, value, DIMENSION_UNITS, 'dimension');
      case 'duration':
        return measureToCss(fail, value, DURATION_UNITS, 'duration');
      case 'number':
        return numberToCss(fail, value);
      case 'fontWeight':
        return fontWeightToCss(fail, value);
      case 'fontFamily':
        return fontFamilyToCss(fail, value);
      case 'cubicBezier':
        return cubicBezierToCss(fail, value);
      case 'strokeStyle':
        return strokeStyleToCss(fail, value);
      default:
        return fail(`cannot hold a ${type} value here`);
    }
  }

  entry(token: SourceToken): TokenMetadata {
    const existing = this.metadata.tokens[token.path];
    if (existing !== undefined) return existing;
    const fail: Fail = failure('fromDTCG', token.path);
    const created: TokenMetadata = {
      $type: this.typeOf(token),
      ...annotations(fail, token.node),
    };
    this.metadata.tokens[token.path] = created;
    return created;
  }

  fields(
    fail: Fail,
    token: SourceToken,
    value: DTCGJson,
    fields: { readonly [field: string]: DTCGTokenType },
    prefix: string,
    optional: readonly string[] = []
  ): (string | number)[] {
    if (!isRecord(value))
      fail(
        `must be an object with ${Object.keys(fields).join(', ')}, got ${describe(value)}`
      );
    for (const key of Object.keys(value)) {
      if (!(key in fields) && !optional.includes(key))
        fail(`has an unknown property '${prefix}${key}'`);
    }
    return Object.entries(fields).map(([field, type]) => {
      if (value[field] === undefined) fail(`is missing '${prefix}${field}'`);
      return this.field(fail, token, `${prefix}${field}`, value[field], type);
    });
  }

  scalar(token: SourceToken): string | number {
    const fail: Fail = failure('fromDTCG', token.path);
    const type = this.typeOf(token);
    this.entry(token);
    const value = token.node.$value;
    const target = aliasTarget(value);
    if (target !== undefined) return this.reference(fail, target, type);
    switch (type) {
      case 'color': {
        const color = colorToCss(fail, value);
        if (color.hex !== undefined) {
          this.entry(token).hex = { css: color.css, hex: color.hex };
        }
        return color.css;
      }
      case 'shadow': {
        const layers = isList(value) ? value : [value];
        if (layers.length === 0) fail('is an empty shadow list');
        if (isList(value)) this.entry(token).list = true;
        return layers
          .map((layer, index) => {
            const layerTarget = aliasTarget(layer);
            if (layerTarget !== undefined)
              return this.reference(fail, layerTarget, 'shadow');
            const prefix = isList(value) ? `${index}.` : '';
            const [x, y, blur, spread, color] = this.fields(
              fail,
              token,
              layer,
              SHADOW_FIELDS,
              prefix,
              ['inset']
            );
            const inset = isRecord(layer) ? layer.inset : undefined;
            if (inset !== undefined && typeof inset !== 'boolean') {
              fail(
                `'${prefix}inset' must be a boolean, got ${describe(inset)}`
              );
            }
            return `${inset === true ? 'inset ' : ''}${x} ${y} ${blur} ${spread} ${color}`;
          })
          .join(', ');
      }
      case 'border':
        return this.fields(fail, token, value, BORDER_FIELDS, '').join(' ');
      case 'transition':
        return this.fields(fail, token, value, TRANSITION_FIELDS, '').join(' ');
      case 'gradient':
        return fail(
          'is a gradient; a DTCG gradient has stops but no geometry, so it has no CSS value without inventing a gradient function and angle'
        );
      case 'typography':
        return fail('is a typography token in a scalar scale');
      default:
        return this.literal(fail, value, type);
    }
  }

  typography(token: SourceToken, trail: string[] = []): TypographyValues {
    const fail: Fail = failure('fromDTCG', token.path);
    this.entry(token);
    const target = aliasTarget(token.node.$value);
    if (target !== undefined) {
      const found = this.lookup(target);
      if (found === undefined)
        fail(`aliases {${target}}, which names no token`);
      if (trail.includes(found.path))
        fail(
          `is part of an alias cycle (${[...trail, found.path].join(' → ')})`
        );
      return this.typography(found, [...trail, token.path]);
    }
    const values = this.fields(
      fail,
      token,
      token.node.$value,
      TYPOGRAPHY_FIELDS,
      ''
    );
    return Object.fromEntries(
      Object.keys(TYPOGRAPHY_FIELDS).map((field, index) => [
        field,
        values[index],
      ])
    );
  }
}

function modeOptions(
  extensions: DTCGObject | undefined,
  supplied: ColorModeOptions<Record<string, true>> | undefined
): ColorModeOptions<Record<string, true>> | undefined {
  const carried = extensions?.[ANIMUS_EXTENSION];
  const options: { [key: string]: DTCGJson } = {};
  if (isRecord(carried)) {
    for (const key of ['systemPreference', 'browserColorScheme', 'basedOn']) {
      if (carried[key] !== undefined) options[key] = carried[key];
    }
  }
  const merged = { ...options, ...supplied };
  return Object.keys(merged).length === 0
    ? undefined
    : (merged as ColorModeOptions<Record<string, true>>);
}

export function fromDTCG<
  const Doc extends DTCGObject,
  const Files extends DTCGSources = {},
>(
  document: Doc,
  options?: DTCGImportOptions<DTCGContextName<Doc>, Files>
): DTCGThemeBuilder<Doc, Files> {
  const { base, after, modes, resolver } = normalize(
    document,
    options?.sources ?? {}
  );
  const resolved = new Set([...base.tokens.keys(), ...after.tokens.keys()]);
  assertTree(resolved);
  inheritTypes(
    [...base.tokens.values(), ...after.tokens.values()],
    [base.groupTypes, after.groupTypes]
  );
  for (const layer of modes?.contexts.values() ?? []) {
    assertTree(new Set([...resolved, ...layer.tokens.keys()]));
    inheritTypes(layer.tokens.values(), [
      base.groupTypes,
      layer.groupTypes,
      after.groupTypes,
    ]);
  }
  const modePaths = new Set<string>();
  for (const layer of modes?.contexts.values() ?? []) {
    for (const path of layer.tokens.keys()) modePaths.add(path);
  }
  for (const path of after.tokens.keys()) {
    if (modePaths.has(path)) {
      failure(
        'fromDTCG',
        path
      )(
        `varies by mode, but a set after modifier '${modes?.name}' overrides it in every context`
      );
    }
    base.tokens.set(path, after.tokens.get(path)!);
  }
  Object.assign(base.metadata.groups, after.metadata.groups);
  const initialLayer = modes?.contexts.get(modes.initial);
  const lookup = (path: string): SourceToken | undefined =>
    modePaths.has(path)
      ? (initialLayer?.tokens.get(path) ??
        base.tokens.get(path) ??
        [...(modes?.contexts.values() ?? [])]
          .find((layer) => layer.tokens.has(path))
          ?.tokens.get(path))
      : base.tokens.get(path);
  const importer = new Importer(lookup, base.metadata);

  const groups = new Map<string, SourceToken[]>();
  for (const token of base.tokens.values()) {
    if (modePaths.has(token.path)) continue;
    const name = token.segments[0];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(token);
  }

  let builder: ThemeSteps = createTheme();
  for (const [name, tokens] of groups) {
    const fail: Fail = failure('fromDTCG', name);
    if (RESERVED_SCALES.has(name) || name.startsWith('_')) {
      fail(
        name.startsWith('_')
          ? "starts with '_', which Animus reserves for private theme keys"
          : 'is a reserved Animus theme key; rename the group'
      );
    }
    if (name === 'breakpoints') {
      const breakpoints: { [name: string]: number } = {};
      for (const token of tokens) {
        const tokenFail: Fail = failure('fromDTCG', token.path);
        const value = token.node.$value;
        if (
          token.segments.length !== 2 ||
          importer.typeOf(token) !== 'dimension' ||
          !isRecord(value) ||
          value.unit !== 'px' ||
          typeof value.value !== 'number'
        ) {
          tokenFail(
            'must be a literal px dimension directly in breakpoints; Animus breakpoints are pixel widths'
          );
        }
        importer.entry(token);
        breakpoints[token.segments[1]] = Number(
          measureToCss(tokenFail, value, ['px'], 'dimension').slice(0, -2)
        );
      }
      builder = builder.addBreakpoints(breakpoints);
      continue;
    }
    const typography = tokens.filter(
      (token) => importer.typeOf(token) === 'typography'
    );
    if (typography.length > 0) {
      const other = tokens.find(
        (token) => importer.typeOf(token) !== 'typography'
      );
      if (other !== undefined) {
        failure(
          'fromDTCG',
          other.path
        )(
          `is a ${importer.typeOf(other)} token in '${name}', which holds typography; Animus keeps typography in its own declaration scale`
        );
      }
      const values: { [key: string]: TypographyValues } = {};
      for (const token of tokens) {
        values[animusPath(token.segments.slice(1))] =
          importer.typography(token);
      }
      builder = builder.addDeclarationScale({ name, values });
      continue;
    }
    const values: ScaleTree = {};
    for (const token of tokens)
      setNested(values, token.segments.slice(1), importer.scalar(token));
    const carried = base.metadata.groups[name]?.$extensions?.[ANIMUS_EXTENSION];
    const emit = !(isRecord(carried) && carried.emit === false);
    builder = builder.addScale({ name, values, emit });
  }

  const metadata: DTCGMetadata = { base: base.metadata };
  if (resolver !== undefined) metadata.resolver = resolver;
  if (modes !== undefined) {
    metadata.modes = {};
    const config: { [mode: string]: ScaleTree } = {};
    for (const [context, layer] of modes.contexts) {
      const tree: ScaleTree = {};
      const contextImporter = new Importer(
        (path) => layer.tokens.get(path) ?? lookup(path),
        layer.metadata
      );
      for (const path of modePaths) {
        const own = layer.tokens.get(path);
        const token = own ?? base.tokens.get(path);
        const fail: Fail = failure('fromDTCG', path);
        if (token === undefined) {
          fail(
            `is set in some contexts of modifier '${modes.name}' but has no value in context '${context}' and no base value`
          );
        }
        if (token.segments[0] !== 'colors' || token.segments.length < 2) {
          fail(
            "varies by mode, but Animus color modes vary only tokens under 'colors'"
          );
        }
        if (contextImporter.typeOf(token) !== 'color') {
          fail(
            `varies by mode as a ${contextImporter.typeOf(token)} token; Animus color modes vary only colors`
          );
        }
        if (own === undefined) {
          layer.metadata.tokens[path] = base.metadata.tokens[path] ?? {
            $type: 'color',
            ...annotations(fail, token.node),
          };
        } else {
          contextImporter.entry(token);
        }
        const target = aliasTarget(token.node.$value);
        let value: string;
        if (target === undefined) {
          const color = colorToCss(fail, token.node.$value);
          if (color.hex !== undefined) {
            layer.metadata.tokens[path].hex = {
              css: color.css,
              hex: color.hex,
            };
          }
          value = color.css;
        } else {
          if (modePaths.has(target)) {
            fail(
              `aliases {${target}}, which also varies by mode; Animus modes reference palette colors`
            );
          }
          const found = base.tokens.get(target);
          if (found === undefined)
            fail(`aliases {${target}}, which names no token`);
          if (
            found.segments[0] !== 'colors' ||
            importer.typeOf(found) !== 'color'
          ) {
            fail(
              `aliases {${target}}; Animus color modes reference colors in the 'colors' palette`
            );
          }
          value = animusPath(found.segments.slice(1));
        }
        setNested(tree, token.segments.slice(1), value);
      }
      config[context] = tree;
      metadata.modes[context] = layer.metadata;
    }
    for (const path of modePaths) delete base.metadata.tokens[path];
    builder = builder.addColorModes(
      modes.initial,
      config,
      modeOptions(modes.extensions, options?.modes)
    );
  }
  builder = builder.addScale({ name: METADATA_SCALE, values: metadata });
  return builder as DTCGThemeBuilder<Doc, Files>;
}
