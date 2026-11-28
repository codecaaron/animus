import { ANIMUS_LAYERS } from './assemble-stylesheet';

const VENDOR_LAYER = 'anm-vendor';

export interface AnimusQuarantineOptions {
  sheets?: string[];
  dependencies?: boolean | string[];
  optOut?: string[];
}

export function withVendorLayer(
  layers: readonly string[] | undefined
): string[] {
  const order = [...(layers ?? ANIMUS_LAYERS)];
  return order.includes(VENDOR_LAYER) ? order : [VENDOR_LAYER, ...order];
}

export function layergateOptions(
  options: AnimusQuarantineOptions,
  order: readonly string[]
) {
  return { ...options, layer: VENDOR_LAYER, order };
}

export function layergateMissing(host: string, cause: unknown): Error {
  return new Error(
    '[animus-extract] the `quarantine` option needs @animus-ui/layergate; ' +
      `install it next to ${host}`,
    { cause }
  );
}
