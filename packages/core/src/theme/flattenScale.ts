import { isObject } from './utils';

export type FindPath<T, K extends keyof T, D extends string = '.'> = K extends
  | string
  | number
  ? T[K] extends Record<string | number, any>
    ? T[K] extends ArrayLike<any>
      ? K | `${K}${D}${FindPath<T[K], Exclude<keyof T[K], keyof any[]>, D>}`
      : K | `${K}${D}${FindPath<T[K], keyof T[K], D>}`
    : K
  : never;

export type Path<T, D extends string = '.'> = FindPath<T, keyof T, D> | keyof T;

type PathKey<T, K extends string> = K extends keyof T
  ? K
  : K extends `${infer N extends number}`
    ? Extract<N, keyof T>
    : never;

type PathValueOf<T, P, D extends string> = P extends keyof T
  ? T[P]
  : P extends string
    ? [PathKey<T, P>] extends [never]
      ? P extends `${infer K}${D}${infer Rest}`
        ? [PathKey<T, K>] extends [never]
          ? never
          : PathValueOf<T[PathKey<T, K>], Rest, D>
        : never
      : T[PathKey<T, P>]
    : never;

export type PathValue<
  T,
  P extends Path<T, D>,
  D extends string = '.',
> = PathValueOf<T, P, D>;

export type PathToLiteral<
  T,
  K extends Path<T, D>,
  D extends string = '.',
  Base extends string = '_',
> =
  PathValue<T, K, D> extends string | number
    ? K extends string | number
      ? K extends `${infer BasePath}${D}${Base}`
        ? BasePath
        : K
      : never
    : never;

export type LiteralPaths<
  T extends Record<string | number, any>,
  D extends string = '.',
  Base extends string = '_',
> = {
  [K in Path<T, D> as PathToLiteral<T, K, D, Base>]: PathValue<T, K, D>;
};

export function flattenScale<
  T extends Record<string | number, unknown>,
  P extends string,
>(object: T, path?: P): LiteralPaths<T, '-', '_'> {
  return Object.keys(object).reduce(
    (carry, key) => {
      const nextKey = path ? `${path}${key === '_' ? '' : `-${key}`}` : key;
      const current = object[key];
      if (isObject(current)) {
        return {
          ...carry,
          ...flattenScale(current as Record<string | number, unknown>, nextKey),
        };
      }
      return {
        ...carry,
        [nextKey]: object[key],
      };
    },
    {} as LiteralPaths<T, '-', '_'>
  );
}
