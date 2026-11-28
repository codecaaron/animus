import { type RegistryBrand, type SystemProp } from '@animus-ui/core';
import {
  type CONDS_BRAND,
  type SELS_BRAND,
  type VOCABULARY_BRAND,
} from '@animus-ui/core/binding';

import type { SystemBundle } from './SystemBuilder';

interface BuiltBundle {
  readonly system: RegistryBrand<string, string> & {
    readonly propRegistry: unknown;
    readonly groupRegistry: unknown;
  };
  seal(): { readonly [VOCABULARY_BRAND]?: [string] };
}

export type PropsOf<Bundle extends BuiltBundle> =
  Bundle['system']['propRegistry'];

export type GroupsOf<Bundle extends BuiltBundle> =
  Bundle['system']['groupRegistry'];

export type SealedBundle<
  Bundle extends BuiltBundle,
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
> = SystemBundle<
  PropReg,
  GroupReg,
  Bundle['system'][typeof CONDS_BRAND] & string,
  Bundle['system'][typeof SELS_BRAND] & string,
  NonNullable<ReturnType<Bundle['seal']>[typeof VOCABULARY_BRAND]>[0] & string
>;
