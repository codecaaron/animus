import { ANIMUS_DEFAULT_TAG } from './runtime.js';

import type {
  AnyEffectUiSlot,
  ApplySlotToBuilder,
  EffectUiBuilderLike,
  EffectUiPartTarget,
  EffectUiStyleValue,
  SlotKindOf,
  SlotTagOf,
  SlotVariantsOf,
  UnwrapEffectUiBuilder,
} from './types.js';

export {
  type AnyDefinedVars,
  type CssPropertyDescriptor,
  type CssVarDefinitionInput,
  type CssVarDescriptor,
  type CssVarSyntax,
  type DefinedVars,
  defineVars,
  effectUiKitPropertyDescriptors,
  effectUiKitVarNames,
  type KitVars,
  kitVars,
} from './vars.js';

type PartFn = (
  builder: EffectUiBuilderLike,
  ...rest: never[]
) => EffectUiBuilderLike | undefined;

type TaggedFactory = ((...args: never[]) => EffectUiBuilderLike) & {
  readonly [ANIMUS_DEFAULT_TAG]?: string;
};

type HostTagLookup = Readonly<Record<string, EffectUiBuilderLike>>;

interface StyleMethodHost extends EffectUiBuilderLike {
  readonly [method: string]:
    | ((...args: never[]) => EffectUiBuilderLike)
    | EffectUiStyleValue
    | Readonly<Record<string, string>>
    | undefined;
}

interface PartProbeResult {
  readonly '~PartProbe': true;
}

interface PartProbe {
  readonly '~Tag'?: never;
  readonly attr: (name: string, value: string | undefined) => PartProbeResult;
}

type PartIsOptional<RawPart> = RawPart extends (...args: never[]) => infer Ret
  ? 0 extends 1 & Ret
    ? RawPart extends (builder: PartProbe, ...rest: never[]) => PartProbeResult
      ? false
      : RawPart extends (
            builder: PartProbe,
            ...rest: never[]
          ) => PartProbeResult | undefined
        ? true
        : false
    : undefined extends Ret
      ? true
      : false
  : false;

type PartTagConstraint<RawPart> = RawPart extends (
  builder: { readonly '~Tag'?: infer T },
  ...rest: never[]
) => infer _Ret
  ? [Extract<T, string>] extends [never]
    ? string
    : Extract<T, string>
  : string;

type PartRestArgs<RawPart> = RawPart extends (
  builder: never,
  ...rest: infer Rest
) => infer _Ret
  ? Rest
  : [];

type PartRequirementsBrand<RawPart> = RawPart extends {
  readonly '~R'?: (_: never) => infer R;
}
  ? { readonly '~R'?: (_: never) => R }
  : {};

type OptionalReturn<T, IsOptional extends boolean> = IsOptional extends true
  ? T | undefined
  : T;

type IntersectAllowedTags<A extends string, B extends string> = string extends A
  ? B
  : string extends B
    ? A
    : Extract<A, B>;

type StyledPartFn<
  RawPart,
  Slot,
  Host,
  DischargedVariants extends string,
  DischargedAttrs extends string,
> = RawPart extends (...args: never[]) => infer _AnyRet
  ? ([SlotKindOf<Slot>] extends ['element']
      ? SlotTagOf<Slot> extends keyof Host
        ? Host[SlotTagOf<Slot>] extends EffectUiBuilderLike
          ? {
              (
                ...rest: PartRestArgs<RawPart>
              ): OptionalReturn<
                ApplySlotToBuilder<
                  Slot,
                  UnwrapEffectUiBuilder<Host[SlotTagOf<Slot>]>,
                  DischargedVariants,
                  DischargedAttrs
                >,
                PartIsOptional<RawPart>
              >;
              <El extends EffectUiPartTarget<PartTagConstraint<RawPart>>>(
                builder: El,
                ...rest: PartRestArgs<RawPart>
              ): OptionalReturn<
                ApplySlotToBuilder<
                  Slot,
                  UnwrapEffectUiBuilder<El>,
                  DischargedVariants,
                  DischargedAttrs
                >,
                PartIsOptional<RawPart>
              >;
            }
          : <El extends EffectUiPartTarget<PartTagConstraint<RawPart>>>(
              builder: El,
              ...rest: PartRestArgs<RawPart>
            ) => OptionalReturn<
              ApplySlotToBuilder<
                Slot,
                UnwrapEffectUiBuilder<El>,
                DischargedVariants,
                DischargedAttrs
              >,
              PartIsOptional<RawPart>
            >
        : <El extends EffectUiPartTarget<PartTagConstraint<RawPart>>>(
            builder: El,
            ...rest: PartRestArgs<RawPart>
          ) => OptionalReturn<
            ApplySlotToBuilder<
              Slot,
              UnwrapEffectUiBuilder<El>,
              DischargedVariants,
              DischargedAttrs
            >,
            PartIsOptional<RawPart>
          >
      : <
          El extends EffectUiPartTarget<
            IntersectAllowedTags<PartTagConstraint<RawPart>, SlotTagOf<Slot>>
          >,
        >(
          builder: El,
          ...rest: PartRestArgs<RawPart>
        ) => OptionalReturn<
          ApplySlotToBuilder<
            Slot,
            UnwrapEffectUiBuilder<El>,
            DischargedVariants,
            DischargedAttrs
          >,
          PartIsOptional<RawPart>
        >) &
      PartRequirementsBrand<RawPart>
  : RawPart;

type DecoratedKitParts<
  Parts,
  Slots extends Readonly<Record<string, AnyEffectUiSlot>>,
  Host,
  ProvidedVariants extends string,
  Discharges extends Readonly<Record<string, readonly string[] | undefined>>,
> = {
  readonly [K in keyof Parts]: K extends keyof Slots
    ? StyledPartFn<
        Parts[K],
        Slots[K],
        Host,
        ProvidedVariants,
        K extends keyof Discharges
          ? Discharges[K] extends readonly (infer A extends string)[]
            ? A
            : never
          : never
      >
    : Parts[K];
};

type UnionToIntersection<U> = (
  U extends object ? (x: U) => void : never
) extends (x: infer I) => void
  ? I
  : never;

type SharedVariantMapOfSlots<
  Slots extends Readonly<Record<string, AnyEffectUiSlot>>,
> = [keyof Slots] extends [never]
  ? {}
  : Partial<UnionToIntersection<SlotVariantsOf<Slots[keyof Slots]>>>;

// ── Structural `@effect/ui` `Component.Headless` support (zero `@effect/ui` import) ──

export interface EffectUiHeadlessAny {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic Effect UI Headless call signature
  (...args: any[]): any;
  readonly '~@effect/ui/Component/Headless': {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- covariant/invariant brand extraction
    readonly _Props: (value: any) => any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- covariant brand extraction
    readonly _Events: (value: never) => any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- covariant brand extraction
    readonly _Parts: (value: never) => any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- covariant brand extraction
    readonly _R: (value: never) => any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- contravariant brand extraction
    readonly _Sh: (value: any) => void;
  };
}

type HeadlessPropsOf<H extends EffectUiHeadlessAny> = ReturnType<
  H['~@effect/ui/Component/Headless']['_Props']
>;

type HeadlessEventsOf<H extends EffectUiHeadlessAny> = ReturnType<
  H['~@effect/ui/Component/Headless']['_Events']
>;

type HeadlessPartsOf<H extends EffectUiHeadlessAny> = ReturnType<
  H['~@effect/ui/Component/Headless']['_Parts']
>;

type HeadlessROf<H extends EffectUiHeadlessAny> = ReturnType<
  H['~@effect/ui/Component/Headless']['_R']
>;

type HeadlessShOf<H extends EffectUiHeadlessAny> = Parameters<
  H['~@effect/ui/Component/Headless']['_Sh']
>[0];

type HelperMsgOf<Host> = Host extends {
  el(tag: string): {
    readonly handlers: Readonly<Record<string, infer H>>;
  };
}
  ? H extends (payload: never) => (infer M) | undefined
    ? Exclude<M, undefined>
    : never
  : never;

type ViewRequirementsOf<T> = [T] extends [never]
  ? never
  : T extends string | false | null | undefined
    ? never
    : T extends readonly (infer E)[]
      ? ViewRequirementsOf<E>
      : T extends { readonly '~R'?: (_: never) => infer R }
        ? R
        : never;

type HeadlessEmitHandlers<Events, Msg> = [Events] extends [never]
  ? never
  : [Events] extends [{ readonly _tag: string }]
    ? {
        readonly [T in Events['_tag']]: (
          event: Extract<Events, { readonly _tag: T }>
        ) => Msg | undefined;
      }
    : never;

type EffectUiHeadlessCallOptions<
  Props,
  Events,
  Msg,
  DecoratedParts,
  ViewOut,
  Variants,
  RawChild,
> = {
  readonly key?: string | undefined;
  readonly onEmit?:
    | ((event: Events) => Msg | undefined)
    | HeadlessEmitHandlers<Events, Msg>
    | undefined;
  readonly onFailure?: RawChild extends {
    readonly onFailure: ((failure: infer F) => infer _Out) | undefined;
  }
    ? ((failure: F) => Msg | undefined) | undefined
    : undefined;
  readonly fallback?: RawChild extends {
    readonly fallback: ((result: infer Res) => infer _Out) | undefined;
  }
    ? ((result: Res) => ViewOut) | undefined
    : undefined;
  readonly variants?: Variants | undefined;
  readonly view: (parts: NoInfer<DecoratedParts>) => ViewOut;
  readonly slots?: never;
} & ({} extends Props
  ? { readonly props?: Props | undefined }
  : { readonly props: Props });

type ReboundEffectUiChild<RawChild, Msg, TotalR, ViewOut> = Omit<
  RawChild,
  'onEmit' | 'onFailure' | 'fallback' | 'view' | '~R'
> & {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches @effect/ui View.Child onEmit shape
  readonly onEmit: (events: any) => Msg | undefined;
  readonly onFailure: RawChild extends {
    readonly onFailure: ((failure: infer F) => infer _Out) | undefined;
  }
    ? ((failure: F) => Msg | undefined) | undefined
    : undefined;
  readonly fallback: RawChild extends {
    readonly fallback: ((result: infer Res) => infer _Out) | undefined;
  }
    ? ((result: Res) => ViewOut) | undefined
    : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- matches @effect/ui View.Child view shape
  readonly view: ((parts: any) => ViewOut) | undefined;
  readonly '~R'?: (_: never) => TotalR;
};

type KitPartValue =
  | PartFn
  | EffectUiStyleValue
  | EffectUiBuilderLike
  | undefined;

interface KitPartsBag {
  [partName: string]: KitPartValue;
}

interface HeadlessOptionsLike<Parts, ViewReturn> {
  readonly view: (parts: Parts) => ViewReturn;
}

type HeadlessComponentLike = (
  host: HostTagLookup,
  options: HeadlessOptionsLike<never, object>
) => object;

function isBuilderLike(value: KitPartValue): value is EffectUiBuilderLike {
  return value instanceof Object && 'tag' in value && 'forward' in value;
}

function isFunction(value: KitPartValue): value is PartFn {
  return Object.prototype.toString.call(value) === '[object Function]';
}

function applyClosureVariants(
  builder: EffectUiBuilderLike,
  variants: Readonly<Record<string, EffectUiStyleValue>> | undefined
): EffectUiBuilderLike {
  if (!variants) return builder;
  let next = builder;
  for (const [key, value] of Object.entries(variants)) {
    if (value === undefined) continue;
    // SAFETY: runtime Animus builders expose each declared variant as a method
    // on their derived prototype.
    const host = next as StyleMethodHost;
    const method = host[key];
    if (Object.prototype.toString.call(method) === '[object Function]') {
      // SAFETY: verified callable variant method on the derived prototype.
      next = (method as (val: EffectUiStyleValue) => EffectUiBuilderLike).call(
        next,
        value
      );
    }
  }
  return next;
}

/**
 * Composes Animus Effect UI primitives directly onto a headless `@effect/ui-kit`
 * component (`Dialog`, `Collapsible`, `Tabs`, `Accordion`, `Menu`, `Popover`,
 * `Select`, `Tooltip`, etc.).
 *
 * Inside `view: (parts) => ...`:
 * - `.asElement(tag)` slots auto-supply `h[tag]` (`c.trigger().tone('ghost')`)
 *   while still accepting an explicit builder override (`c.trigger(h.button)`).
 * - `.asPart(tags?)` slots accept any matching tag builder (`d.title(h.h2).size('lg')`)
 *   and apply both the kit part and the Animus style builder.
 * - Optional kit parts (`d.portal()`, `c.panel()`) preserve `Builder | undefined`.
 * - Closure-scoped `variants` propagate across sibling and top-layer parts
 *   (`trigger` + `portal`/`popup`) with zero React Context and full SSR parity.
 */
export function composeKit<
  Headless extends EffectUiHeadlessAny,
  Slots extends Readonly<Record<string, AnyEffectUiSlot>>,
  const Discharges extends {
    readonly [K in keyof Slots]?: readonly string[];
  } = {},
>(
  headless: Headless,
  slots: Slots,
  options?: {
    readonly discharges?: Discharges;
  }
): <
  Host extends {
    el(tag: string): EffectUiBuilderLike;
  },
  ViewOut extends object,
  const Variants extends SharedVariantMapOfSlots<Slots> = {},
>(
  host: Host,
  options: EffectUiHeadlessCallOptions<
    HeadlessPropsOf<Headless>,
    HeadlessEventsOf<Headless>,
    HelperMsgOf<Host>,
    DecoratedKitParts<
      HeadlessPartsOf<Headless>,
      Slots,
      Host,
      Extract<keyof Variants, string>,
      Discharges
    >,
    ViewOut,
    Variants,
    ReturnType<Headless>
  >
) => ReboundEffectUiChild<
  ReturnType<Headless>,
  HelperMsgOf<Host>,
  | HeadlessROf<Headless>
  | Exclude<ViewRequirementsOf<ViewOut>, HeadlessShOf<Headless>>,
  ViewOut
>;
export function composeKit<
  Headless extends (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic headless component parameter
    h: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic headless options parameter
    options: any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generic headless child return
  ) => any,
  Slots extends Readonly<Record<string, AnyEffectUiSlot>>,
  const Discharges extends {
    readonly [K in keyof Slots]?: readonly string[];
  } = {},
>(
  headless: Headless,
  slots: Slots,
  options?: {
    readonly discharges?: Discharges;
  }
): <
  Host extends Parameters<Headless>[0],
  RawOpts extends Parameters<Headless>[1],
  const Variants extends SharedVariantMapOfSlots<Slots> = {},
>(
  host: Host,
  options: Omit<RawOpts, 'view'> & {
    readonly variants?: Variants;
    readonly view: RawOpts extends {
      readonly view: (parts: infer Parts) => infer ViewOut;
    }
      ? (
          parts: NoInfer<
            DecoratedKitParts<
              Parts,
              Slots,
              Host,
              Extract<keyof Variants, string>,
              Discharges
            >
          >
        ) => ViewOut
      : never;
  }
) => ReturnType<Headless>;
export function composeKit(
  headless: HeadlessComponentLike,
  slots: Readonly<Record<string, AnyEffectUiSlot>>,
  _options?: {
    readonly discharges?: Readonly<
      Record<string, readonly string[] | undefined>
    >;
  }
): (host: never, options: never) => object {
  const invokeHeadless = headless;
  // SAFETY: slots values are callable Animus factories optionally branded with `ANIMUS_DEFAULT_TAG`.
  const slotMap = slots as Readonly<Record<string, TaggedFactory>>;

  return function styledHeadless(
    host: HostTagLookup,
    options: HeadlessOptionsLike<KitPartsBag, object> & {
      readonly variants?: Readonly<Record<string, EffectUiStyleValue>>;
    }
  ): object {
    const { view, variants, ...restOptions } = options;
    const forwardedView = (rawParts: KitPartsBag): object => {
      const decorated: KitPartsBag = { ...rawParts };

      for (const [partName, slotFactory] of Object.entries(slotMap)) {
        const rawPart = rawParts[partName];
        if (!isFunction(rawPart)) continue;
        const defaultTag = slotFactory[ANIMUS_DEFAULT_TAG];

        const wrappedPart = (
          ...args: KitPartValue[]
        ): EffectUiBuilderLike | undefined => {
          const first = args[0];
          let baseBuilder: EffectUiBuilderLike;
          let extraArgs: never[];

          if (isBuilderLike(first)) {
            baseBuilder = first;
            // SAFETY: trailing arguments are forwarded verbatim to `rawPart`.
            extraArgs = args.slice(1) as never[];
          } else if (defaultTag !== undefined) {
            const tagBuilder = host[defaultTag];
            if (!tagBuilder) {
              throw new Error(
                `[@animus-ui/effect-ui] composeKit slot '${partName}' expected tag '${defaultTag}' on the supplied view helper.`
              );
            }
            baseBuilder = tagBuilder;
            // SAFETY: all arguments are trailing part arguments when default tag is used.
            extraArgs = args as never[];
          } else {
            throw new Error(
              `[@animus-ui/effect-ui] composeKit slot '${partName}' is a .asPart() decorator and requires an element builder (e.g. h.h2).`
            );
          }

          const kitBuilt = rawPart(baseBuilder, ...extraArgs);
          if (!kitBuilt) return undefined;
          // SAFETY: `slotFactory` accepts an existing `EffectUiBuilderLike`.
          const styled = (
            slotFactory as (el: EffectUiBuilderLike) => EffectUiBuilderLike
          )(kitBuilt);
          return applyClosureVariants(styled, variants);
        };
        // SAFETY: `wrappedPart` conforms to the headless kit `PartFn` call contract.
        decorated[partName] = wrappedPart as PartFn;
      }

      return view(decorated);
    };
    // SAFETY: forwards all headless options with the decorated `view` callback.
    const headlessOptions = {
      ...restOptions,
      view: forwardedView,
    } as HeadlessOptionsLike<never, object>;
    return invokeHeadless(host, headlessOptions);
  };
}
