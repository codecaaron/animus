declare const ASSET_REF_BRAND: unique symbol;

export type AssetRef = string & { readonly [ASSET_REF_BRAND]: true };

export const ASSET_PLACEHOLDER_PREFIX = 'animus-asset:';

export function asset(specifier: string): AssetRef {
  return (ASSET_PLACEHOLDER_PREFIX + specifier) as AssetRef;
}
