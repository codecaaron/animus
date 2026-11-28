import { migrateLegacyModeKey } from '@animus-ui/core/appearance';

const SHOWCASE_LEGACY_KEY = 'animus-color-mode';

export function migrateShowcaseLegacyKey(
  declaredModes: readonly string[]
): string | null {
  return migrateLegacyModeKey(SHOWCASE_LEGACY_KEY, declaredModes);
}
