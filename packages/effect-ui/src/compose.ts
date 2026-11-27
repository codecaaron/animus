import { assertRootSlot } from '@animus-ui/core/runtime';

import type {
  AnyEffectUiSlot,
  SlotVariantsOf,
  WithDischargedSlot,
} from './types.js';
import type { AnyDefinedVars } from './vars.js';

type ChildSlotNames<Slots> = Exclude<keyof Slots, 'Root'> & string;

type SlotsDeclaringVariant<Slots, VariantKey extends string> = {
  [K in ChildSlotNames<Slots>]: VariantKey extends keyof SlotVariantsOf<
    Slots[K]
  >
    ? K
    : never;
}[ChildSlotNames<Slots>];

/**
 * Strict `shared` map for `compose()`:
 * - Keys must be actual variant props declared on `Slots['Root']`.
 * - Each value lists child slots that also declare that variant prop.
 */
export type ComposedSharedConfig<
  Slots extends { readonly Root: AnyEffectUiSlot },
> = {
  readonly [
    K in keyof SlotVariantsOf<Slots['Root']> & string
  ]?: readonly SlotsDeclaringVariant<Slots, K>[];
};

type DischargedVariantsForSlot<
  SlotName extends string,
  Shared extends Readonly<Record<string, readonly string[] | undefined>>,
> = {
  [K in keyof Shared & string]: Shared[K] extends readonly string[]
    ? SlotName extends Shared[K][number]
      ? K
      : never
    : never;
}[keyof Shared & string];

/**
 * Resulting family of `compose()`: `Root` keeps its exact signature, while each
 * child slot listed in `shared` automatically discharges those shared variant
 * keys from its required variants (since `Root` supplies them via CSS cascade).
 */
export type ComposedEffectUiFamily<
  Slots extends { readonly Root: AnyEffectUiSlot },
  Shared extends Readonly<Record<string, readonly string[] | undefined>>,
  Vars = undefined,
> = {
  readonly [K in keyof Slots]: K extends 'Root'
    ? Slots[K]
    : K extends string
      ? WithDischargedSlot<Slots[K], DischargedVariantsForSlot<K, Shared>>
      : Slots[K];
} & (Vars extends undefined ? {} : { readonly $vars: Vars });

/**
 * Composes Effect UI styled primitives into a slot family whose shared variants
 * propagate purely through Animus's CSS descendant cascade (zero React).
 *
 * - Validates at compile time that every `shared` key exists on `Root` and
 *   every listed child slot declares that variant.
 * - Automatically discharges shared required variants on child slots while
 *   keeping explicit child overrides available.
 */
export function compose<
  Slots extends { readonly Root: AnyEffectUiSlot } & Readonly<
    Record<string, AnyEffectUiSlot>
  >,
  const Shared extends ComposedSharedConfig<Slots>,
  Vars extends AnyDefinedVars | undefined = undefined,
>(
  slots: Slots,
  options: {
    readonly shared: Shared;
    readonly name?: string;
    readonly vars?: Vars;
  }
): ComposedEffectUiFamily<Slots, Shared, Vars> {
  assertRootSlot(slots, 'compose');
  const family =
    options.vars !== undefined
      ? { ...slots, $vars: options.vars }
      : { ...slots };
  // SAFETY: every slot is preserved verbatim at runtime; only the compile-time
  // `DischargedVariants` type parameter narrows for shared child slots.
  return Object.freeze(family) as ComposedEffectUiFamily<Slots, Shared, Vars>;
}
