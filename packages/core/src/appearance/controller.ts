import { SYSTEM_MODE, persistColorMode } from './index.js';

import type { AppearanceStorageOptions } from './index.js';

const DEFAULT_STORAGE_KEY = 'animus:appearance';
const SHARED_LEGACY_KEY = 'color-mode';
const MODE_ATTRIBUTE = 'data-color-mode';
const RECORD_VERSION = 1;

export interface ColorModeControllerOptions {
  modes: readonly string[];
  initial?: string;
  storage?: boolean | AppearanceStorageOptions;
}

export interface ColorModeController {
  get(): string;
  getDefault(): string;
  set(mode: string): void;
  subscribe(listener: (mode: string) => void): () => void;
}

interface MinimalStorage {
  getItem(key: string): string | null;
}

interface StoredRecord {
  v?: number;
  mode?: string;
}

function storedSetting(
  storageKey: string,
  modes: readonly string[]
): string | null {
  const storage = (globalThis as { localStorage?: MinimalStorage })
    .localStorage;
  const read = (key: string): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const declared = (mode: string | null | undefined): mode is string =>
    modes.some((name) => name === mode);
  const raw = read(storageKey);
  if (raw === null || raw === '') {
    const legacy = read(SHARED_LEGACY_KEY);
    return declared(legacy) ? legacy : null;
  }
  let record: StoredRecord | null;
  try {
    record = JSON.parse(raw) as StoredRecord | null;
  } catch {
    return null;
  }
  return record?.v === RECORD_VERSION && declared(record.mode)
    ? record.mode
    : SYSTEM_MODE;
}

export function createColorModeController(
  options: ColorModeControllerOptions
): ColorModeController {
  const { modes, storage } = options;
  const valid = (mode: string): boolean =>
    mode === SYSTEM_MODE || modes.includes(mode);
  const fallback = options.initial ?? SYSTEM_MODE;
  if (!valid(fallback)) {
    throw new Error(
      `colorMode: initial '${fallback}' is neither a declared mode nor '${SYSTEM_MODE}'.`
    );
  }
  const storageOptions =
    storage === undefined || storage === false
      ? null
      : storage === true
        ? {}
        : storage;
  if (storageOptions?.storageKey === '') {
    throw new Error('colorMode: storageKey must be a non-empty string.');
  }
  let current =
    (storageOptions &&
      storedSetting(storageOptions.storageKey ?? DEFAULT_STORAGE_KEY, modes)) ??
    fallback;
  const listeners = new Set<(mode: string) => void>();

  return {
    get: () => current,
    getDefault: () => fallback,
    set(mode) {
      if (!valid(mode)) {
        throw new Error(
          `colorMode: '${mode}' is neither a declared mode nor '${SYSTEM_MODE}'.`
        );
      }
      const root = (globalThis as { document?: Document }).document
        ?.documentElement;
      if (mode === SYSTEM_MODE) root?.removeAttribute(MODE_ATTRIBUTE);
      else root?.setAttribute(MODE_ATTRIBUTE, mode);
      if (storageOptions) persistColorMode(mode, storageOptions);
      if (mode === current) return;
      current = mode;
      for (const listener of [...listeners]) listener(mode);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
