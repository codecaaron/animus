import { createElement, ViewTransition as ReactViewTransition } from 'react';
import type {
  ReactElement,
  ViewTransitionClass,
  ViewTransitionProps as ReactViewTransitionProps,
} from 'react';

import type { ViewTransitionRef } from '@animus-ui/core';

export type ViewTransitionClassName =
  | ViewTransitionRef<string>
  | 'auto'
  | 'none'
  | (string & {});

export interface ViewTransitionClassByType {
  readonly default: ViewTransitionClassName;
  readonly [type: string]: ViewTransitionClassName;
}

export type ViewTransitionClassValue =
  | ViewTransitionClassName
  | ViewTransitionClassByType;

const CLASS_PROPS = ['enter', 'exit', 'update', 'share', 'default'] as const;

type ClassProp = (typeof CLASS_PROPS)[number];

export interface ViewTransitionProps extends Omit<
  ReactViewTransitionProps,
  ClassProp
> {
  enter?: ViewTransitionClassValue | undefined;
  exit?: ViewTransitionClassValue | undefined;
  update?: ViewTransitionClassValue | undefined;
  share?: ViewTransitionClassValue | undefined;
  default?: ViewTransitionClassValue | undefined;
}

const isRef = (
  value: ViewTransitionClassValue
): value is ViewTransitionRef<string> =>
  (value as { __brand?: unknown }).__brand === 'ViewTransitionRef';

function classOf(value: ViewTransitionClassValue): ViewTransitionClass {
  if (typeof value === 'string' || isRef(value)) return String(value);
  const byType: Record<string, string> = {};
  for (const [type, name] of Object.entries(value)) byType[type] = String(name);
  return { ...byType, default: String(value.default) };
}

export function ViewTransition(props: ViewTransitionProps): ReactElement {
  const forwarded: ReactViewTransitionProps = {};
  for (const [prop, value] of Object.entries(props)) {
    if (value === undefined) continue;
    Object.assign(forwarded, {
      [prop]: (CLASS_PROPS as readonly string[]).includes(prop)
        ? classOf(value as ViewTransitionClassValue)
        : value,
    });
  }
  return createElement(ReactViewTransition, forwarded);
}
