import {
  layergateMissing,
  layergateOptions,
  withVendorLayer,
} from '@animus-ui/extract/pipeline';

import { VIRTUAL_CSS_ID } from './constants';

import type { AnimusQuarantineOptions } from '@animus-ui/extract/pipeline';
import type { LayergatePlugin } from '@animus-ui/layergate/vite';

export interface Quarantine {
  order: string[];
  plugin(): Promise<LayergatePlugin>;
}

export function quarantinePlugin(
  options: AnimusQuarantineOptions,
  layers: readonly string[] | undefined
): Quarantine {
  const order = withVendorLayer(layers);
  let plugin: Promise<LayergatePlugin> | undefined;
  return { order, plugin: () => (plugin ??= load(options, order)) };
}

async function load(
  options: AnimusQuarantineOptions,
  order: string[]
): Promise<LayergatePlugin> {
  let layergate;
  try {
    ({ layergate } = await import('@animus-ui/layergate/vite'));
  } catch (cause) {
    throw layergateMissing('@animus-ui/vite-plugin', cause);
  }
  return layergate({
    ...layergateOptions(options, order),
    declaredBy: VIRTUAL_CSS_ID,
  });
}
