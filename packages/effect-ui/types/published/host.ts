import type { EffectUiBuilderLike } from '@animus-ui/effect-ui';

export interface MockElement<
  Msg,
  R,
  Tag extends string = string,
> extends EffectUiBuilderLike {
  readonly _msg?: Msg;
  readonly _r?: R;
  readonly '~Tag'?: Tag | undefined;
  attr(name: string, value: string | undefined): this;
  class(value: string): this;
  children(text: string): this;
  forward(
    place: (node: MockElement<Msg, R, Tag>) => never
  ): MockElement<Msg, R, Tag>;
}

export interface MockTags<Msg, R> {
  readonly div: MockElement<Msg, R, 'div'>;
  readonly h2: MockElement<Msg, R, 'h2'>;
  readonly a: MockElement<Msg, R, 'a'>;
  readonly button: MockElement<Msg, R, 'button'>;
}
