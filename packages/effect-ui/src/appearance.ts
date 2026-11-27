import {
  type AppearanceStorageOptions,
  persistColorMode,
  SYSTEM_MODE,
} from '@animus-ui/core/appearance';
import {
  type ColorModeController,
  type ColorModeControllerOptions,
  createColorModeController,
} from '@animus-ui/core/appearance/controller';

export {
  type AppearanceStorageOptions,
  type ColorModeController,
  type ColorModeControllerOptions,
  createColorModeController,
  persistColorMode,
  SYSTEM_MODE,
};

/**
 * Minimal push-stream sink matching Effect's `Stream.callback` / `Queue.offer`
 * emission pattern so Effect UI subscriptions can bridge color-mode changes
 * without forcing a hard dependency on a specific `effect` version.
 */
export interface ColorModeSubscriber<Message> {
  readonly onMode: (mode: string) => Message;
  readonly emit: (message: Message) => void;
}

/**
 * Connects a `ColorModeController` to an Effect UI subscription sink. Emits
 * the current mode immediately when `emitInitial` is true (default), then
 * emits every subsequent change. Returns the unsubscribe teardown.
 */
export function observeColorMode<Message>(
  controller: ColorModeController,
  subscriber: ColorModeSubscriber<Message>,
  options?: { readonly emitInitial?: boolean | undefined }
): () => void {
  if (options?.emitInitial !== false) {
    subscriber.emit(subscriber.onMode(controller.get()));
  }
  return controller.subscribe((mode) => {
    subscriber.emit(subscriber.onMode(mode));
  });
}
