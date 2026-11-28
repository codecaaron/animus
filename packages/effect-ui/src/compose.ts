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
  return Object.freeze(family) as ComposedEffectUiFamily<Slots, Shared, Vars>;
}
