import type {
  ForwardedRef,
  ReactElement,
  ReactNode,
  Ref,
  RefCallback,
} from 'react';
import { Children, cloneElement, createElement, forwardRef } from 'react';

import {
  reportUncompiledRender,
  resolveClasses,
  resolveConfig,
  type ClassResolverConfig,
  type DynamicPropConfig,
  type SystemPropMap,
} from '@animus-ui/core/runtime';

import { IS_DEV } from './is-dev';

import type { ContractRuleEntry } from '@animus-ui/core';

declare const __ANIMUS_DEV__: boolean | undefined;

interface ComponentConfig extends ClassResolverConfig {
  forward?: true | readonly string[];
  contracts?: readonly ContractRuleEntry[];
}

type ElementType = string | React.ComponentType<any>;

type Transform = NonNullable<DynamicPropConfig[string]['transform']>;

type AnimusComponent = ReturnType<typeof forwardRef> & {
  extend: () => never;
  variantDefaults: Readonly<Record<string, string>>;
  customTransforms: Readonly<Record<string, Transform>>;
};

function setRef<T>(
  ref: Ref<T> | undefined,
  value: T | null
): (() => void) | undefined {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : undefined;
  }
  if (ref) (ref as React.MutableRefObject<T | null>).current = value;
  return undefined;
}

function mergeRefs<T>(parent: Ref<T>, child: Ref<T>): RefCallback<T> {
  return (node) => {
    const refs = [parent, child];
    const cleanups = refs.map((ref) => setRef(ref, node));
    if (!cleanups.some(Boolean)) return;
    return () => {
      refs.forEach((ref, index) => {
        const cleanup = cleanups[index];
        if (cleanup) cleanup();
        else setRef(ref, null);
      });
    };
  };
}

const mergedRefs = new WeakMap<object, WeakMap<object, RefCallback<any>>>();

function composeRefs<T>(
  parent: Ref<T> | undefined,
  child: Ref<T> | undefined
): Ref<T> | undefined {
  if (!parent) return child;
  if (!child) return parent;
  let byChild = mergedRefs.get(parent);
  if (!byChild) {
    byChild = new WeakMap();
    mergedRefs.set(parent, byChild);
  }
  let merged = byChild.get(child);
  if (!merged) {
    merged = mergeRefs(parent, child);
    byChild.set(child, merged);
  }
  return merged;
}

function forwardProps(
  props: Record<string, any>,
  filterProps: Set<string>,
  domProps: Record<string, any>
): void {
  for (const [key, value] of Object.entries(props)) {
    if (key === 'className') continue;
    const isPassthrough = key.startsWith('data-') || key.startsWith('aria-');
    if (!isPassthrough && filterProps.has(key)) continue;
    domProps[key] = value;
  }
}

function childRefOf(
  child: ReactElement<Record<string, any>> & { ref?: Ref<unknown> }
): Ref<unknown> | undefined {
  const propRef = Object.getOwnPropertyDescriptor(child.props, 'ref');
  if (propRef && !propRef.get) return propRef.value;
  return child.ref;
}

function renderSlot(
  children: ReactNode,
  props: Record<string, any>,
  ref: Ref<any> | undefined,
  variables?: Record<string, string>
): ReactElement {
  const child = Children.only(children) as ReactElement<Record<string, any>>;
  const {
    asChild: _asChild,
    children: _children,
    className,
    ref: propRef,
    style,
    ...slotProps
  } = props;

  const mergedClassName = [className, child.props.className]
    .filter(Boolean)
    .join(' ');

  const mergedStyle =
    variables || style || child.props.style
      ? { ...style, ...child.props.style, ...variables }
      : undefined;

  return cloneElement(child, {
    ...slotProps,
    ...child.props,
    ref: composeRefs(ref ?? propRef, childRefOf(child)),
    className: mergedClassName,
    ...(mergedStyle ? { style: mergedStyle } : {}),
  });
}

export function renderAsChild(
  children: ReactNode,
  props: object,
  ref?: Ref<any>
): ReactElement {
  return renderSlot(children, props as Record<string, any>, ref);
}

function matchesExpected(
  actual: unknown,
  expected: string | boolean | readonly (string | boolean)[]
): boolean {
  if (typeof actual !== 'string' && typeof actual !== 'boolean') return false;
  const value = String(actual);
  return typeof expected === 'object'
    ? expected.some((option) => String(option) === value)
    : String(expected) === value;
}

function contractAttrs(
  contracts: readonly ContractRuleEntry[],
  target: unknown,
  props: Record<string, any>,
  variantDefaults: Readonly<Record<string, string>>
): Record<string, string> | undefined {
  let attrs: Record<string, string> | undefined;
  for (const rule of contracts) {
    if (!rule.attrs) continue;
    if (rule.whenTag !== undefined) {
      if (typeof target !== 'string') continue;
      if (!matchesExpected(target, rule.whenTag)) continue;
    }
    let matched = true;
    for (const [key, expected] of Object.entries(rule.when ?? {})) {
      if (expected === undefined) continue;
      if (!matchesExpected(props[key] ?? variantDefaults[key], expected)) {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    for (const [name, value] of Object.entries(rule.attrs)) {
      if (props[name] === undefined) {
        attrs ??= {};
        attrs[name] ??= value;
      }
    }
  }
  return attrs;
}

function joinClassNames(classes: string, className: unknown): string {
  return className ? `${classes} ${className}` : classes;
}

function renderElement(
  element: ElementType,
  filterProps: Set<string>,
  props: Record<string, any>,
  ref: ForwardedRef<any>,
  classes: string[],
  dynamicStyle: Record<string, string> | undefined,
  forwardedDefaults: ReadonlyArray<[string, string | boolean]>,
  contracts: readonly ContractRuleEntry[] | undefined,
  variantDefaults: Readonly<Record<string, string>>
): ReactElement {
  const ownsElement = typeof element === 'string';
  const target = ownsElement ? props.as || element : element;
  const { className, style } = props;
  const attrs =
    contracts && contractAttrs(contracts, target, props, variantDefaults);
  const ownClassName = classes.join(' ');

  const domProps: Record<string, any> = {
    ref,
    className:
      !ownsElement && typeof className === 'function'
        ? (state: unknown) => joinClassNames(ownClassName, className(state))
        : joinClassNames(ownClassName, className),
  };
  forwardProps(props, filterProps, domProps);
  for (const [name, value] of forwardedDefaults) domProps[name] ??= value;
  if (attrs) Object.assign(domProps, attrs);

  if (dynamicStyle && !ownsElement && typeof style === 'function') {
    domProps.style = (state: unknown) => ({ ...style(state), ...dynamicStyle });
  } else if (dynamicStyle) {
    domProps.style = style ? { ...style, ...dynamicStyle } : dynamicStyle;
  }

  return createElement(target as any, domProps);
}

export function createComponent(
  element: ElementType,
  className: string,
  componentConfig: ComponentConfig,
  systemPropMap?: SystemPropMap,
  dynamicPropConfig?: DynamicPropConfig
): AnimusComponent {
  const config = resolveConfig(className, componentConfig);
  const variantProps = config.variants ? Object.keys(config.variants) : [];
  const stateProps = config.states || [];
  const systemPropNames = config.systemPropNames || [];
  const ownsPolymorphism = typeof element === 'string';
  const forward = ownsPolymorphism ? undefined : componentConfig.forward;
  const forwarded = (name: string) =>
    forward === true || (forward?.includes(name) ?? false);
  const filterProps = new Set([
    ...(ownsPolymorphism ? ['as', 'asChild'] : []),
    ...variantProps.filter((name) => !forwarded(name)),
    ...stateProps.filter((name) => !forwarded(name)),
    ...systemPropNames,
  ]);
  const variantDefaults: Record<string, string> = {};
  for (const [prop, vc] of Object.entries(config.variants ?? {})) {
    if (vc.default != null) variantDefaults[prop] = vc.default;
  }
  const forwardedDefaults: [string, string | boolean][] = [
    ...Object.entries(variantDefaults),
    ...stateProps.map((name): [string, boolean] => [name, false]),
  ].filter(([name]) => forwarded(name));
  const contracts = componentConfig.contracts?.some((rule) => rule.attrs)
    ? componentConfig.contracts
    : undefined;

  const Component = forwardRef(
    (props: Record<string, any>, ref: ForwardedRef<any>) => {
      if (typeof __ANIMUS_DEV__ === 'boolean' ? __ANIMUS_DEV__ : IS_DEV) {
        reportUncompiledRender(
          config.uncompiled,
          Component.displayName || undefined
        );
      }
      const { classes, dynamicStyle } = resolveClasses(
        className,
        props,
        config,
        systemPropMap,
        dynamicPropConfig
      );

      if (props.asChild && ownsPolymorphism) {
        const slotProps: Record<string, any> = {
          className: joinClassNames(classes.join(' '), props.className),
        };
        forwardProps(props, filterProps, slotProps);
        if (contracts) {
          Object.assign(
            slotProps,
            contractAttrs(contracts, undefined, props, variantDefaults)
          );
        }
        return renderSlot(props.children, slotProps, ref, dynamicStyle);
      }
      return renderElement(
        element,
        filterProps,
        props,
        ref,
        classes,
        dynamicStyle,
        forwardedDefaults,
        contracts,
        variantDefaults
      );
    }
  );

  Component.displayName = className;

  const customTransforms: Record<string, Transform> = {};
  for (const [prop, dc] of Object.entries(config.customDynamicConfig ?? {})) {
    if (dc.transform) customTransforms[prop] = dc.transform;
  }

  return Object.assign(Component, {
    variantDefaults: Object.freeze(variantDefaults) as Readonly<
      Record<string, string>
    >,
    customTransforms: Object.freeze(customTransforms),
    extend: (): never => {
      throw new Error(
        `Cannot extend extracted component "${className}" at runtime. ` +
          `Extensions must be authored in source code using the builder API ` +
          `(e.g. import the original component and call .extend() there) ` +
          `so the extraction pipeline can resolve them at build time.`
      );
    },
  }) as any;
}
