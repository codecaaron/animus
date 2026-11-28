import type { ComponentProps } from 'react';

import type { Box, Button, Stack } from './components';

type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

type ButtonProps = ComponentProps<typeof Button>;

export type PublishedTypes = [
  Assert<
    Equal<
      ComponentProps<typeof Stack>['direction'],
      'column' | 'row' | undefined
    >
  >,
  Assert<Equal<ButtonProps['size'], 'small' | 'medium' | 'large' | undefined>>,
  Assert<
    Equal<ButtonProps['intent'], 'primary' | 'secondary' | 'danger' | undefined>
  >,
  Assert<Equal<ButtonProps['hover'], boolean | undefined>>,
  Assert<
    Equal<string extends ComponentProps<typeof Box>['p'] ? true : false, false>
  >,
];

export const forwarded: ButtonProps = {
  size: undefined,
  intent: 'primary',
  hover: undefined,
  className: undefined,
};

// @ts-expect-error
export const unknownOption: ButtonProps = { size: 'huge' };
