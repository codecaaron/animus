import { parseInternalWire } from './internal-wire';

import type { ExternalPackageOutcome } from './discover-packages';
import type { ExtractSkipReason } from './source-ingestion';
import type { SystemConfig } from './system-config';

export type ManifestDiagnostic = {
  file: string;
  component: string;
  kind: string;
  message: string;
  token?: string;
  code?: string;
  severity?: string;
  line?: number;
  column?: number;
  dropped?: string;
  property?: string;
  value?: string;
  feature?: string;
  emitted?: string;
  reason?: ManifestDiagnosticReason;
};

export type ManifestDiagnosticReason =
  | ExtractSkipReason
  | 'inherited'
  | 'token-shaped'
  | 'unknown-identifier'
  | 'unowned-token'
  | 'unsupported-property'
  | 'unsupported-function'
  | 'unsupported-at-rule';

export function locationOf(
  diagnostic: Pick<ManifestDiagnostic, 'file' | 'line' | 'column'>
): string {
  if (diagnostic.line === undefined) return diagnostic.file;
  if (diagnostic.column === undefined) {
    return `${diagnostic.file}:${diagnostic.line}`;
  }
  return `${diagnostic.file}:${diagnostic.line}:${diagnostic.column}`;
}

function locatedPrefix(diagnostic: ManifestDiagnostic): string {
  return diagnostic.line === undefined ? '' : `${locationOf(diagnostic)}: `;
}

function droppedSuffix(diagnostic: ManifestDiagnostic): string {
  return diagnostic.dropped && !diagnostic.message.includes(diagnostic.dropped)
    ? ` — dropped: ${diagnostic.dropped}`
    : '';
}

function codeSuffix(diagnostic: ManifestDiagnostic): string {
  if (!diagnostic.code) return '';
  const suffix = ` [${diagnostic.code}]`;
  return diagnostic.message.endsWith(suffix) ? '' : suffix;
}

export function warnLine(diagnostic: ManifestDiagnostic): string {
  return `${locationOf(diagnostic)}: ${diagnostic.component}: ${diagnostic.message}${droppedSuffix(diagnostic)}${codeSuffix(diagnostic)}`;
}

export function diagnosticText(diagnostic: ManifestDiagnostic): string | null {
  const message = `${diagnostic.message}${droppedSuffix(diagnostic)}${codeSuffix(diagnostic)}`;
  switch (diagnostic.kind) {
    case 'bail':
      return `${diagnostic.component} not extracted: ${message}`;
    case 'skip':
      return `${diagnostic.component}: skipped ${message}`;
    case 'warn':
    case 'error':
    case 'info':
    case STRICT_ERROR_KIND:
      return `${diagnostic.component}: ${message}`;
    default:
      return null;
  }
}

export const SELECTOR_UNSUPPORTED_SUBJECT =
  'animus.selector.unsupported-subject';

export interface DiagnosticPolicy {
  strict?: boolean;
  prepend?: ManifestDiagnostic[];
  info?: (message: string) => void;
  levels?: DiagnosticLevels;
  knownCodes?: ReadonlySet<string>;
  reportErrors?: (message: string) => void;
}

export type DiagnosticLevel = 'off' | 'info' | 'warn' | 'error';

export type DiagnosticLevels = Readonly<Record<string, DiagnosticLevel>>;

export const DIAGNOSTIC_LEVELS: ReadonlySet<string> = new Set([
  'off',
  'info',
  'warn',
  'error',
]);

const KIND_KEY = 'kind:';
const DIAGNOSTIC_KINDS: ReadonlySet<string> = new Set([
  'bail',
  'skip',
  'warn',
  'error',
]);

function codeLevel(
  code: string | undefined,
  levels: DiagnosticLevels
): DiagnosticLevel | undefined {
  if (code === undefined) return undefined;
  if (Object.hasOwn(levels, code)) return levels[code];
  let longest: { length: number; level: DiagnosticLevel } | undefined;
  for (const [key, level] of Object.entries(levels)) {
    if (!key.endsWith('.*')) continue;
    const prefix = key.slice(0, -1);
    if (code.startsWith(prefix) && prefix.length > (longest?.length ?? -1)) {
      longest = { length: prefix.length, level };
    }
  }
  return longest?.level;
}

function levelFor(
  { code, kind }: Pick<ManifestDiagnostic, 'code' | 'kind'>,
  levels: DiagnosticLevels | undefined
): DiagnosticLevel | undefined {
  if (levels === undefined) return undefined;
  const kindKey = `${KIND_KEY}${kind}`;
  return (
    codeLevel(code, levels) ??
    (Object.hasOwn(levels, kindKey) ? levels[kindKey] : undefined)
  );
}

export function effectiveLevel(
  diagnostic: ManifestDiagnostic,
  policy: Pick<DiagnosticPolicy, 'levels' | 'strict'>
): DiagnosticLevel {
  const level = levelFor(diagnostic, policy.levels);
  if (level !== undefined) return level;
  if (diagnostic.kind === 'error') return 'error';
  if (diagnostic.kind === 'info' || diagnostic.severity === 'info') {
    return 'info';
  }
  return policy.strict && diagnostic.severity === 'error' ? 'error' : 'warn';
}

export function knownDiagnosticCodes(
  engineCodesJson: string
): ReadonlySet<string> {
  const engineCodes = Object.keys(
    parseInternalWire<Record<string, string>>(
      engineCodesJson,
      'diagnosticCodes (the engine code table)'
    )
  );
  return new Set([...engineCodes, ...DIAGNOSTIC_SEVERITY.keys()]);
}

function unknownDiagnosticKeys(
  levels: DiagnosticLevels,
  known: ReadonlySet<string>
): string[] {
  return Object.keys(levels).filter((key) => {
    if (key.startsWith(KIND_KEY)) {
      return !DIAGNOSTIC_KINDS.has(key.slice(KIND_KEY.length));
    }
    if (!key.endsWith('.*')) return !known.has(key);
    const prefix = key.slice(0, -1);
    return ![...known].some((code) => code.startsWith(prefix));
  });
}

export class DiagnosticFailure extends Error {}

const checkedLevels = new WeakSet<DiagnosticLevels>();

function hasSelectorSubject(value: string): boolean {
  let quote: string | null = null;
  let escaped = false;
  for (const c of value) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (c === '\\') {
      escaped = true;
      continue;
    }
    if (quote !== null) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '&') {
      return true;
    }
  }
  return false;
}

export function collectSelectorAliasDiagnostics(
  selectorAliasesJson: string | null | undefined
): ManifestDiagnostic[] {
  if (!selectorAliasesJson) return [];
  const aliases = parseInternalWire<Record<string, string>>(
    selectorAliasesJson,
    "selectorAliasesJson (the system loader's selector-alias registry)"
  );
  const diagnostics: ManifestDiagnostic[] = [];
  for (const [name, value] of Object.entries(aliases)) {
    if (value.includes('&') && !hasSelectorSubject(value)) {
      diagnostics.push({
        file: 'system',
        component: name,
        kind: 'warn',
        message: `selector alias '${name}' value '${value}' has no substitutable '&' subject outside quoted text`,
        code: SELECTOR_UNSUPPORTED_SUBJECT,
        severity: severityFor(SELECTOR_UNSUPPORTED_SUBJECT),
      });
    }
  }
  return diagnostics;
}

export const UNREADABLE_SOURCE_FILE = 'animus.ingestion.unreadable-source-file';

export const USAGE_UNPROVEN = 'animus.usage.unproven';

export const SLOTS_KEPT = 'animus.slots.kept';

export const COMPONENT_SLOTS_KEPT = 'animus.component-slots.kept';

export const UNREADABLE_DISCOVERY_PATH = 'animus.discovery.unreadable-path';

export const EXCLUDE_UNMATCHED = 'animus.discovery.exclude-unmatched';

export const OUTPUT_TREES = 'animus.discovery.output-trees';

export const OUTPUT_SOURCE = 'animus.discovery.output-source';

export const UNRESOLVABLE_INCLUDE = 'animus.discovery.unresolvable-include';

export const STALE_DIST_INCLUDE = 'animus.discovery.stale-dist-include';

export const CROSS_VOLUME_SOURCE = 'animus.discovery.cross-volume-source';

export const UNRESOLVABLE_ASSET = 'animus.asset.unresolvable-specifier';

export const POST_PROCESSING_FAILED = 'animus.css.post-processing-failed';

export const COMPONENT_ELIMINATED = 'animus.reconcile.component-eliminated';

export const COMPONENT_ELIMINABLE = 'animus.reconcile.component-eliminable';

export const UNSUBSTITUTED_ASSET_CODE =
  'animus.asset.unsubstituted-placeholder';

export const EXTERNAL_TOKEN_UNDEFINED = 'animus.token.external-undefined';

export const OPTION_UNSUPPORTED = 'animus.options.unsupported';

export const OPTION_DEPRECATED = 'animus.options.deprecated';

export const ARTIFACTS_NOT_IGNORED = 'animus.next.artifacts-not-ignored';

export const TURBOPACK_CWD_ROOT = 'animus.next.turbopack-cwd-root';

export const TURBOPACK_SIDE_EFFECTS = 'animus.next.turbopack-side-effects';

export const STYLESHEET_UNWRITTEN = 'animus.bundle.stylesheet-unwritten';

export const ANALYSED_OUTPUT = 'animus.discovery.analysed-output';

export const DUPLICATE_FONT_PRELOAD = 'animus.font.duplicate-preload';

export const COMPONENTS_REMOVED = 'animus.bundle.components-removed';

export const REMOVAL_KEPT = 'animus.bundle.removal-kept';

export const SELF_CHECK_FAILED = 'animus.verify.self-check-failed';

export const REMOVAL_UNREADABLE = 'animus.bundle.removal-unreadable';

export const SYSTEM_BUILDER_SHIPPED = 'animus.bundle.system-builder-shipped';

export const NO_KIT_FILES = 'animus.discovery.no-kit-files';

export const KIT_WITHOUT_SOURCE_CONDITION =
  'animus.discovery.kit-without-source-condition';

export const KIT_WITHOUT_SIDE_EFFECTS =
  'animus.discovery.kit-without-side-effects';

export const KIT_UNREAD_SIDE_EFFECTS =
  'animus.discovery.kit-unread-side-effects';

export const INVALID_KIT_SOURCE_CONDITION =
  'animus.discovery.invalid-source-condition';

export const KIT_SYSTEM_NOT_INCLUDED = 'animus.kit.system-not-included';

export const UNPROVEN_ROOT_BINDING = 'animus.discovery.unproven-root-binding';

export const UNFOLLOWED_SYSTEM_BUILDER =
  'animus.discovery.unfollowed-system-builder';

export const UNIMPORTED_CREATE_SYSTEM =
  'animus.discovery.unimported-create-system';

export const ALIAS_MISMATCH = 'animus.discovery.alias-mismatch';

export const PACKAGE_MISMATCH = 'animus.discovery.package-mismatch';

export const SYSTEM_INSTANCE_MISMATCH =
  'animus.discovery.system-instance-mismatch';

export const UNREAD_PACKAGE_INSTANCE =
  'animus.discovery.unread-package-instance';

export const REPLACED_PACKAGE_INSTANCE =
  'animus.discovery.replaced-package-instance';

export const SKIPPED_SOURCE_COST =
  'skipped: its renders are not seen, so nothing is pruned and every component, variant option and state is kept until it is analyzed';

export function isDeletedSource<Thrown>(error: Thrown): boolean {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT';
}

export function unreadableSourceDiagnostic<Thrown>(
  relPath: string,
  error: Thrown
): ManifestDiagnostic {
  return {
    file: relPath,
    component: 'source',
    kind: 'warn',
    message: `configured source file ${relPath} could not be read: ${String(error)} (${SKIPPED_SOURCE_COST})`,
    code: UNREADABLE_SOURCE_FILE,
    severity: severityFor(UNREADABLE_SOURCE_FILE),
  };
}

export function unreadableDiscoveryPathDiagnostic<Thrown>(
  relPath: string,
  error: Thrown
): ManifestDiagnostic {
  return {
    file: relPath,
    component: 'discovery',
    kind: 'warn',
    message: `could not be listed or examined, so files under it may be missing from the analysis: ${String(error)} — fix its permissions, or exclude it if it holds no source`,
    code: UNREADABLE_DISCOVERY_PATH,
    severity: severityFor(UNREADABLE_DISCOVERY_PATH),
  };
}

export const STRICT_ERROR_KIND = 'strict-error';

export function hostFinding(
  code: string,
  file: string,
  component: string,
  message: string
): ManifestDiagnostic {
  const severity = severityFor(code);
  return {
    file,
    component,
    kind: severity === 'error' ? STRICT_ERROR_KIND : severity,
    message,
    code,
    severity,
  };
}

export function unresolvableAssetDiagnostic(
  specifier: string
): ManifestDiagnostic {
  return hostFinding(
    UNRESOLVABLE_ASSET,
    specifier,
    'asset()',
    'no file answers this specifier, so its URL stays as written'
  );
}

export function unmatchedExcludeDiagnostics(
  patterns: readonly string[]
): ManifestDiagnostic[] {
  return patterns.map((pattern) =>
    hostFinding(
      EXCLUDE_UNMATCHED,
      'exclude',
      `'${pattern}'`,
      'matched nothing, so it excludes no file — correct it, remove it, or ignore this if it names files the build generates later'
    )
  );
}

export interface ShippedBuilders {
  readonly system?: readonly string[];
  readonly theme?: readonly string[];
}

export function systemBuilderShippedDiagnostic(
  chunk: string,
  builders: ShippedBuilders
): ManifestDiagnostic {
  const { system, theme } = builders;
  const what =
    system && theme
      ? "the system and theme builders (Animus's createSystem and createTheme)"
      : system
        ? "the system builder (Animus's createSystem)"
        : "the theme builder (Animus's createTheme)";
  const clauses = (
    [
      ['system', system],
      ['theme', theme],
    ] as const
  ).flatMap(([name, chain]) =>
    chain !== undefined && chain.length > 0
      ? [`the ${name} builder is reached through ${chain.join(' → ')}`]
      : []
  );
  const via =
    clauses.length === 0
      ? ''
      : system && theme
        ? ` ${clauses.join('; ').replace(/^t/, 'T')}: one import path to ${clauses.length > 1 ? 'each' : 'it'}, not necessarily the read that keeps it.`
        : ` It is reached through ${(system ?? theme)!.join(' → ')}: one import path to it, not necessarily the read that keeps it.`;
  return {
    file: chunk,
    component: 'bundle',
    kind: 'info',
    message: `ships ${what}.${via} Where runtime code reads a value it builds, the builder ships with it; to drop it, import what runtime code reads from a module that holds the values as data. Where nothing reads one, a module's statements keep it: a package without "sideEffects" (false, or a list of the files that have side effects), a system built through a \`let\` rather than one \`const\`, \`.asClass()\` resolvers or components in the module that builds the system, or an import of that module that \`verbatimModuleSyntax\` keeps after extraction has replaced every read of it`,
    code: SYSTEM_BUILDER_SHIPPED,
    severity: severityFor(SYSTEM_BUILDER_SHIPPED),
  };
}

export function noKitFilesDiagnostics(
  outcomes: readonly ExternalPackageOutcome[]
): ManifestDiagnostic[] {
  return outcomes
    .filter((record) => record.outcome === 'empty')
    .map((record) => ({
      file: record.specifier,
      component: 'kit',
      kind: 'warn',
      message:
        'resolved, but discovery found none of its files, so none of its components are extracted — check that the package ships its src/ directory or a readable entry',
      code: NO_KIT_FILES,
      severity: severityFor(NO_KIT_FILES),
    }));
}

export const KIT_UNSUPPORTED_FORMAT = 'animus.kit.unsupported-format';

export const KIT_STALE_DESCRIPTOR = 'animus.kit.stale-descriptor';

export const VOCABULARY_COLLISION = 'animus.vocabulary.collision';

export const INVALID_PROPERTY_REGISTRATION =
  'animus.theme.invalid-property-registration';

export const REGISTRATION_UNREACHED = 'animus.system.registration-unreached';

export const REGISTRATION_UNPROVED = 'animus.system.registration-unproved';

export const AUDIT_INCOMPLETE = 'animus.system.audit-incomplete';

export const VOCABULARY_LEGACY_VERB = 'animus.vocabulary.legacy-verb';

export const PROPERTY_FALLBACK_SUPPRESSED =
  'animus.property.fallback-suppressed';

export const PROPERTY_FALLBACK_CHAIN_SUPPRESSED =
  'animus.property.fallback-chain-suppressed';

export const PROPERTY_UNREGISTERED_ANIMATION =
  'animus.property.unregistered-animation';

export const PROPERTY_SELF_REFERENCE = 'animus.property.self-reference';

export const PROPERTY_FALLBACK_SELF_REFERENCE =
  'animus.property.fallback-self-reference';

export const PROPERTY_CURRENT_VAR_CYCLE = 'animus.property.current-var-cycle';

export const PREFIX_NAME_CONFLICT = 'animus.prefix.name-conflict';

export const PROPERTY_LEGACY_TOKEN_COLLISION =
  'animus.property.legacy-token-collision';

export const PROPERTY_TOKEN_COLLISION = 'animus.property.token-collision';

export const FONT_FACE_PRELOAD_COSTLY = 'animus.style.font-face-preload-costly';

export const LOWERED_DIR_SELECTOR = 'animus.selector.lowered-dir';

export const UNSUPPORTED_FEATURE = 'animus.style.unsupported-feature';

type DiagnosticSeverity = 'error' | 'warn' | 'info';

const DIAGNOSTIC_SEVERITY: ReadonlyMap<string, DiagnosticSeverity> = new Map([
  [SELECTOR_UNSUPPORTED_SUBJECT, 'error'],
  [UNREADABLE_SOURCE_FILE, 'error'],
  [SYSTEM_BUILDER_SHIPPED, 'info'],
  [UNREADABLE_DISCOVERY_PATH, 'warn'],
  [EXCLUDE_UNMATCHED, 'info'],
  [OUTPUT_TREES, 'warn'],
  [OUTPUT_SOURCE, 'warn'],
  [UNRESOLVABLE_INCLUDE, 'error'],
  [STALE_DIST_INCLUDE, 'error'],
  [CROSS_VOLUME_SOURCE, 'error'],
  [UNRESOLVABLE_ASSET, 'error'],
  [POST_PROCESSING_FAILED, 'warn'],
  [COMPONENT_ELIMINATED, 'warn'],
  [COMPONENT_ELIMINABLE, 'warn'],
  [UNSUBSTITUTED_ASSET_CODE, 'error'],
  [EXTERNAL_TOKEN_UNDEFINED, 'error'],
  [OPTION_UNSUPPORTED, 'warn'],
  [OPTION_DEPRECATED, 'warn'],
  [ARTIFACTS_NOT_IGNORED, 'warn'],
  [TURBOPACK_CWD_ROOT, 'warn'],
  [TURBOPACK_SIDE_EFFECTS, 'warn'],
  [STYLESHEET_UNWRITTEN, 'warn'],
  [ANALYSED_OUTPUT, 'error'],
  [DUPLICATE_FONT_PRELOAD, 'warn'],
  [REMOVAL_UNREADABLE, 'warn'],
  [SELF_CHECK_FAILED, 'error'],
  [COMPONENTS_REMOVED, 'info'],
  [REMOVAL_KEPT, 'info'],
  [NO_KIT_FILES, 'warn'],
  [KIT_WITHOUT_SOURCE_CONDITION, 'warn'],
  [KIT_WITHOUT_SIDE_EFFECTS, 'warn'],
  [KIT_UNREAD_SIDE_EFFECTS, 'warn'],
  [INVALID_KIT_SOURCE_CONDITION, 'error'],
  [KIT_SYSTEM_NOT_INCLUDED, 'error'],
  [KIT_UNSUPPORTED_FORMAT, 'error'],
  [KIT_STALE_DESCRIPTOR, 'warn'],
  [UNPROVEN_ROOT_BINDING, 'warn'],
  [UNIMPORTED_CREATE_SYSTEM, 'warn'],
  [UNFOLLOWED_SYSTEM_BUILDER, 'warn'],
  [ALIAS_MISMATCH, 'warn'],
  [PACKAGE_MISMATCH, 'warn'],
  [SYSTEM_INSTANCE_MISMATCH, 'error'],
  [UNREAD_PACKAGE_INSTANCE, 'error'],
  [REPLACED_PACKAGE_INSTANCE, 'warn'],
  [VOCABULARY_COLLISION, 'warn'],
  [VOCABULARY_LEGACY_VERB, 'warn'],
  [INVALID_PROPERTY_REGISTRATION, 'error'],
  [REGISTRATION_UNREACHED, 'error'],
  [REGISTRATION_UNPROVED, 'warn'],
  [AUDIT_INCOMPLETE, 'warn'],
  [PROPERTY_FALLBACK_SUPPRESSED, 'info'],
  [PROPERTY_FALLBACK_CHAIN_SUPPRESSED, 'warn'],
  [PROPERTY_UNREGISTERED_ANIMATION, 'info'],
  [PROPERTY_SELF_REFERENCE, 'warn'],
  [PROPERTY_FALLBACK_SELF_REFERENCE, 'warn'],
  [PROPERTY_CURRENT_VAR_CYCLE, 'warn'],
  [PREFIX_NAME_CONFLICT, 'error'],
  [PROPERTY_LEGACY_TOKEN_COLLISION, 'warn'],
  [PROPERTY_TOKEN_COLLISION, 'error'],
  [FONT_FACE_PRELOAD_COSTLY, 'warn'],
  [LOWERED_DIR_SELECTOR, 'warn'],
]);

export function severityFor(code: string | undefined): DiagnosticSeverity {
  return (
    (code === undefined ? undefined : DIAGNOSTIC_SEVERITY.get(code)) ?? 'warn'
  );
}

export function vocabularyWitnessDiagnostics(
  vocabularyWitnessesJson: string | null | undefined
): ManifestDiagnostic[] {
  if (!vocabularyWitnessesJson) return [];
  const entries = parseInternalWire<
    Array<{
      code?: string;
      name?: string;
      winner?: string;
      loser?: string;
      verb?: string;
      source?: string;
      names?: string[];
    }>
  >(
    vocabularyWitnessesJson,
    "vocabularyWitnessesJson (the sealed system's vocabulary witness record)"
  );
  const diagnostics: ManifestDiagnostic[] = [];
  for (const entry of entries) {
    if (entry.code === VOCABULARY_COLLISION) {
      diagnostics.push({
        file: 'system',
        component: entry.name ?? 'keyframes',
        kind: 'warn',
        message: `keyframes vocabulary "${entry.name}" is registered by both ${entry.loser} and ${entry.winner} — ${entry.winner} wins; rename one collection`,
        code: entry.code,
        severity: severityFor(entry.code),
      });
    } else if (entry.code === VOCABULARY_LEGACY_VERB) {
      diagnostics.push({
        file: 'system',
        component: 'keyframes',
        kind: 'warn',
        message: `a sealed system (${entry.source ?? `'${entry.verb}' source`}) with registered vocabulary [${(entry.names ?? []).join(', ')}] was consumed through the deprecated '${entry.verb}' verb, which cannot carry it — those collections do NOT reach this consumer; use createSystem().extend(source)`,
        code: entry.code,
        severity: severityFor(entry.code),
      });
    } else {
      diagnostics.push({
        file: 'system',
        component: 'vocabulary',
        kind: 'warn',
        message: `unrecognized vocabulary witness entry ${JSON.stringify(entry)} — a newer @animus-ui/core may have recorded a witness kind this host predates`,
        code: entry.code,
        severity: severityFor(entry.code),
      });
    }
  }
  return diagnostics;
}

type LoadFinding = {
  code: string;
  file: string;
  line: number;
  column: number;
  method: string;
  reason: string;
};

export function loadFindingDiagnostics(
  loadFindingsJson: string | null | undefined
): ManifestDiagnostic[] {
  if (!loadFindingsJson) return [];
  return parseInternalWire<LoadFinding[]>(
    loadFindingsJson,
    "loadFindingsJson (the system loader's findings)"
  ).map((finding): ManifestDiagnostic => {
    const diagnostic: ManifestDiagnostic = {
      file: finding.file,
      component: finding.method || 'system',
      kind: 'warn',
      message: finding.reason,
      code: finding.code,
      severity: severityFor(finding.code),
    };
    if (finding.line > 0) {
      diagnostic.line = finding.line;
      diagnostic.column = finding.column;
    }
    return diagnostic;
  });
}

export function systemLoadDiagnostics(
  system: Pick<
    SystemConfig,
    | 'vocabularyWitnessesJson'
    | 'loadFindingsJson'
    | 'invalidPropertyRegistrations'
    | 'prefixNameConflicts'
    | 'scalesJson'
    | 'propertyRecordsJson'
  >
): ManifestDiagnostic[] {
  const registrations = (system.invalidPropertyRegistrations ?? []).map(
    ({ name, reason }): ManifestDiagnostic => ({
      file: 'system',
      component: name,
      kind: 'warn',
      message: `@property ${name} was not emitted: ${reason}. Browsers ignore an invalid registration and minifying it fails; fix it where the theme declares ${name}`,
      code: INVALID_PROPERTY_REGISTRATION,
      severity: severityFor(INVALID_PROPERTY_REGISTRATION),
    })
  );
  const conflicts = (system.prefixNameConflicts ?? []).map(
    ({ name, final, reason }): ManifestDiagnostic => ({
      file: 'system',
      component: `--${name}`,
      kind: 'error',
      message:
        reason === 'transport'
          ? `the prefix would emit the contextual variable ${name} as --${final}, inside the --animus- names of the runtime's transport variables, where it can collide with a prop's own variable. Use a different prefix`
          : `the theme variable --${name} is spelled like the final name of the contextual variable ${final}, so under prefixContextualVars a reference to --${name} reaches ${final} and the theme variable is unreachable. Rename one of them`,
      code: PREFIX_NAME_CONFLICT,
      severity: severityFor(PREFIX_NAME_CONFLICT),
    })
  );
  return [
    ...vocabularyWitnessDiagnostics(system.vocabularyWitnessesJson),
    ...loadFindingDiagnostics(system.loadFindingsJson),
    ...registrations,
    ...conflicts,
    ...tokenCollisionDiagnostics(system),
  ];
}

function tokenCollisionDiagnostics(
  system: Pick<SystemConfig, 'scalesJson' | 'propertyRecordsJson'>
): ManifestDiagnostic[] {
  if (!system.propertyRecordsJson) return [];
  const records = parseInternalWire<
    Array<{ name: string; scales: string[]; legacy: boolean }>
  >(system.propertyRecordsJson, "propertyRecordsJson (the theme's properties)");
  const declared = records.flatMap((record) =>
    record.scales.map((scale) => ({
      record,
      scale,
      path: `${scale}.${record.name}`,
    }))
  );
  if (declared.length === 0) return [];
  const tokens = parseInternalWire<Record<string, string>>(
    system.scalesJson,
    "scalesJson (the theme's scale tokens)"
  );
  return declared
    .filter(({ path }) => Object.hasOwn(tokens, path))
    .map(({ record, scale, path }): ManifestDiagnostic => {
      const code = record.legacy
        ? PROPERTY_LEGACY_TOKEN_COLLISION
        : PROPERTY_TOKEN_COLLISION;
      const declaration = record.legacy
        ? `the contextual variable ${record.name}, which declareContextualVars declares on ${scale},`
        : `the theme property ${record.name}, declared on ${scale},`;
      return {
        file: 'system',
        component: path,
        kind: record.legacy ? 'warn' : 'error',
        message: `the ${scale} token ${record.name} (${tokens[path]}) and ${declaration} share this key. A scale read of it, such as {${path}} or a prop on the ${scale} scale set to '${record.name}', resolves to the token, so the ${record.legacy ? 'contextual variable' : 'property'} is unreachable through ${scale}. Rename one of them`,
        code,
        severity: severityFor(code),
      };
    });
}

export function surfaceManifestDiagnostics(
  manifest: { diagnostics?: ManifestDiagnostic[] },
  warn: (message: string) => void,
  policy: DiagnosticPolicy = {}
): void {
  const errors = new Set<string>();
  if (policy.levels && policy.knownCodes && !checkedLevels.has(policy.levels)) {
    checkedLevels.add(policy.levels);
    for (const key of unknownDiagnosticKeys(policy.levels, policy.knownCodes)) {
      warn(
        key.startsWith(KIND_KEY)
          ? `⚠ diagnostics option: '${key}' names no diagnostic kind — use kind:bail, kind:skip, kind:warn or kind:error`
          : `⚠ diagnostics option: '${key}' matches no Animus diagnostic code — check its spelling (a code the system package mints at run time is known only once it is reported)`
      );
    }
  }
  const diagnostics = policy.prepend?.length
    ? [...policy.prepend, ...(manifest.diagnostics ?? [])]
    : (manifest.diagnostics ?? []);
  for (const diagnostic of diagnostics) {
    const level = effectiveLevel(diagnostic, policy);
    if (level === 'off') continue;
    const text = diagnosticText(diagnostic);
    if (text === null) continue;
    const body =
      diagnostic.kind === 'bail' || diagnostic.kind === 'skip'
        ? `${locatedPrefix(diagnostic)}${text}`
        : `${locationOf(diagnostic)}: ${text}`;
    if (level === 'info') {
      policy.info?.(`ℹ ${body}`);
      continue;
    }
    if (level === 'error') {
      errors.add(`[animus] ✖ ${body}`);
      continue;
    }
    warn(`⚠ ${body}`);
  }
  if (errors.size === 0) return;
  const message = `[animus] strict: ${errors.size} error diagnostic(s):\n${[...errors].join('\n')}`;
  if (policy.reportErrors) {
    policy.reportErrors(message);
    return;
  }
  throw new DiagnosticFailure(message);
}
