export const EXIT_GATE_FAILED = 1;
export const EXIT_REFUSED = 2;
export const EXIT_UNEXPECTED = 3;

export class ParityRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParityRefusal';
  }
}

export interface CliFailure {
  exitCode: number;
  stderr: string;
}

export function classifyCliFailure(error: Error): CliFailure {
  return error instanceof ParityRefusal
    ? { exitCode: EXIT_REFUSED, stderr: error.message }
    : { exitCode: EXIT_UNEXPECTED, stderr: error.stack ?? String(error) };
}

export function baselineStaleFailureMessage(): string {
  return [
    'PARITY GATE: FAIL (committed extractor baseline is stale; oracle NOT updated).',
    'If the drift is intentional, record exact register entries and a checked baseline intent, then run:',
    'scripts/verify/refresh-parity-baseline.sh <checked-intent-id>',
  ].join(' ');
}
