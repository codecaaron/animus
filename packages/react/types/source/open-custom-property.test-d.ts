import { ds } from './test-system';

import type { PropertyTypes } from '@animus-ui/core';

type Assert<T extends true> = T;

type Exact<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;

type OpenCustomPropertyValue = (string & {}) | number | undefined;

type _DeclaredNameIsOpen = Assert<
  Exact<PropertyTypes['--current-bg'], OpenCustomPropertyValue>
>;
type _UndeclaredNameIsOpen = Assert<
  Exact<PropertyTypes['--never-declared'], OpenCustomPropertyValue>
>;
type _ExactRejectsANarrowerValue = Assert<
  Exact<'red' | undefined, OpenCustomPropertyValue> extends false ? true : false
>;
type _ExactRejectsAny = Assert<
  Exact<any, OpenCustomPropertyValue> extends false ? true : false
>;

export const DeclaredWrites = ds
  .styles({
    '--current-bg': 'not a color',
    _hover: { '--current-bg': 42 },
  })
  .asElement('div');

export const UndeclaredWrites = ds
  .styles({
    '--never-declared': '1px solid',
    _hover: { _focus: { '--never-declared': 0 } },
  })
  .asElement('div');
