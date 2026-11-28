import { effectiveLevel } from '@animus-ui/extract/pipeline';

import { describeComponents } from './describe';

import type { AnalysedProject, DescribedComponent } from './describe';
import type {
  DiagnosticLevels,
  ManifestComponentSheets,
  ManifestDiagnostic,
} from '@animus-ui/extract/pipeline';

export const CHECK_SCHEMA = 1;

export interface CheckReport {
  schema: typeof CHECK_SCHEMA;
  root: string;
  ok: boolean;
  files: CheckedFile[];
}

export interface CheckedFile {
  file: string;
  ok: boolean;
  components: CheckedComponent[];
  skipped: CheckedSkip[];
  dynamic: CheckedDynamicProp[];
  tokenMisses: CheckDiagnostic[];
  diagnostics: CheckDiagnostic[];
}

export interface CheckedComponent extends DescribedComponent {
  extractable: boolean;
  bailReason: string | null;
  css: string;
}

export type CheckLevel = 'error' | 'warn' | 'info';

export interface CheckDiagnostic {
  code: string | null;
  level: CheckLevel;
  component: string | null;
  message: string;
  token: string | null;
  dropped: string | null;
  line: number | null;
  column: number | null;
}

export interface CheckedSkip {
  component: string;
  property: string | null;
  reason: string;
  value: string | null;
  level: CheckLevel;
  line: number | null;
  column: number | null;
}

export interface CheckedDynamicProp {
  component: string;
  prop: string;
  kind: string;
  line: number | null;
  column: number | null;
}

export interface CheckedSource {
  file: string;
  source: string;
}

export interface CheckAnalysis extends AnalysedProject {
  diagnostics: ManifestDiagnostic[];
  usageResidue: Array<{
    binding: string;
    prop: string;
    file: string;
    span: { start: number; end: number };
    kind: string;
  }>;
  component_fragments: Record<string, ManifestComponentSheets>;
}

export interface CheckPolicy {
  strict: boolean | undefined;
  levels: DiagnosticLevels | undefined;
}

const SKIPPED_VALUE = 'animus.chain.skipped-value';
const TOKEN_CODES = new Set([
  'animus.props.strict-token-miss',
  'animus.style.unresolved-token-value',
  'animus.style.unresolved-token-alias',
  'animus.theme.external-token-candidate',
]);
const SHEET_ORDER = [
  'base',
  'variants',
  'compounds',
  'states',
  'composed_variants',
  'composed_compounds',
] as const;

interface SourcePoint {
  line: number | null;
  column: number | null;
}

function locate(source: Buffer, offset: number): SourcePoint {
  if (offset < 0 || offset > source.length) return { line: null, column: null };
  let line = 1;
  let lineStart = 0;
  for (let at = 0; at < offset; at++) {
    if (source[at] === 0x0a) {
      line++;
      lineStart = at + 1;
    }
  }
  return {
    line,
    column: source.subarray(lineStart, offset).toString('utf8').length + 1,
  };
}

function componentCss(sheets: ManifestComponentSheets | undefined): string {
  if (sheets === undefined) return '';
  return SHEET_ORDER.map((key) => sheets[key] ?? '')
    .join('')
    .replace(/^ {2}/gm, '');
}

function checkDiagnostic(
  diagnostic: ManifestDiagnostic,
  level: CheckLevel
): CheckDiagnostic {
  return {
    code: diagnostic.code ?? null,
    level,
    component: diagnostic.component || null,
    message: diagnostic.message,
    token: diagnostic.token ?? null,
    dropped: diagnostic.dropped ?? null,
    line: diagnostic.line ?? null,
    column: diagnostic.column ?? null,
  };
}

function literalForms(dropped: string): string[] {
  if (!dropped.startsWith('"')) return [dropped];
  try {
    const text = String(JSON.parse(dropped));
    return [`'${text}'`, `"${text}"`, `\`${text}\``];
  } catch {
    return [dropped];
  }
}

function pinpoint(
  source: Buffer,
  span: [number, number] | undefined,
  dropped: string | undefined
): Partial<SourcePoint> {
  if (span === undefined || dropped === undefined || dropped === '') return {};
  const found: number[] = [];
  for (const form of literalForms(dropped)) {
    const needle = Buffer.from(form, 'utf8');
    let at = source.indexOf(needle, span[0]);
    while (at !== -1 && at + needle.length <= span[1]) {
      const before = source[at - 1];
      const after = source[at + needle.length];
      const bounded = (byte: number | undefined) =>
        byte === undefined || !/[\w.$-]/.test(String.fromCharCode(byte));
      if (bounded(before) && bounded(after)) found.push(at);
      at = source.indexOf(needle, at + 1);
    }
  }
  return found.length === 1 ? locate(source, found[0]!) : {};
}

const SKIP_MESSAGE = /property '([^']+)' — (.+)$/;

export function checkReport(
  root: string,
  sources: readonly CheckedSource[],
  analysis: CheckAnalysis,
  registry: Record<string, string[]>,
  policy: CheckPolicy
): CheckReport {
  const named = new Set(sources.map((entry) => entry.file));
  const components = describeComponents(analysis, registry, named);
  const files = sources.map(({ file, source }): CheckedFile => {
    const bytes = Buffer.from(source, 'utf8');
    const skipped: CheckedSkip[] = [];
    const tokenMisses: CheckDiagnostic[] = [];
    const diagnostics: CheckDiagnostic[] = [];
    for (const diagnostic of analysis.diagnostics) {
      if (diagnostic.file !== file) continue;
      const level = effectiveLevel(diagnostic, policy);
      if (level === 'off') continue;
      if (diagnostic.code === SKIPPED_VALUE || diagnostic.kind === 'skip') {
        const parsed = SKIP_MESSAGE.exec(diagnostic.message);
        skipped.push({
          component: diagnostic.component,
          property: parsed?.[1] ?? null,
          reason: parsed?.[2] ?? diagnostic.message,
          value: diagnostic.dropped ?? null,
          level,
          line: diagnostic.line ?? null,
          column: diagnostic.column ?? null,
        });
      } else if (
        diagnostic.token !== undefined ||
        TOKEN_CODES.has(diagnostic.code ?? '')
      ) {
        const span = analysis.fileFacts[file]?.chains.find(
          (chain) => chain.descriptor.binding === diagnostic.component
        )?.descriptor.span;
        tokenMisses.push({
          ...checkDiagnostic(diagnostic, level),
          ...pinpoint(bytes, span, diagnostic.dropped),
        });
      } else {
        diagnostics.push(checkDiagnostic(diagnostic, level));
      }
    }
    const dynamic = analysis.usageResidue
      .filter((residue) => residue.file === file)
      .map((residue) => ({
        component: residue.binding,
        prop: residue.prop,
        kind: residue.kind,
        ...locate(bytes, residue.span.start),
      }));
    const checked = components
      .filter((component) => component.file === file)
      .map((component): CheckedComponent => {
        const chain = analysis.fileFacts[file]?.chains.find(
          (fact) => fact.descriptor.binding === component.name
        );
        return {
          ...component,
          extractable:
            (chain?.descriptor.extractable ?? false) && !chain?.fatalError,
          bailReason: chain?.descriptor.bailReason ?? chain?.fatalError ?? null,
          css: componentCss(analysis.component_fragments[component.id]),
        };
      });
    const ok = ![...skipped, ...tokenMisses, ...diagnostics].some(
      (entry) => entry.level === 'error'
    );
    return {
      file,
      ok,
      components: checked,
      skipped,
      dynamic,
      tokenMisses,
      diagnostics,
    };
  });
  return {
    schema: CHECK_SCHEMA,
    root,
    ok: files.every((file) => file.ok),
    files,
  };
}
