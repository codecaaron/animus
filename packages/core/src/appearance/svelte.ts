import type { ColorModeController } from './controller.js';

export interface ColorModeStore {
  subscribe(run: (mode: string) => void): () => void;
  set(mode: string): void;
}

export function colorModeStore(
  controller: ColorModeController
): ColorModeStore {
  return {
    subscribe(run) {
      run(controller.get());
      return controller.subscribe(run);
    },
    set: controller.set,
  };
}
