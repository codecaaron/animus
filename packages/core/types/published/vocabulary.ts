import { bundle } from './kit';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type {
  GlobalStyleBlock,
  KeyframeRef,
  PositionTryRef,
  ViewTransitionRef,
  VocabularyOf,
} from '@animus-ui/core';

const motion = bundle.createKeyframes({
  fade: { from: { opacity: 0 }, to: { opacity: 1, p: 4 } },
});
const anchors = bundle.createPositionTry({
  flip: { positionArea: 'top', marginBottom: '4px' },
});
const transitions = bundle.createViewTransitions({
  card: { old: { opacity: 0 }, new: { opacity: 1 } },
});
const reset = bundle.createGlobalStyles(
  { body: { margin: 0 } },
  { unlayered: true }
);
const fonts = bundle.createGlobalStyles([
  { family: 'Inter', src: [{ url: './inter.woff2', format: 'woff2' }] },
]);

const registered = bundle
  .registerKeyframes({ motion })
  .registerPositionTry({ anchors })
  .registerViewTransitions({ transitions })
  .registerGlobalStyles({ reset });
const sealed = registered.seal();

export type _Vocabulary = [
  Assert<Equal<typeof motion.fade, KeyframeRef<'fade'>>>,
  Assert<Equal<typeof anchors.flip, PositionTryRef<'flip'>>>,
  Assert<Equal<typeof transitions.card, ViewTransitionRef<'card'>>>,
  Assert<Equal<typeof reset, GlobalStyleBlock>>,
  Assert<Equal<typeof fonts, GlobalStyleBlock>>,
  Assert<
    Equal<
      VocabularyOf<typeof sealed>,
      'motion' | 'anchors' | 'transitions' | 'reset'
    >
  >,
];

export const referenced = sealed.styles({
  animationName: motion.fade,
  positionTryFallbacks: anchors.flip,
  viewTransitionClass: transitions.card,
});

// @ts-expect-error
export const unknownFrame = motion.slide;
// @ts-expect-error
export const refAsWidth = sealed.styles({ width: motion.fade });
// @ts-expect-error
export const tryAsAnimation = sealed.styles({ animationName: anchors.flip });
export const frameKey = bundle.createKeyframes({
  // @ts-expect-error
  fade: { from: { opacty: 0 } },
});
export const tryDescriptor = bundle.createPositionTry({
  // @ts-expect-error
  flip: { color: 'red' },
});
export const transitionSlot = bundle.createViewTransitions({
  // @ts-expect-error
  card: { before: { opacity: 0 } },
});
export const transitionKey = bundle.createViewTransitions({
  // @ts-expect-error
  card: { old: { opacty: 0 } },
});
export const fontSource = bundle.createGlobalStyles([
  // @ts-expect-error
  { family: 'Inter', src: [{ url: './a.woff2', local: 'Inter' }] },
]);
// @ts-expect-error
export const fontFamily = bundle.createGlobalStyles([{ src: [] }]);
// @ts-expect-error
export const twice = registered.registerKeyframes({ motion });
// @ts-expect-error
export const wrongKind = bundle.registerKeyframes({ anchors });
declare const open: Record<string, typeof motion>;
// @ts-expect-error
export const indexSignature = bundle.registerKeyframes(open);
