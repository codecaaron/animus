import { createSystem } from '@animus-ui/react';
import { ViewTransition } from '@animus-ui/react/view-transition';

import type { Assert, Equal } from './guards';
import type { ViewTransitionRef } from '@animus-ui/react';
import type {
  ViewTransitionClassName,
  ViewTransitionProps,
} from '@animus-ui/react/view-transition';

const bundle = createSystem().build();
const transitions = bundle.createViewTransitions({
  slide: { old: { opacity: 0 } },
});
const motion = bundle.createKeyframes({ fade: { to: { opacity: 1 } } });

export type _ClassName = Assert<
  Equal<
    ViewTransitionClassName,
    ViewTransitionRef<string> | 'auto' | 'none' | (string & {})
  >
>;
export type _ClassProps = Assert<
  Equal<
    Extract<
      keyof ViewTransitionProps,
      'enter' | 'exit' | 'update' | 'share' | 'default'
    >,
    'enter' | 'exit' | 'update' | 'share' | 'default'
  >
>;

export const refs = (
  <ViewTransition
    enter={transitions.slide}
    exit="slide-out"
    update="none"
    share={{ 'navigation-back': transitions.slide, default: 'auto' }}
    default={transitions.slide}
  >
    <div />
  </ViewTransition>
);

export const keyframeRef = (
  // @ts-expect-error
  <ViewTransition enter={motion.fade}>
    <div />
  </ViewTransition>
);

export const numberInTypeMap = (
  // @ts-expect-error
  <ViewTransition exit={{ default: 1 }}>
    <div />
  </ViewTransition>
);

export const unprefixedSelector = createSystem().addSelectors({
  _peerFocus: '.peer:focus ~ &',
  // @ts-expect-error
  peerHover: '.peer:hover ~ &',
});
