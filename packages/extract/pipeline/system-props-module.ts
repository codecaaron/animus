import { buildDynamicPropConfig } from './dynamic-prop-config';

import type {
  DynamicPropConfig,
  DynamicPropMeta,
  RuntimeTables,
  TableKeys,
} from './dynamic-prop-config';
import type { ProjectManifest } from './manifest-schema';

function parsesAsEntry(entry: string): boolean {
  try {
    Function(`'use strict'; return {\n${entry}};`);
    return true;
  } catch {
    return false;
  }
}

function transformsSource(
  admittedTransforms: ProjectManifest['admitted_transforms']
): string {
  const entries = Object.entries(admittedTransforms)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, source]) => `  ${JSON.stringify(name)}: (${source}),\n`)
    .filter(parsesAsEntry);
  return entries.length > 0 ? `{\n${entries.join('')}}` : '{}';
}

function dynamicPropConfigSource(
  config: DynamicPropConfig,
  dynamicProps: Record<string, DynamicPropMeta>
): string {
  const entries = Object.entries(config).map(([prop, entry]) => {
    const keys: TableKeys = dynamicProps[prop]?.tables ?? {};
    const fields = Object.entries(entry).map(([field, value]) => {
      const key =
        field === 'scaleValues' ||
        field === 'keywords' ||
        field === 'declarationScaleValues'
          ? keys[field]
          : undefined;
      const source =
        key === undefined
          ? JSON.stringify(value)
          : `animusTables.${field}[${JSON.stringify(key)}]`;
      return `${JSON.stringify(field)}:${source}`;
    });
    if ('transformId' in entry && entry.transformId) {
      fields.push(
        `"transform":transforms[${JSON.stringify(entry.transformId)}]`
      );
    }
    return `${JSON.stringify(prop)}:{${fields.join(',')}}`;
  });
  return `{${entries.join(',')}}`;
}

function propNameListsSource(
  lists: ProjectManifest['prop_name_lists']
): string {
  return Object.entries(lists ?? {})
    .map(([key, list]) => `export const systemPropNames_${key} = ${list};\n`)
    .join('');
}

export function buildSystemPropsModule(opts: {
  systemPropMapJson: string;
  groupRegistryJson: string;
  dynamicProps: Record<string, DynamicPropMeta>;
  admittedTransforms: ProjectManifest['admitted_transforms'];
  typedSystemProps: ProjectManifest['typed_system_props'];
  runtimeTables: RuntimeTables | undefined;
  propNameLists?: ProjectManifest['prop_name_lists'];
  supersededBy?: ProjectManifest['superseded_by'];
}): string {
  const dynamicPropConfig = buildDynamicPropConfig(opts.dynamicProps);
  return (
    (opts.runtimeTables
      ? `export const animusTables = ${JSON.stringify(opts.runtimeTables)};\n`
      : '') +
    `export const systemPropMap = ${opts.systemPropMapJson};\n` +
    `export const systemPropGroups = ${opts.groupRegistryJson};\n` +
    propNameListsSource(opts.propNameLists) +
    (opts.supersededBy
      ? `export const supersededBy = ${JSON.stringify(opts.supersededBy)};\n`
      : '') +
    `export const transforms = ${transformsSource(opts.admittedTransforms)};\n` +
    `export const dynamicPropConfig = ${dynamicPropConfigSource(dynamicPropConfig, opts.dynamicProps)};\n` +
    (opts.typedSystemProps.length > 0
      ? `export const typedSystemProps = ${JSON.stringify(opts.typedSystemProps)};\n`
      : '')
  );
}
