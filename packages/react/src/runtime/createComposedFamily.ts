import {
  createElement,
  type ForwardRefExoticComponent,
  forwardRef,
  type ReactNode,
} from 'react';

import { assertRootSlot } from '@animus-ui/core/runtime';

interface ComposedFamilyConfig {
  name: string;
}

export function createComposedFamily(
  slots: Record<string, ForwardRefExoticComponent<any>>,
  config: ComposedFamilyConfig
): Record<string, ForwardRefExoticComponent<any>> {
  assertRootSlot(slots, 'createComposedFamily');
  const { name } = config;
  const result: Record<string, ForwardRefExoticComponent<any>> = {};

  for (const [slotName, SourceComponent] of Object.entries(slots)) {
    const Wrapper = forwardRef<unknown, Record<string, unknown>>((props, ref) =>
      createElement(
        SourceComponent,
        { ...props, ref },
        props.children as ReactNode
      )
    );
    Wrapper.displayName = `${name}.${slotName}`;
    result[slotName] = Wrapper;
  }

  return result;
}
