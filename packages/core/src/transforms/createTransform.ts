import type { AbstractProps } from '../types/props';

export type TransformFn = (
  value: string | number,
  property?: string,
  props?: AbstractProps
) => string | number;

export type NamedTransform = TransformFn & {
  transformName: string;
  transformSource?: string;
};

const AUTHORED_CALLABLE: unique symbol = Symbol.for(
  'animus.transform.authored'
);

type LinkedCallable = TransformFn & { [AUTHORED_CALLABLE]?: TransformFn };

export function linkAuthoredCallable(
  wrapper: TransformFn,
  source: TransformFn
): void {
  Object.defineProperty(wrapper, AUTHORED_CALLABLE, {
    value: (source as LinkedCallable)[AUTHORED_CALLABLE] ?? source,
  });
}

export function createTransform(name: string, fn: TransformFn): NamedTransform {
  const wrapper: TransformFn = (value, property, props) =>
    fn(value, property, props);
  Object.defineProperty(wrapper, 'name', { value: name });
  linkAuthoredCallable(wrapper, fn);
  const inherited = (fn as Partial<NamedTransform>).transformSource;
  return Object.assign(wrapper, {
    transformName: name,
    transformSource: inherited ?? fn.toString(),
  }) as NamedTransform;
}

export function areTransformsEqual(
  a: TransformFn | undefined,
  b: TransformFn | undefined
): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  const aNamed = a as Partial<NamedTransform>;
  const bNamed = b as Partial<NamedTransform>;
  const aName = aNamed.transformName;
  const bName = bNamed.transformName;
  if (aName !== undefined && bName !== undefined) {
    return (
      aName === bName &&
      aNamed.transformSource !== undefined &&
      aNamed.transformSource === bNamed.transformSource
    );
  }
  if (aName === undefined && bName === undefined) {
    return a.toString() === b.toString();
  }
  return false;
}
