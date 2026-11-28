import { posix } from 'node:path';

import { eachStyleRule, parseSheet } from './css-sheet';

import type { SystemConfig } from '@animus-ui/extract/pipeline';

export const DESCRIBE_SCHEMA = 1;

export interface AnimusDescription {
  schema: typeof DESCRIBE_SCHEMA;
  root: string;
  system: string;
  breakpoints: DescribedBreakpoint[];
  colorModes: DescribedColorModes | null;
  scales: DescribedScale[];
  contextualVariables: string[];
  groups: DescribedGroup[];
  props: DescribedProp[];
  selectors: DescribedSelector[];
  conditions: DescribedCondition[];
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

type WireScalar = string | number | boolean | null;

interface WireRecord {
  [key: string]: WireValue;
}

type WireValue = WireScalar | WireValue[] | WireRecord;

interface ChainStageFact {
  method: string;
  value: WireValue;
  skipped?: Array<[string, string]>;
  evalError?: string | null;
}

interface ChainFact {
  descriptor: {
    binding: string;
    terminal: string;
    tag?: string | null;
    extractable: boolean;
    bailReason?: string | null;
    extendsFrom?: string | null;
    span?: [number, number];
  };
  stages?: ChainStageFact[];
  fatalError: string | null;
}

interface FileFacts {
  chains: ChainFact[];
  imports: Array<{ local: string; imported: string; source: string }>;
}

export interface AnalysedProject {
  fileFacts: Record<string, FileFacts>;
  components: Record<string, { tag: string }>;
  as_component_targets?: Record<string, string>;
}

interface PropConfigEntry {
  property?: string;
  properties?: string[];
  scale?: string | Array<string | number> | Record<string, string | number>;
  strict?: boolean;
  negative?: boolean;
  transform?: string;
}

interface ConditionAlias {
  value: string;
  kind?: string;
}

const parseRecord = <Value>(json: string | null | undefined) =>
  (json ? JSON.parse(json) : {}) as Record<string, Value>;

const isRecord = (value: WireValue | undefined): value is WireRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const MODE_ATTRIBUTE = /^\[data-color-mode="([^"]+)"\]$/;
const UNSET_MODE = ':root:not([data-color-mode])';

interface VariableSheet {
  root: Map<string, string>;
  modes: Map<string, Map<string, string>>;
  defaultMode: string | null;
}

function readVariableSheet(css: string): VariableSheet {
  const sheet: VariableSheet = {
    root: new Map(),
    modes: new Map(),
    defaultMode: null,
  };
  eachStyleRule(parseSheet(css).rules, (rule) => {
    const selectors = rule.selectors.map((selector) => selector.text.trim());
    const declared = new Map<string, string>();
    for (const declaration of rule.declarations) {
      const colon = declaration.indexOf(':');
      if (colon === -1) continue;
      const name = declaration.slice(0, colon).trim();
      if (name.startsWith('--')) {
        declared.set(name, declaration.slice(colon + 1).trim());
      }
    }
    if (rule.context.length === 0 && selectors.includes(':root')) {
      for (const [name, value] of declared) sheet.root.set(name, value);
    }
    for (const selector of selectors) {
      const mode = MODE_ATTRIBUTE.exec(selector)?.[1];
      if (mode === undefined || rule.context.length > 0) continue;
      const values = sheet.modes.get(mode) ?? new Map<string, string>();
      for (const [name, value] of declared) values.set(name, value);
      sheet.modes.set(mode, values);
      if (selectors.includes(UNSET_MODE)) sheet.defaultMode = mode;
    }
  });
  return sheet;
}

function resolveVariable(
  value: string,
  root: ReadonlyMap<string, string>
): string {
  let current = value;
  const seen = new Set<string>();
  for (;;) {
    const reference = /^var\((--[\w-]+)\)$/.exec(current)?.[1];
    if (reference === undefined || seen.has(reference)) return current;
    seen.add(reference);
    const next = root.get(reference);
    if (next === undefined) return current;
    current = next;
  }
}

function describeScales(
  system: SystemConfig,
  sheet: VariableSheet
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
    const cssVariable = variables[path] ?? null;
    let modes: Record<string, string> | null = null;
    if (cssVariable !== null) {
      for (const [mode, values] of sheet.modes) {
        const value = values.get(cssVariable);
        if (value === undefined) continue;
        modes ??= {};
        modes[mode] = resolveVariable(value, sheet.root);
      }
    }
    const declared =
      cssVariable === null ? undefined : sheet.root.get(cssVariable);
    const tokens = byScale.get(scale) ?? [];
    tokens.push({
      key,
      css,
      value: resolveVariable(declared ?? css, sheet.root),
      cssVariable,
      modes,
    });
    byScale.set(scale, tokens);
  }
  return {
    scales: [...byScale].map(([name, tokens]) => ({ name, tokens })),
    breakpoints,
  };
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

function stageValues(chain: ChainFact, method: string): WireValue[] {
  return (chain.stages ?? [])
    .filter((stage) => stage.method === method)
    .map((stage) => stage.value);
}

function ownComponent(
  file: string,
  chain: ChainFact,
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
  const tag = descriptor.tag ?? analysed.components[id]?.tag ?? null;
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
    for (const chain of facts.chains ?? []) {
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
  const sheet = readVariableSheet(system.variableCss);
  const registry = groupRegistry(system);
  const { scales, breakpoints } = describeScales(system, sheet);
  const modes = [...sheet.modes.keys()];
  return {
    schema: DESCRIBE_SCHEMA,
    root,
    system: systemModule,
    breakpoints,
    colorModes:
      modes.length === 0
        ? null
        : {
            attribute: 'data-color-mode',
            modes,
            default: sheet.defaultMode,
          },
    scales,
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
    components: describeComponents(analysed, registry),
  };
}
