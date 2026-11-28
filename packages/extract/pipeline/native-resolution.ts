import type { NativeModule } from '@animus-ui/extract';

export interface ExtensionOrder {
  readonly appended: readonly string[];
  readonly nodeNext: ReadonlyArray<
    readonly [emitted: string, sources: readonly string[]]
  >;
  readonly alias: ReadonlyArray<
    readonly [emitted: string, sequence: readonly string[]]
  >;
}

export type SeenFile =
  | { kind: 'file' }
  | { kind: 'case-only'; actual: string }
  | { kind: 'missing' };

export type ProbedFile =
  | { kind: 'found'; path: string }
  | { kind: 'case-mismatch'; candidate: string; actual: string }
  | { kind: 'absent' };

let loaded: NativeModule | undefined;

export function requireNativeEngine(): NativeModule {
  loaded ??= require('@animus-ui/extract') as NativeModule;
  return loaded;
}

function native(): NativeModule {
  return requireNativeEngine();
}

export function readBuiltInExtensionOrder(): ExtensionOrder {
  return JSON.parse(native().builtInExtensionPolicy()) as ExtensionOrder;
}

const policyJsonCache = new WeakMap<ExtensionOrder, string>();

export function extensionPolicyJson(policy: ExtensionOrder): string {
  let json = policyJsonCache.get(policy);
  if (json === undefined) {
    json = JSON.stringify({
      appended: policy.appended,
      nodeNext: policy.nodeNext,
      alias: policy.alias,
    });
    policyJsonCache.set(policy, json);
  }
  return json;
}

export function specifierCandidates(
  base: string,
  options: {
    readonly sources?: ReadonlySet<string>;
    readonly joinedIndex?: boolean;
    readonly policy?: ExtensionOrder;
  } = {}
): string[] {
  const { sources, joinedIndex, policy } = options;
  return native().specifierCandidates(
    base,
    policy === undefined ? undefined : extensionPolicyJson(policy),
    sources === undefined ? undefined : [...sources],
    joinedIndex
  );
}

export function seeFile(candidate: string, within?: string): SeenFile {
  const seen = native().seeFile(candidate, within);
  if (seen.kind === 'case-only')
    return { kind: 'case-only', actual: seen.actual! };
  return seen.kind === 'file' ? { kind: 'file' } : { kind: 'missing' };
}

export function probeFile(candidates: string[], within?: string): ProbedFile {
  const probed = native().probeFile(candidates, within);
  if (probed.kind === 'found') return { kind: 'found', path: probed.path! };
  if (probed.kind === 'case-mismatch') {
    return {
      kind: 'case-mismatch',
      candidate: probed.candidate!,
      actual: probed.actual!,
    };
  }
  return { kind: 'absent' };
}

export function caseMismatchReason(
  subject: string,
  mismatch: { candidate: string; actual: string },
  remedy: string
): string {
  return (
    `${subject} names ${mismatch.candidate}, but the file on disk is ` +
    `${mismatch.actual}, spelled differently: a case- or ` +
    `normalization-insensitive filesystem loads it and a sensitive one ` +
    `does not — ${remedy}`
  );
}
