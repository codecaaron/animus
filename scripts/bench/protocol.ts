export interface Budget {
  relative: number;
  absolute: number;
  baselineNoise: number;
  pairedNoise: number;
}

export const NATIVE_LOADER: Budget = {
  relative: 0.05,
  absolute: 50,
  baselineNoise: 0.05,
  pairedNoise: 0.03,
};
export const NATIVE_ANALYSIS: Budget = {
  relative: 0.05,
  absolute: 20,
  baselineNoise: 0.05,
  pairedNoise: 0.03,
};
export const FULL_BUILD: Budget = {
  relative: 0.1,
  absolute: 100,
  baselineNoise: 0.1,
  pairedNoise: 0.05,
};

export const BLOCK = 9;

export interface Pair {
  baseline: number;
  candidate: number;
}

export type Verdict = 'pass' | 'fail' | 'inconclusive';

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function relativeMad(values: readonly number[]): number {
  const center = median(values);
  return median(values.map((value) => Math.abs(value - center))) / center;
}

export function score(pair: Pair, budget: Budget): number {
  return (
    (pair.candidate - pair.baseline) /
    Math.max(budget.relative * pair.baseline, budget.absolute)
  );
}

export interface Noise {
  baseline: number;
  paired: number;
  candidate: number;
  exceeded: boolean;
}

export function noise(pairs: readonly Pair[], budget: Budget): Noise {
  const baseline = relativeMad(pairs.map((pair) => pair.baseline));
  const paired = relativeMad(
    pairs.map((pair) => pair.candidate / pair.baseline)
  );
  return {
    baseline,
    paired,
    candidate: relativeMad(pairs.map((pair) => pair.candidate)),
    exceeded: baseline > budget.baselineNoise || paired > budget.pairedNoise,
  };
}

export function decide(pairs: readonly Pair[], budget: Budget): Verdict {
  if (pairs.length !== BLOCK && pairs.length !== 2 * BLOCK) {
    throw new Error(`a verdict reads ${BLOCK} or ${2 * BLOCK} pairs`);
  }
  if (noise(pairs, budget).exceeded) return 'inconclusive';
  const scores = pairs.map((pair) => score(pair, budget)).sort((a, b) => a - b);
  const [failAt, passAt] = pairs.length === BLOCK ? [1, 7] : [4, 13];
  if (scores[failAt] > 1) return 'fail';
  if (scores[passAt] <= 1) return 'pass';
  return 'inconclusive';
}

export function clearRegression(pairs: readonly Pair[]): boolean {
  return (
    pairs.length === 3 &&
    pairs.every(
      (pair) =>
        pair.candidate > 2 * pair.baseline &&
        pair.candidate - pair.baseline > 1000
    )
  );
}
