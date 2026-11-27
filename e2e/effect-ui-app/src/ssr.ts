import { HtmlServer } from '@effect/ui/html';
import { Effect } from 'effect';

import { App } from './App';
import { Card } from './components';

export const cardVarsName = Card.$vars.pad.name;

export async function renderCanaryHtml(): Promise<string> {
  const { html } = await Effect.runPromise(
    HtmlServer.renderToHtml(App, { gap: '14px', compact: false })
  );
  return html;
}
