import type { AbstractProps } from './types/props';

type FallbackMember = string | number;

const FALLBACKS_KEY = '$animus.firstThatWorks';

class Fallbacks {
  readonly [FALLBACKS_KEY]: readonly FallbackMember[];

  constructor(members: readonly [FallbackMember, ...FallbackMember[]]) {
    this[FALLBACKS_KEY] = members;
  }

  toString(): string {
    return String(this[FALLBACKS_KEY][0]);
  }

  valueOf(): FallbackMember {
    return this[FALLBACKS_KEY][0];
  }
}

export function firstThatWorks<
  const Values extends readonly [
    FallbackMember,
    FallbackMember,
    ...FallbackMember[],
  ],
>(...values: Values): Values[number];
export function firstThatWorks(
  ...values: [FallbackMember, ...FallbackMember[]]
): Fallbacks {
  return new Fallbacks(values);
}

export function fallbackMembersOf(
  value: AbstractProps
): readonly FallbackMember[] | undefined {
  const members = Object.getOwnPropertyDescriptor(value, FALLBACKS_KEY)?.value;
  return Array.isArray(members) ? members : undefined;
}
