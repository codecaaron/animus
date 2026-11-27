import {
  type ClassResolverConfig,
  type DynamicPropConfig,
  reportUncompiledRender,
  resolveClasses,
  resolveConfig,
  type SystemPropMap,
  type UncompiledDefinition,
} from '@animus-ui/core/runtime';

import type {
  ContractRuleEntry,
  EffectUiBuilderLike,
  EffectUiStyleValue,
  EffectUiViewFunction,
} from './types.js';

export {
  type ClassResolver,
  type ClassResolverAttributes,
  type ClassResolverProps,
  createClassResolver,
} from '@animus-ui/core/runtime';

/** Symbol tagging `.asElement(tag)` factories with their default HTML tag for `composeKit`. */
export const ANIMUS_DEFAULT_TAG = Symbol.for('@animus-ui/effect-ui/defaultTag');

interface CollectedStylePropNames {
  readonly allNames: readonly string[];
  readonly stateNames: ReadonlySet<string>;
}

export interface EffectUiComponentConfig extends ClassResolverConfig {
  forward?: true | readonly string[];
  contracts?: readonly ContractRuleEntry[];
  uncompiled?: UncompiledDefinition | undefined;
}

type StyleBag = Record<string, EffectUiStyleValue>;

interface ForwardableBuilder extends EffectUiBuilderLike {
  readonly [key: string]:
    | EffectUiStyleValue
    | StyleBag
    | Readonly<Record<string, string>>
    | ((...args: never[]) => EffectUiBuilderLike)
    | undefined;
}

type TagHostRecord = Readonly<Record<string, EffectUiBuilderLike>>;

let nextSlotId = 0;

function isFunctionValue(
  value: string | null | EffectUiViewFunction
): value is EffectUiViewFunction {
  return Object.prototype.toString.call(value) === '[object Function]';
}

function isBuilderTarget(
  target: EffectUiBuilderLike | TagHostRecord
): target is EffectUiBuilderLike {
  return (
    'forward' in target &&
    Object.prototype.toString.call(target.forward) === '[object Function]' &&
    'tag' in target &&
    Object.prototype.toString.call(target.tag) === '[object String]'
  );
}

function serializeDynamicStyle(style: Record<string, string>): string {
  return Object.entries(style)
    .map(([property, value]) => `${property}:${value}`)
    .join(';');
}

function mergeClassAttr(
  animusClasses: readonly string[],
  existingClass: string | undefined
): string | undefined {
  const parts: string[] = [];
  for (const token of animusClasses) {
    if (token) parts.push(token);
  }
  if (existingClass) parts.push(existingClass);
  return parts.length === 0 ? undefined : parts.join(' ');
}

function mergeStyleAttr(
  dynamicStyle: Record<string, string> | undefined,
  existingStyle: string | undefined
): string | undefined {
  const hasDynamic = dynamicStyle && Object.keys(dynamicStyle).length > 0;
  if (!hasDynamic) return existingStyle;
  const serialized = serializeDynamicStyle(dynamicStyle);
  if (!existingStyle) return serialized;
  // Animus's `--animus-*` custom properties come after user inline styles so
  // dynamic slot bindings stay authoritative, matching the React runtime.
  return `${existingStyle};${serialized}`;
}

function collectStylePropNames(
  config: ClassResolverConfig
): CollectedStylePropNames {
  const names = new Set<string>();
  const stateNames = new Set<string>();
  if (config.variants) {
    for (const key of Object.keys(config.variants)) names.add(key);
  }
  if (config.states) {
    for (const state of config.states) {
      names.add(state);
      stateNames.add(state);
    }
  }
  if (config.systemPropNames) {
    for (const prop of config.systemPropNames) names.add(prop);
  }
  if (config.customPropMap) {
    for (const prop of Object.keys(config.customPropMap)) names.add(prop);
  }
  if (config.customDynamicConfig) {
    for (const prop of Object.keys(config.customDynamicConfig)) names.add(prop);
  }
  return { allNames: [...names], stateNames };
}

function readSlotBag(node: EffectUiBuilderLike, slotKey: string): StyleBag {
  // SAFETY: `slotKey` is written by `attachAnimusBuilder` onto the builder
  // copy as a string property (which Effect UI's `copyBuilder` preserves).
  const record = node as ForwardableBuilder;
  const bag = record[slotKey];
  if (bag && Object.prototype.toString.call(bag) === '[object Object]') {
    // SAFETY: `slotKey` only ever stores a `StyleBag` created by this module.
    return bag as StyleBag;
  }
  return {};
}

function matchesExpected(
  actual: EffectUiStyleValue,
  expected: string | readonly string[]
): boolean {
  if (Object.prototype.toString.call(actual) !== '[object String]') {
    return false;
  }
  if (Array.isArray(expected)) {
    return expected.includes(String(actual));
  }
  return actual === expected;
}

function contractMatches(
  rule: ContractRuleEntry,
  tag: string,
  effectiveVariants: ReadonlyMap<string, EffectUiStyleValue>
): boolean {
  if (rule.whenTag !== undefined) {
    if (Array.isArray(rule.whenTag)) {
      if (!rule.whenTag.includes(tag)) return false;
    } else if (rule.whenTag !== tag) {
      return false;
    }
  }
  if (rule.when !== undefined) {
    for (const [key, expected] of Object.entries(rule.when)) {
      if (expected === undefined) continue;
      if (!matchesExpected(effectiveVariants.get(key), expected)) {
        return false;
      }
    }
  }
  return true;
}

function resolveEffectiveVariants(
  collected: StyleBag,
  variantConfig: ClassResolverConfig['variants']
): Map<string, EffectUiStyleValue> {
  const effective = new Map<string, EffectUiStyleValue>();
  if (variantConfig) {
    for (const [key, entry] of Object.entries(variantConfig)) {
      if (entry.default !== undefined) {
        effective.set(key, entry.default);
      }
    }
  }
  for (const [key, value] of Object.entries(collected)) {
    if (value !== undefined) {
      effective.set(key, value);
    }
  }
  return effective;
}

function applyContractAttrs(
  node: EffectUiBuilderLike,
  collected: StyleBag,
  contracts: readonly ContractRuleEntry[] | undefined,
  variantConfig: ClassResolverConfig['variants']
): EffectUiBuilderLike {
  if (!contracts || contracts.length === 0) return node;
  const effective = resolveEffectiveVariants(collected, variantConfig);
  let next = node;
  for (const rule of contracts) {
    if (!rule.attrs || !contractMatches(rule, node.tag, effective)) continue;
    for (const [attrName, attrValue] of Object.entries(rule.attrs)) {
      // Deterministic contract defaults never clobber an attribute the caller
      // or a headless `@effect/ui-kit` part already explicitly set.
      if (next.elementAttrs[attrName] === undefined) {
        next = next.attr(attrName, attrValue);
      }
    }
  }
  return next;
}

/**
 * Runtime factory emitted by `@animus-ui/extract` when `runtimeImport` is
 * `'@animus-ui/effect-ui/runtime'`.
 *
 * Supports:
 * - `.asElement(tag)` (`target` is a non-empty tag string)
 * - `.asPart(tags?)` (`target` is `''` or `null`, decorating any builder directly)
 * - `.asComponent(viewFn)` (`target` is an Effect UI view function)
 */
export function createComponent(
  target: string | null | EffectUiViewFunction,
  className: string,
  componentConfig: EffectUiComponentConfig = {},
  systemPropMap?: SystemPropMap,
  dynamicPropConfig?: DynamicPropConfig
): (...args: never[]) => EffectUiBuilderLike {
  const config = resolveConfig(className, componentConfig);
  const contracts = componentConfig.contracts;
  const { allNames, stateNames } = collectStylePropNames(componentConfig);
  const slotKey = `__anm_${nextSlotId++}`;
  const protoCache = new WeakMap<EffectUiBuilderLike, EffectUiBuilderLike>();

  function getComponentPrototype(
    baseProto: EffectUiBuilderLike
  ): EffectUiBuilderLike {
    const cached = protoCache.get(baseProto);
    if (cached) return cached;
    // SAFETY: `Object.create(baseProto)` produces an object inheriting the
    // exact `Html.Element` / `Html.VoidElement` prototype chain.
    const derived = Object.create(baseProto) as EffectUiBuilderLike;
    for (const propName of allNames) {
      const isState = stateNames.has(propName);
      Object.defineProperty(derived, propName, {
        value(
          this: EffectUiBuilderLike,
          value?: EffectUiStyleValue
        ): EffectUiBuilderLike {
          const nextValue = arguments.length === 0 && isState ? true : value;
          const prev = readSlotBag(this, slotKey);
          // SAFETY: preserves the exact prototype (`derived`) and copies every
          // own string field of Effect UI's immutable `ElementBuilder`.
          const cloned = Object.assign(
            Object.create(Object.getPrototypeOf(this)),
            this
          ) as EffectUiBuilderLike;
          Object.defineProperty(cloned, slotKey, {
            value: { ...prev, [propName]: nextValue },
            enumerable: true,
            writable: true,
            configurable: true,
          });
          return cloned;
        },
        configurable: true,
        writable: true,
      });
    }
    protoCache.set(baseProto, derived);
    return derived;
  }

  function attachAnimusBuilder(base: EffectUiBuilderLike): EffectUiBuilderLike {
    // SAFETY: `forward`'s callback returns the styled builder (a valid
    // `View.ElementBuilder`), matching Effect UI's `View.withForward`.
    const forwarded = base.forward(((node: EffectUiBuilderLike) => {
      if (config.uncompiled) {
        reportUncompiledRender(config.uncompiled, undefined);
      }
      const collected = readSlotBag(node, slotKey);
      const { classes, dynamicStyle } = resolveClasses(
        className,
        collected,
        config,
        systemPropMap,
        dynamicPropConfig
      );
      let next = applyContractAttrs(
        node,
        collected,
        contracts,
        componentConfig.variants
      );
      const mergedClass = mergeClassAttr(classes, next.elementAttrs.class);
      if (mergedClass !== next.elementAttrs.class) {
        next = next.attr('class', mergedClass);
      }
      const mergedStyle = mergeStyleAttr(dynamicStyle, next.elementAttrs.style);
      if (mergedStyle !== next.elementAttrs.style) {
        next = next.attr('style', mergedStyle);
      }
      return next;
    }) as (node: EffectUiBuilderLike) => never);

    // SAFETY: `forwarded` is a freshly copied `ElementBuilder` whose prototype
    // is `Html.Element.prototype` or `Html.VoidElement.prototype`.
    const baseProto = Object.getPrototypeOf(forwarded) as EffectUiBuilderLike;
    const derivedProto = getComponentPrototype(baseProto);
    // SAFETY: creates a builder inheriting `derivedProto` (which inherits
    // `baseProto`) with every own field copied from `forwarded`.
    const instance = Object.assign(
      Object.create(derivedProto),
      forwarded
    ) as EffectUiBuilderLike;
    Object.defineProperty(instance, slotKey, {
      value: {},
      enumerable: true,
      writable: true,
      configurable: true,
    });
    return instance;
  }

  if (isFunctionValue(target)) {
    return function animusWrappedView(...args: never[]): EffectUiBuilderLike {
      const built = target(...args);
      return attachAnimusBuilder(built);
    };
  }

  if (target === null || target === '') {
    // SAFETY: callers invoke `.asPart(tags?)` with an Effect UI builder.
    return function animusPartDecorator(
      element: EffectUiBuilderLike
    ): EffectUiBuilderLike {
      return attachAnimusBuilder(element);
    } as (...args: never[]) => EffectUiBuilderLike;
  }

  const tagName = target;
  function animusElementFactory(
    hostOrElement: EffectUiBuilderLike | TagHostRecord
  ): EffectUiBuilderLike {
    const base = isBuilderTarget(hostOrElement)
      ? hostOrElement
      : hostOrElement[tagName];
    if (!base) {
      throw new Error(
        `[@animus-ui/effect-ui] Missing HTML tag '${tagName}' on the supplied view helper.`
      );
    }
    return attachAnimusBuilder(base);
  }
  Object.defineProperty(animusElementFactory, ANIMUS_DEFAULT_TAG, {
    value: tagName,
    enumerable: false,
  });
  // SAFETY: callers invoke this through the narrower typed `EffectUiElement`
  // overload (either `h` carrying `[tagName]` or an existing builder).
  return animusElementFactory as (...args: never[]) => EffectUiBuilderLike;
}

export interface ComposedFamilyRuntimeOptions<Vars = undefined> {
  readonly name?: string;
  readonly vars?: Vars;
}

/**
 * Runtime factory for `compose()` families targeting Effect UI.
 *
 * Shared variants propagate through Animus's CSS descendant cascade, so the
 * family needs no React wrappers or context — each slot stays a direct Effect
 * UI element factory. When `options.vars` is provided, it is attached as `$vars`.
 */
export function createComposedFamily<
  Slots extends Readonly<Record<string, (...args: never[]) => object>>,
  Vars = undefined,
>(
  slots: Slots,
  options?: string | ComposedFamilyRuntimeOptions<Vars>
): Slots & (Vars extends undefined ? {} : { readonly $vars: Vars }) {
  // SAFETY: verified plain object options carrying optional `vars`.
  const vars =
    options !== undefined &&
    Object.prototype.toString.call(options) === '[object Object]'
      ? (options as ComposedFamilyRuntimeOptions<Vars>).vars
      : undefined;
  const family = vars !== undefined ? { ...slots, $vars: vars } : { ...slots };
  // SAFETY: runtime attaches `$vars` whenever `options.vars` is supplied.
  return Object.freeze(family) as Slots &
    (Vars extends undefined ? {} : { readonly $vars: Vars });
}
