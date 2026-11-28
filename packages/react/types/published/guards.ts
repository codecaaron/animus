export type IsAny<T> = 0 extends 1 & T ? true : false;
export type Equal<A, B> =
  IsAny<A> extends true
    ? IsAny<B>
    : IsAny<B> extends true
      ? false
      : [A] extends [B]
        ? [B] extends [A]
          ? true
          : false
        : false;
export type Assert<T extends true> = T;
export type IsNever<T> = [T] extends [never] ? true : false;
export type IsOpenString<T> = string extends T ? true : false;
export type RequiredKeys<T> = {
  [K in keyof T]-?: {} extends Pick<T, K> ? never : K;
}[keyof T];

// @ts-expect-error
export type _EqualTellsUnionFromString = Assert<Equal<'a' | 'b', string>>;
// @ts-expect-error
export type _EqualTellsAnyFromUnknown = Assert<Equal<any, unknown>>;
// @ts-expect-error
export type _EqualTellsAnyFromUnion = Assert<Equal<'a' | 'b', any>>;
// @ts-expect-error
export type _EqualTellsNeverFromUndefined = Assert<Equal<never, undefined>>;
// @ts-expect-error
export type _IsAnyRejectsUnknown = Assert<IsAny<unknown>>;
// @ts-expect-error
export type _IsNeverRejectsUndefined = Assert<IsNever<undefined>>;
// @ts-expect-error
export type _IsOpenStringRejectsUnion = Assert<IsOpenString<'a' | 'b'>>;
export type _GuardsHold = [
  Assert<Equal<'a' | 'b', 'b' | 'a'>>,
  Assert<Equal<any, any>>,
  Assert<IsAny<any>>,
  Assert<IsNever<never>>,
  Assert<IsOpenString<string>>,
  Assert<Equal<RequiredKeys<{ a: 1; b?: 2; c: 3 | undefined }>, 'a' | 'c'>>,
];
