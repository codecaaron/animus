'use client';

import {
  createContext,
  createElement,
  type ForwardRefExoticComponent,
  forwardRef,
  useContext,
} from 'react';

import { assertRootSlot } from '@animus-ui/core/runtime';

import type {
  AnyBrandedComponent,
  ComposedFamily,
  SharedConfig,
} from './types/component';

declare const __ANIMUS_DEV__: boolean | undefined;

function devFallback(): boolean {
  try {
    if (typeof process !== 'undefined' && typeof process.env === 'undefined') {
      return true;
    }
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

export function composeWithContext<
  Slots extends { Root: AnyBrandedComponent } & Record<
    string,
    AnyBrandedComponent
  >,
  const Shared extends SharedConfig<Slots>,
>(
  slots: Slots,
  options: { shared: Shared; name?: string; requireRoot?: boolean }
): ComposedFamily<Slots> {
  assertRootSlot(slots, 'composeWithContext');
  return contextFamily(slots, {
    name: options.name ?? 'Composed',
    sharedKeys: Object.keys(options.shared),
    requireRoot: options.requireRoot === true,
  }) as ComposedFamily<Slots>;
}

export function createComposedFamilyWithContext(
  slots: Record<string, ForwardRefExoticComponent<any>>,
  config: { name: string; sharedKeys: string[]; requireRoot?: boolean }
): Record<string, ForwardRefExoticComponent<any>> {
  assertRootSlot(slots, 'createComposedFamilyWithContext');
  return contextFamily(slots, {
    ...config,
    requireRoot: config.requireRoot === true,
  });
}

const NO_ROOT: Readonly<Record<string, unknown>> = Object.freeze({});

function contextFamily(
  slots: Record<string, unknown>,
  config: { name: string; sharedKeys: string[]; requireRoot: boolean }
): Record<string, ForwardRefExoticComponent<any>> {
  const { name: familyName, requireRoot } = config;
  const sharedKeySet = new Set(config.sharedKeys);
  const FamilyCtx = createContext<Readonly<Record<string, unknown>>>(NO_ROOT);
  const result: Record<string, ForwardRefExoticComponent<any>> = {};

  for (const [name, SourceComponent] of Object.entries(slots)) {
    const Source = SourceComponent as ForwardRefExoticComponent<any>;
    let Wrapper: ForwardRefExoticComponent<any>;

    if (name === 'Root') {
      const rootDefaults = (
        SourceComponent as {
          variantDefaults?: Readonly<Record<string, string>>;
        }
      ).variantDefaults;
      Wrapper = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
        const shared: Record<string, unknown> = {};
        for (const key of sharedKeySet) {
          const value = props[key] ?? rootDefaults?.[key];
          if (value != null) shared[key] = value;
        }
        return createElement(
          FamilyCtx.Provider,
          { value: shared },
          createElement(Source, { ...props, ref })
        );
      });
    } else {
      const member = `${familyName}.${name}`;
      Wrapper = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
        const inherited = useContext(FamilyCtx);
        if (
          requireRoot &&
          inherited === NO_ROOT &&
          (typeof __ANIMUS_DEV__ === 'boolean' ? __ANIMUS_DEV__ : devFallback())
        ) {
          throw new Error(
            `<${member}> must be inside <${familyName}.Root>: ${familyName} is composed with requireRoot, so each member reads its shared props from the Root above it.`
          );
        }
        const merged: Record<string, unknown> = { ...inherited, ...props };
        for (const key of sharedKeySet) {
          if (props[key] == null && key in inherited)
            merged[key] = inherited[key];
        }
        // oxlint-disable-next-line react/refs
        return createElement(Source, { ...merged, ref });
      });
    }

    Wrapper.displayName = `${familyName}.${name}`;
    result[name] = Wrapper;
  }

  return result;
}
