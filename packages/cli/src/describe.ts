import {
  registeredKeyframes,
  systemThemeValues,
} from '@animus-ui/extract/pipeline';
import { posix } from 'node:path';

import type {
  ExtractChainFact,
  FullProjectManifest,
  JsonBlock,
  JsonValue,
  SystemColorModes,
  SystemConfig,
} from '@animus-ui/extract/pipeline';

export const DESCRIBE_SCHEMA = 2;

export interface AnimusDescription {
  schema: typeof DESCRIBE_SCHEMA;
  root: string;
  system: string;
  breakpoints: DescribedBreakpoint[];
  colorModes: DescribedColorModes | null;
  scales: DescribedScale[];
  declarationScales: DescribedDeclarationScale[];
  contextualVariables: string[];
  groups: DescribedGroup[];
  props: DescribedProp[];
  selectors: DescribedSelector[];
  conditions: DescribedCondition[];
  keyframes: DescribedKeyframes[];
  positionTries: DescribedPositionTry[];
  viewTransitions: DescribedViewTransition[];
  components: DescribedComponent[];
}

export interface DescribedBreakpoint {
  name: string;
  value: string;
}

export interface DescribedColorModes {
  attribute: string;
  modes: string[];
  default: string | null;
  systemPreference: { light: string; dark: string } | null;
}

export interface DescribedScale {
  name: string;
  tokens: DescribedToken[];
}

export interface DescribedToken {
  key: string;
  css: string;
  value: string;
  cssVariable: string | null;
  modes: Record<string, string> | null;
}

export interface DescribedDeclarationScale {
  name: string;
  members: string[];
  values: Record<string, Record<string, string | number>>;
}

export interface DescribedGroup {
  name: string;
  props: string[];
}

export interface DescribedProp {
  name: string;
  properties: string[];
  scale: string | null;
  scaleKeys: string[] | null;
  strict: boolean;
  negative: boolean;
  transform: string | null;
  groups: string[];
}

export interface DescribedSelector {
  name: string;
  selector: string;
}

export interface DescribedCondition {
  name: string;
  query: string;
  kind: string;
}

export interface DescribedKeyframes {
  reference: string;
  collection: string;
  key: string;
  name: string;
  frames: Record<string, JsonBlock>;
}

export interface DescribedPositionTry {
  reference: string;
  collection: string;
  key: string;
  name: string;
  descriptors: JsonBlock;
}

export interface DescribedViewTransition {
  reference: string;
  collection: string;
  key: string;
  name: string;
  slots: Record<string, JsonBlock>;
}

export interface DescribedVariant {
  prop: string;
  options: string[];
  default: string | null;
}

export interface DescribedComponent {
  id: string;
  name: string;
  file: string;
  terminal: string;
  element: string | null;
  extends: string | null;
  variants: DescribedVariant[];
  compounds: Array<Record<string, string>>;
  states: string[];
  groups: string[];
  props: string[];
}

export type AnalysedProject = Pick<
  FullProjectManifest,
  'fileFacts' | 'components' | 'as_component_targets'
>;

interface PropConfigEntry {
  property?: string;
  properties?: string[];
  scale?: string | Array<string | number> | Record<string, string | number>;
  strict?: boolean;
  negative?: boolean;
  transform?: string;
}

interface DeclarationScaleEntry {
  members: string[];
  values: Record<string, Record<string, string | number>>;
}

interface ConditionAlias {
  value: string;
  kind?: string;
}

const parseRecord = <Value>(json: string | null | undefined) =>
  (json ? JSON.parse(json) : {}) as Record<string, Value>;

const isRecord = (value: JsonValue | undefined): value is JsonBlock =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function describeScales(
  system: SystemConfig,
  colorModes: SystemColorModes | null,
  values: Readonly<Record<string, string>>
): Pick<AnimusDescription, 'scales' | 'breakpoints'> {
  const scales = parseRecord<string | number>(system.scalesJson);
  const variables = parseRecord<string>(system.variableMapJson);
  const byScale = new Map<string, DescribedToken[]>();
  const breakpoints: DescribedBreakpoint[] = [];
  for (const [path, raw] of Object.entries(scales)) {
    const dot = path.indexOf('.');
    if (dot === -1) continue;
    const scale = path.slice(0, dot);
    const key = path.slice(dot + 1);
    const css = String(raw);
    if (scale === 'breakpoints') {
      breakpoints.push({ name: key, value: css });
      continue;
    }
    let modes: Record<string, string> | null = null;
    for (const mode of colorModes?.modes ?? []) {
      const value = colorModes?.values[mode]?.[path];
      if (value === undefined) continue;
      modes ??= {};
      modes[mode] = value;
    }
    const tokens = byScale.get(scale) ?? [];
    tokens.push({
      key,
      css,
      value: values[path] ?? css,
      cssVariable: variables[path] ?? null,
      modes,
    });
    byScale.set(scale, tokens);
  }
  return {
    scales: [...byScale].map(([name, tokens]) => ({ name, tokens })),
    breakpoints,
  };
}

type RegisteredReference = 'reference' | 'collection' | 'key';

function describeRegistered<
  Described extends Record<RegisteredReference, string>,
>(json: string | undefined): Described[] {
  return Object.entries(
    parseRecord<Record<string, Omit<Described, RegisteredReference>>>(json)
  ).flatMap(([collection, entries]) =>
    Object.entries(entries).map(
      ([key, entry]) =>
        ({
          reference: `${collection}.${key}`,
          collection,
          key,
          ...entry,
        }) as Described
    )
  );
}

function describeProps(
  system: SystemConfig,
  registry: Record<string, string[]>
): DescribedProp[] {
  const groupsOf = new Map<string, string[]>();
  for (const [group, props] of Object.entries(registry)) {
    for (const prop of props) {
      groupsOf.set(prop, [...(groupsOf.get(prop) ?? []), group]);
    }
  }
  return Object.entries(
    parseRecord<PropConfigEntry>(system.propConfigJson)
  ).map(([name, entry]) => {
    const scale = entry.scale;
    let scaleKeys: string[] | null = null;
    if (Array.isArray(scale)) scaleKeys = scale.map(String);
    else if (typeof scale === 'object') scaleKeys = Object.keys(scale);
    return {
      name,
      properties: entry.properties ?? (entry.property ? [entry.property] : []),
      scale: typeof scale === 'string' ? scale : null,
      scaleKeys,
      strict: entry.strict === true,
      negative: entry.negative === true,
      transform: entry.transform ?? null,
      groups: groupsOf.get(name) ?? [],
    };
  });
}

function stageValues(chain: ExtractChainFact, method: string): JsonValue[] {
  return chain.stages
    .filter((stage) => stage.method === method)
    .map((stage) => stage.value);
}

function ownComponent(
  file: string,
  chain: ExtractChainFact,
  registry: Record<string, string[]>,
  analysed: AnalysedProject
): DescribedComponent {
  const { descriptor } = chain;
  const id = `${file}::${descriptor.binding}`;
  const variants: DescribedVariant[] = [];
  for (const value of stageValues(chain, 'variant')) {
    if (!isRecord(value) || typeof value.prop !== 'string') continue;
    const options = isRecord(value.variants) ? Object.keys(value.variants) : [];
    variants.push({
      prop: value.prop,
      options,
      default:
        typeof value.defaultVariant === 'string' ? value.defaultVariant : null,
    });
  }
  const compounds = stageValues(chain, 'compound')
    .filter(isRecord)
    .map((conditions) =>
      Object.fromEntries(
        Object.entries(conditions).map(([prop, option]) => [
          prop,
          String(option),
        ])
      )
    );
  const states = stageValues(chain, 'states').flatMap((value) =>
    isRecord(value) ? Object.keys(value) : []
  );
  const groups: string[] = [];
  const props: string[] = [];
  for (const value of stageValues(chain, 'system')) {
    if (!isRecord(value)) continue;
    for (const [name, enabled] of Object.entries(value)) {
      if (enabled === false) continue;
      const members = registry[name];
      if (members === undefined) props.push(name);
      else {
        groups.push(name);
        props.push(...members);
      }
    }
  }
  for (const value of stageValues(chain, 'props')) {
    if (isRecord(value)) props.push(...Object.keys(value));
  }
  const tag = descriptor.tag || analysed.components[id]?.tag || null;
  return {
    id,
    name: descriptor.binding,
    file,
    terminal: descriptor.terminal,
    element:
      descriptor.terminal === 'asComponent'
        ? (analysed.as_component_targets?.[id] ?? null)
        : tag,
    extends: descriptor.extendsFrom ?? null,
    variants,
    compounds,
    states,
    groups,
    props,
  };
}

const MODULE_SUFFIXES = [
  '',
  '.tsx',
  '.ts',
  '.jsx',
  '.js',
  '/index.tsx',
  '/index.ts',
  '/index.jsx',
  '/index.js',
];

function parentOf(
  component: DescribedComponent,
  analysed: AnalysedProject,
  byId: ReadonlyMap<string, DescribedComponent>
): DescribedComponent | null {
  const name = component.extends;
  if (name === null) return null;
  const local = byId.get(`${component.file}::${name}`);
  if (local !== undefined && local !== component) return local;
  const imported = analysed.fileFacts[component.file]?.imports.find(
    (fact) => fact.local === name
  );
  if (imported?.source.startsWith('.')) {
    const base = posix.join(posix.dirname(component.file), imported.source);
    for (const suffix of MODULE_SUFFIXES) {
      const found = byId.get(`${base}${suffix}::${imported.imported}`);
      if (found !== undefined) return found;
    }
  }
  const sameName = [...byId.values()].filter(
    (candidate) => candidate.name === name && candidate !== component
  );
  return sameName.length === 1 ? sameName[0]! : null;
}

const unique = (values: string[]): string[] => [...new Set(values)];

function inherit(
  component: DescribedComponent,
  analysed: AnalysedProject,
  byId: ReadonlyMap<string, DescribedComponent>,
  seen: Set<string> = new Set()
): DescribedComponent {
  const parent = seen.has(component.id)
    ? null
    : parentOf(component, analysed, byId);
  if (parent === null) return component;
  seen.add(component.id);
  const base = inherit(parent, analysed, byId, seen);
  const own = new Set(component.variants.map((variant) => variant.prop));
  return {
    ...component,
    element: component.element ?? base.element,
    variants: [
      ...base.variants.filter((variant) => !own.has(variant.prop)),
      ...component.variants,
    ],
    compounds: [...base.compounds, ...component.compounds],
    states: unique([...base.states, ...component.states]),
    groups: unique([...base.groups, ...component.groups]),
    props: unique([...base.props, ...component.props]),
  };
}

export function describeComponents(
  analysed: AnalysedProject,
  registry: Record<string, string[]>,
  files?: ReadonlySet<string>
): DescribedComponent[] {
  const own = new Map<string, DescribedComponent>();
  for (const [file, facts] of Object.entries(analysed.fileFacts)) {
    for (const chain of facts.chains) {
      const component = ownComponent(file, chain, registry, analysed);
      own.set(component.id, component);
    }
  }
  return [...own.values()]
    .filter((component) => files === undefined || files.has(component.file))
    .map((component) => {
      const resolved = inherit(component, analysed, own);
      return {
        ...resolved,
        props: unique(resolved.props),
        groups: unique(resolved.groups),
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function groupRegistry(system: SystemConfig): Record<string, string[]> {
  return parseRecord<string[]>(system.groupRegistryJson);
}

export function describeSystem(
  root: string,
  systemModule: string,
  system: SystemConfig,
  analysed: AnalysedProject
): AnimusDescription {
  const { values, colorModes } = systemThemeValues(system);
  const registry = groupRegistry(system);
  const { scales, breakpoints } = describeScales(system, colorModes, values);
  return {
    schema: DESCRIBE_SCHEMA,
    root,
    system: systemModule,
    breakpoints,
    colorModes:
      colorModes === null
        ? null
        : {
            attribute: colorModes.attribute,
            modes: colorModes.modes,
            default: colorModes.default,
            systemPreference: colorModes.systemPreference,
          },
    scales,
    declarationScales: Object.entries(
      parseRecord<DeclarationScaleEntry>(system.declarationScalesJson)
    ).map(([name, scale]) => ({
      name,
      members: scale.members,
      values: scale.values,
    })),
    contextualVariables: system.contextualProperties ?? [],
    groups: Object.entries(registry).map(([name, props]) => ({ name, props })),
    props: describeProps(system, registry),
    selectors: Object.entries(
      parseRecord<string>(system.selectorAliasesJson)
    ).map(([name, selector]) => ({ name, selector })),
    conditions: Object.entries(
      parseRecord<ConditionAlias>(system.conditionAliasesJson)
    ).map(([name, alias]) => ({
      name,
      query: alias.value,
      kind: alias.kind ?? 'media',
    })),
    keyframes: registeredKeyframes(system).map(
      ({ reference, collection, key, name, frames }) => ({
        reference,
        collection,
        key,
        name,
        frames,
      })
    ),
    positionTries: describeRegistered<DescribedPositionTry>(
      system.positionTryJson
    ),
    viewTransitions: describeRegistered<DescribedViewTransition>(
      system.viewTransitionsJson
    ),
    components: describeComponents(analysed, registry),
  };
}
