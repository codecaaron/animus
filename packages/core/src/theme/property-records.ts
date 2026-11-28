import type { ContextualVarRegistration, ThemeManifest } from '../types/theme';

export type PropertySource =
  | { method: 'declareContextualVars' }
  | { method: 'extend'; call: number }
  | { method: 'from' };

export interface PropertyRecord {
  name: string;
  inherits: boolean;
  syntax?: string;
  initialValue?: string;
  home: 'theme';
  source: PropertySource;
  legacy?: {
    registration?: ContextualVarRegistration;
  };
}

export interface RegistrationSignature {
  name: string;
  syntax: string | undefined;
  inherits: boolean;
  initialValue: string | undefined;
}

export interface PropertyStore {
  records: Map<string, PropertyRecord>;
  scaleNames: Map<string, string[]>;
}

const THEME_INHERITS = true;

export function createPropertyStore(): PropertyStore {
  return { records: new Map(), scaleNames: new Map() };
}

export function copyPropertyStore(store: PropertyStore): PropertyStore {
  const records = new Map<string, PropertyRecord>();
  for (const [name, record] of store.records) records.set(name, { ...record });
  const scaleNames = new Map<string, string[]>();
  for (const [scale, names] of store.scaleNames) {
    scaleNames.set(scale, [...names]);
  }
  return { records, scaleNames };
}

function ensureRecord(
  store: PropertyStore,
  name: string,
  source: PropertySource
): void {
  if (store.records.has(name)) return;
  store.records.set(name, {
    name,
    inherits: THEME_INHERITS,
    home: 'theme',
    source,
    legacy: {},
  });
}

function isDeclared(store: PropertyStore, name: string): boolean {
  for (const names of store.scaleNames.values()) {
    if (names.includes(name)) return true;
  }
  return false;
}

export function declareScaleNames(
  store: PropertyStore,
  scale: string,
  names: readonly string[],
  source: PropertySource
): void {
  store.scaleNames.set(scale, [
    ...(store.scaleNames.get(scale) ?? []),
    ...names,
  ]);
  for (const name of names) ensureRecord(store, name, source);
}

export function replaceScaleNames(
  store: PropertyStore,
  scale: string,
  names: readonly string[],
  source: PropertySource
): void {
  const replaced = store.scaleNames.get(scale) ?? [];
  store.scaleNames.set(scale, [...names]);
  for (const name of names) ensureRecord(store, name, source);
  for (const name of replaced) {
    const record = store.records.get(name);
    if (record && !record.legacy?.registration && !isDeclared(store, name)) {
      store.records.delete(name);
    }
  }
}

function legacyFields(
  registration: ContextualVarRegistration
): Pick<PropertyRecord, 'syntax' | 'inherits' | 'initialValue'> {
  return {
    syntax: `${registration.syntax}`,
    inherits: registration.inherits ?? THEME_INHERITS,
    initialValue: registration.initialValue,
  };
}

export function legacyRegistration(
  store: PropertyStore,
  name: string
): ContextualVarRegistration | undefined {
  return store.records.get(name)?.legacy?.registration;
}

export function setLegacyRegistration(
  store: PropertyStore,
  name: string,
  registration: ContextualVarRegistration,
  source: PropertySource
): void {
  const existing = store.records.get(name);
  if (existing && !existing.legacy?.registration) store.records.delete(name);
  store.records.set(name, {
    ...(existing ?? { name, home: 'theme', source }),
    ...legacyFields(registration),
    legacy: { registration },
  });
}

export function isRegistered(record: PropertyRecord): boolean {
  return (
    record.syntax !== undefined ||
    record.initialValue !== undefined ||
    !record.inherits
  );
}

export function registrationSignature(
  record: Pick<PropertyRecord, 'name' | 'syntax' | 'inherits' | 'initialValue'>
): RegistrationSignature {
  return {
    name: `--${record.name}`,
    syntax: record.syntax,
    inherits: record.inherits,
    initialValue: record.initialValue,
  };
}

export function sameRegistration(
  a: RegistrationSignature,
  b: RegistrationSignature
): boolean {
  return (
    a.name === b.name &&
    a.syntax === b.syntax &&
    a.inherits === b.inherits &&
    a.initialValue === b.initialValue
  );
}

export function legacySignature(
  name: string,
  registration: ContextualVarRegistration
): RegistrationSignature {
  return registrationSignature({ name, ...legacyFields(registration) });
}

export function namesByScale(
  store: PropertyStore
): Record<string, string[]> | undefined {
  if (store.scaleNames.size === 0) return undefined;
  const result: Record<string, string[]> = {};
  for (const [scale, names] of store.scaleNames) result[scale] = [...names];
  return result;
}

export function contextualReferences(store: PropertyStore) {
  const result: Record<string, string> = {};
  for (const [scale, names] of store.scaleNames) {
    for (const name of names) result[`${scale}.${name}`] = `var(--${name})`;
  }
  return result;
}

export function legacyRegistrations(
  store: PropertyStore
): NonNullable<ThemeManifest['registrations']> {
  const result: NonNullable<ThemeManifest['registrations']> = {};
  for (const [name, record] of store.records) {
    const registration = record.legacy?.registration;
    if (registration) result[name] = registration;
  }
  return result;
}

export function registrationCss(store: PropertyStore): string {
  const blocks: string[] = [];
  for (const record of store.records.values()) {
    if (!isRegistered(record) || !isDeclared(store, record.name)) continue;
    const signature = registrationSignature(record);
    const descriptors = [
      `syntax: "${signature.syntax}";`,
      `inherits: ${signature.inherits};`,
    ];
    if (signature.initialValue !== undefined) {
      descriptors.push(`initial-value: ${signature.initialValue};`);
    }
    blocks.push(`@property ${signature.name} { ${descriptors.join(' ')} }`);
  }
  return blocks.join('\n');
}

export function serializePropertyRecords(
  store: PropertyStore
): string | undefined {
  if (store.records.size === 0) return undefined;
  const records = [...store.records.values()]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((record) => ({
      name: record.name,
      syntax: record.syntax,
      inherits: record.inherits,
      initialValue: record.initialValue,
      scales: [...store.scaleNames]
        .filter(([, names]) => names.includes(record.name))
        .map(([scale]) => scale),
      home: record.home,
      registered: isRegistered(record) && isDeclared(store, record.name),
      legacy: record.legacy !== undefined,
    }));
  return JSON.stringify(records);
}
