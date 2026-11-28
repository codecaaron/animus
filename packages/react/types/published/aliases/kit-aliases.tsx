import { ds } from './kit';

import type { Published } from './kit';
import type { Conditions, Selectors } from '@animus-ui/react';

type IsExact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type EmptyRegistryPublishesNothing = Assert<
  IsExact<Published, [never, '_busy']>
>;
export type NoConditionKeys = Assert<IsExact<keyof Conditions, never>>;
export type SelectorKeys = Assert<IsExact<keyof Selectors, '_busy'>>;

ds.styles({ _busy: { color: 'ink' } });
ds.styles({ _hover: { color: 'ink' } });
ds.styles({ _motionReduce: { p: 'sm' } });
// @ts-expect-error
ds.styles({ _hovre: { color: 'ink' } });
// @ts-expect-error
ds.styles({ _busy: { _hovre: { color: 'ink' } } });
