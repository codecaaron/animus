import { BrowserHost } from '@effect/ui/html';
import { Effect, Layer } from 'effect';

import { App } from './App';

const target = document.getElementById('app');
if (target) {
  Effect.runFork(
    Layer.launch(
      BrowserHost.mount(App, { gap: '14px', compact: false }, target)
    )
  );
}
