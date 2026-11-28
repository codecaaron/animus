import { fallbackMembersOf } from './firstThatWorks';

import type { AbstractProps } from './types/props';

export const fnv1a = (input: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash =
      (hash +
        ((hash << 1) +
          (hash << 4) +
          (hash << 7) +
          (hash << 8) +
          (hash << 24))) >>>
      0;
  }
  return hash.toString(36);
};

export const serializeBlock = (block: AbstractProps): string =>
  Object.keys(block)
    .sort()
    .map((key) => {
      const value = block[key];
      if (value === null || value === undefined) return `${key}:${value}`;
      const members = fallbackMembersOf(Object(value));
      if (members) return `${key}:firstThatWorks(${JSON.stringify(members)})`;
      if (Object.getPrototypeOf(value) !== Object.prototype) {
        return `${key}:${String(value)}`;
      }
      return `${key}{${serializeBlock(value as AbstractProps)}}`;
    })
    .join(';');

export interface NamedRef<Brand extends string, Name extends string> {
  readonly __brand: Brand;
  readonly __name: Name;
  toString(): string;
  valueOf(): string;
  toJSON?(): string;
}

class ArtifactRef<
  Brand extends string,
  Name extends string,
> implements NamedRef<Brand, Name> {
  readonly #generated: string;

  constructor(
    readonly __brand: Brand,
    readonly __name: Name,
    generated: string
  ) {
    this.#generated = generated;
  }

  toString(): string {
    return this.#generated;
  }

  valueOf(): string {
    return this.#generated;
  }

  toJSON(): string {
    return this.#generated;
  }
}

export interface NamedEntries<
  Brand extends string,
  Entry extends { readonly name: string },
> {
  entries: Record<string, Entry>;
  refs: Record<string, NamedRef<Brand, string>>;
}

export function namedEntries<
  Brand extends string,
  Value,
  Entry extends { readonly name: string },
>(
  map: Readonly<Record<string, Value>>,
  refBrand: Brand,
  entryOf: (key: string, value: Value) => Entry
): NamedEntries<Brand, Entry> {
  const entries: Record<string, Entry> = {};
  const refs: Record<string, NamedRef<Brand, string>> = {};
  for (const [key, value] of Object.entries(map)) {
    const entry = entryOf(key, value);
    entries[key] = entry;
    refs[key] = new ArtifactRef(refBrand, key, entry.name);
  }
  return { entries, refs };
}
