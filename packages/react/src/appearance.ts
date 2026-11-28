import { useSyncExternalStore } from 'react';

import type { ColorModeController } from '@animus-ui/core/appearance/controller';

export function useColorMode(
  controller: ColorModeController
): [mode: string, setMode: (mode: string) => void] {
  const mode = useSyncExternalStore(
    controller.subscribe,
    controller.get,
    controller.getDefault
  );
  return [mode, controller.set];
}
