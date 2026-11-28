import { readFileSync } from 'fs';

import {
  engineModuleParser,
  unimportedCreateSystemCall,
} from './discover-packages';
import { extensionPolicyJson } from './host-extensions';
import { parseInternalWire } from './internal-wire';
import { loadFindingDiagnostics, warnLine } from './manifest-diagnostics';
import { applyPrefix, applyPropertyNames } from './prefix';
import { splitInvalidPropertyRegistrations } from './property-registrations';
import {
  cachedSystemLoad,
  type SystemLoadCacheOptions,
} from './system-load-cache';

import type { EngineApi } from './engine-adapter';
import type { HostExtensionPolicy } from './host-extensions';
import type { PrefixNameConflict } from './prefix';
import type { InvalidPropertyRegistration } from './property-registrations';
import type { JsonBlock } from './tsconfig-paths';
import type { WorkspacePackages } from './workspace-packages';

export interface SystemConfig {
  propConfigJson: string;
  groupRegistryJson: string;
  scalesJson: string;
  variableMapJson: string;
  variableCss: string;
  contextualVarsJson: string | null;
  declarationScalesJson?: string | null;
  propertyRecordsJson?: string;
  selectorAliasesJson: string | null;
  conditionAliasesJson?: string | null;
  transformSourcesJson?: string | null;
  transformProvenanceJson?: string | null;
  globalStyleBlocksJson: string | null;
  keyframesJson: string | null;
  positionTryJson?: string;
  viewTransitionsJson?: string;
  vocabularyWitnessesJson?: string | null;
  loadFindingsJson?: string | null;
  dependencies?: string[];
  missing?: string[];
  sourceThemeManifestsJson?: string | null;
  invalidPropertyRegistrations?: InvalidPropertyRegistration[];
  contextualProperties?: string[];
  prefixNameConflicts?: PrefixNameConflict[];
  generatedNamesJson?: string;
  themeValuesJson?: string | null;
}

export interface SystemColorModes {
  attribute: string;
  modes: string[];
  default: string | null;
  systemPreference: { light: string; dark: string } | null;
  values: Record<string, Record<string, string>>;
}

export interface SystemThemeValues {
  values: Record<string, string>;
  colorModes: SystemColorModes | null;
}

export function systemThemeValues(
  system: Pick<SystemConfig, 'themeValuesJson'>
): SystemThemeValues {
  if (!system.themeValuesJson) return { values: {}, colorModes: null };
  return parseInternalWire<SystemThemeValues>(
    system.themeValuesJson,
    "themeValuesJson (the theme's token values and color modes)"
  );
}

export interface RegisteredKeyframes {
  collection: string;
  key: string;
  name: string;
  reference: string;
  frames: Record<string, JsonBlock>;
}

export function registeredKeyframes(
  system: Pick<SystemConfig, 'keyframesJson'>
): RegisteredKeyframes[] {
  if (!system.keyframesJson) return [];
  const collections = parseInternalWire<
    Record<
      string,
      Record<string, { name: string; frames: Record<string, JsonBlock> }>
    >
  >(system.keyframesJson, 'keyframesJson (the registered keyframes)');
  return Object.entries(collections).flatMap(([collection, entries]) =>
    Object.entries(entries).map(([key, { name, frames }]) => ({
      collection,
      key,
      name,
      reference: `${collection}.${key}`,
      frames,
    }))
  );
}

export interface SystemLoadReads {
  dependencies: string[];
  missing: string[];
}

interface EngineLoadError {
  dependencies?: string[];
  missing?: string[];
  loadFindingsJson?: string;
  cause?: EngineLoadError;
}

export function systemLoadReads<Thrown>(error: Thrown): SystemLoadReads {
  const thrown = error as EngineLoadError | null | undefined;
  const carrier = thrown?.dependencies ? thrown : thrown?.cause;
  return {
    dependencies: carrier?.dependencies ?? [],
    missing: carrier?.missing ?? [],
  };
}

function reportFindingsOn<Thrown>(error: Thrown): void {
  const thrown = error as (Error & EngineLoadError) | null | undefined;
  if (!(thrown instanceof Error) || !thrown.loadFindingsJson) return;
  const reasons = loadFindingDiagnostics(thrown.loadFindingsJson).map(
    (diagnostic) => diagnostic.message
  );
  thrown.message = [thrown.message, ...reasons].join('\n');
}

function evaluateSystemModule(
  engine: Pick<
    EngineApi,
    'loadSystemModule' | 'extractModuleFacts' | 'engineBuildId'
  >,
  systemPath: string,
  systemExport: string | undefined,
  rootDir: string,
  conditions: readonly string[] | undefined,
  workspaces: WorkspacePackages | undefined,
  extensions: HostExtensionPolicy | undefined,
  instances: Readonly<Record<string, string>> | undefined,
  cache: SystemLoadCacheOptions | undefined
) {
  const args = [
    systemPath,
    rootDir,
    systemExport,
    conditions && [...conditions],
    workspaces,
    extensions && extensionPolicyJson(extensions),
    instances,
  ] satisfies Parameters<EngineApi['loadSystemModule']>;
  try {
    return cachedSystemLoad(
      engine.engineBuildId(),
      rootDir,
      args,
      () => engine.loadSystemModule(...args),
      cache
    );
  } catch (error) {
    reportFindingsOn(error);
    let source: string;
    try {
      source = readFileSync(systemPath, 'utf-8');
    } catch {
      throw error;
    }
    const record = engineModuleParser(engine)(source, systemPath);
    const call = record && unimportedCreateSystemCall(systemPath, record);
    if (!call) throw error;
    throw new Error(`${warnLine(call)}\n${String(error)}`, { cause: error });
  }
}

export function loadSystemConfig(
  engineApi: () => Pick<
    EngineApi,
    'loadSystemModule' | 'extractModuleFacts' | 'engineBuildId'
  >,
  opts: {
    systemPath: string;
    systemExport?: string;
    rootDir: string;
    prefix?: string;
    prefixContextualVars?: boolean;
    conditions?: readonly string[];
    workspaces?: WorkspacePackages;
    extensions?: HostExtensionPolicy;
    instances?: Readonly<Record<string, string>>;
    cache?: SystemLoadCacheOptions;
  }
): SystemConfig {
  const config = evaluateSystemModule(
    engineApi(),
    opts.systemPath,
    opts.systemExport,
    opts.rootDir,
    opts.conditions,
    opts.workspaces,
    opts.extensions,
    opts.instances,
    opts.cache
  );

  let scalesJson: string = config.scalesJson;
  let variableMapJson: string = config.variableMapJson;
  const registrations = splitInvalidPropertyRegistrations(config.variableCss);
  let variableCss: string = registrations.css;
  let contextualVarsJson: string | null = config.contextualVarsJson || null;
  let declarationScalesJson: string | null =
    config.declarationScalesJson || null;

  const declaredNames = Object.values(
    parseInternalWire<Record<string, string[]>>(
      contextualVarsJson ?? '{}',
      "contextualVarsJson (the theme's contextual variable names)"
    )
  ).flat();
  let contextualProperties = declaredNames.map((name) => `--${name}`);
  let prefixNameConflicts: PrefixNameConflict[] = [];
  let generatedNamesJson: string | null | undefined;
  if (opts.prefix && opts.prefixContextualVars) {
    const resolved = applyPropertyNames(opts.prefix, {
      variableMapJson,
      variableCss,
      themeJson: scalesJson,
      contextualVarsJson,
      declarationScalesJson,
    });
    variableMapJson = resolved.variableMapJson;
    variableCss = resolved.variableCss;
    scalesJson = resolved.themeJson;
    contextualVarsJson = resolved.contextualVarsJson;
    contextualProperties = resolved.contextualProperties;
    prefixNameConflicts = resolved.nameConflicts;
    declarationScalesJson = resolved.declarationScalesJson;
    generatedNamesJson = resolved.generatedNamesJson;
  } else if (opts.prefix) {
    const prefixed = applyPrefix(
      opts.prefix,
      variableMapJson,
      variableCss,
      scalesJson,
      contextualVarsJson || undefined,
      declarationScalesJson || undefined
    );
    variableMapJson = prefixed.variableMapJson;
    variableCss = prefixed.variableCss;
    if (prefixed.themeJson) scalesJson = prefixed.themeJson;
    if (prefixed.declarationScalesJson) {
      declarationScalesJson = prefixed.declarationScalesJson;
    }
    generatedNamesJson = prefixed.generatedNamesJson;
  }

  const system: SystemConfig = {
    propConfigJson: config.propConfig,
    groupRegistryJson: config.groupRegistry,
    scalesJson,
    variableMapJson,
    variableCss,
    contextualVarsJson,
    contextualProperties: [...new Set(contextualProperties)],
    selectorAliasesJson: config.selectorAliases || null,
    conditionAliasesJson: config.conditionAliases || null,
    transformSourcesJson: config.transformSources || null,
    transformProvenanceJson: config.transformProvenance || null,
    globalStyleBlocksJson: config.globalStyleBlocks || null,
    keyframesJson: config.keyframesBlocks || null,
    vocabularyWitnessesJson: config.vocabularyWitnesses || null,
    loadFindingsJson: config.loadFindingsJson || null,
    dependencies: config.dependencies ?? [],
    missing: config.missing ?? [],
    sourceThemeManifestsJson: config.sourceThemeManifests || null,
    themeValuesJson: config.themeValues || null,
  };
  if (declarationScalesJson)
    system.declarationScalesJson = declarationScalesJson;
  if (config.propertyRecordsJson) {
    system.propertyRecordsJson = config.propertyRecordsJson;
  }
  if (config.positionTryBlocks) {
    system.positionTryJson = config.positionTryBlocks;
  }
  if (config.viewTransitionBlocks) {
    system.viewTransitionsJson = config.viewTransitionBlocks;
  }
  if (registrations.invalid.length > 0) {
    system.invalidPropertyRegistrations = registrations.invalid;
  }
  if (prefixNameConflicts.length > 0) {
    system.prefixNameConflicts = prefixNameConflicts;
  }
  if (generatedNamesJson) system.generatedNamesJson = generatedNamesJson;
  return system;
}
