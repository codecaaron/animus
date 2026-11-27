import { UiSchema } from '@effect/ui';
import { Button } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import {
  ActionButton,
  Alert,
  Card,
  InteractiveLink,
  StatusRow,
  StoredBanner,
  StyledCollapsible,
} from './components';

export const AppMessage = UiSchema.TaggedEnum({
  ToggleCompact: {},
  SetOpen: { open: Schema.Boolean },
});

export const AppProps = Schema.Struct({
  gap: Schema.String,
  compact: Schema.Boolean,
});

export const App = Html.component({
  name: 'EffectUiCanaryApp',
  props: AppProps,
  model: Schema.Struct({
    compact: Schema.Boolean,
    open: Schema.Boolean,
    gap: Schema.String,
  }),
  message: AppMessage,
}).make({
  init: ($) => ({
    compact: $.props.compact,
    open: true,
    gap: $.props.gap,
  }),
  update: {
    ToggleCompact: ($) => $.evolve({ compact: !$.model.compact }),
    SetOpen: ($, msg) => $.evolve({ open: msg.open }),
  },
  view: (h, model) => {
    const storedBanner = StoredBanner(h).tone('info');
    return h.main(
      Alert(h)
        .intent('danger')
        .size(model.compact ? 'sm' : 'md')
        .dismissible()
        .p('md')
        .gap(model.gap)
        .attr('data-animus-probe', 'alert')
        .class('caller-extra')
        .children('System outage'),
      storedBanner
        .tone('warn')
        .elevated()
        .p('sm')
        .note(model.gap)
        .attr('data-animus-probe', 'stored-banner')
        .children('Stored builder survives'),
      Button(h, {
        element: ActionButton(h)
          .tone('primary')
          .attr('data-animus-probe', 'button'),
        props: { focusableWhenDisabled: true },
        onPress: AppMessage.ToggleCompact(),
      }).children(model.compact ? 'Expand' : 'Compact'),
      InteractiveLink(h.a)
        .emphasis('strong')
        .attr('href', '/status')
        .attr('data-animus-probe', 'link-part')
        .children('Status page'),
      Card.Root(h)
        .size('lg')
        .attr('data-animus-probe', 'card-root')
        .children(
          Card.Title(h)
            .attr('data-animus-probe', 'card-title')
            .children('Details'),
          h.ul(
            ['api', 'edge'].map((service) =>
              StatusRow(h)
                .level('ok')
                .attr('data-animus-probe', `status-${service}`)
                .children(service)
            )
          ),
          StyledCollapsible(h, {
            key: 'details',
            props: { open: model.open, keepMounted: 'css' },
            variants: { density: 'compact' },
            onEmit: (event) =>
              event._tag === 'Toggled'
                ? AppMessage.SetOpen({ open: event.open })
                : undefined,
            view: (collapsible) =>
              collapsible
                .root()
                .attr('data-animus-probe', 'disclosure-root')
                .children(
                  collapsible
                    .trigger()
                    .attr('data-animus-probe', 'trigger')
                    .children('Toggle details'),
                  collapsible
                    .panel()
                    ?.attr('data-animus-probe', 'panel')
                    .children('Cascade details body')
                ),
          })
        )
    );
  },
});
