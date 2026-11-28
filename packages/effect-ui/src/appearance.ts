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

export interface ColorModeSubscriber<Message> {
  readonly onMode: (mode: string) => Message;
  readonly emit: (message: Message) => void;
}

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
