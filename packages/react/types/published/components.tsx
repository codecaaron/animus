import { forwardRef } from 'react';
import type {
  ComponentProps,
  ComponentPropsWithRef,
  ComponentPropsWithoutRef,
  ForwardRefExoticComponent,
  ReactNode,
  RefAttributes,
  RefObject,
} from 'react';

import { compose } from '@animus-ui/react';

import { ds } from './kit';

import type { Assert, Equal, IsAny } from './guards';

const Button = ds
  .styles({ display: 'inline-flex' })
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  .asElement('button');

interface LabelProps {
  label: string;
  tone?: 'info' | 'warn' | undefined;
  className?: string | undefined;
}
const Label = forwardRef<HTMLSpanElement, LabelProps>(function Label(
  { label, className },
  ref
) {
  return (
    <span ref={ref} className={className}>
      {label}
    </span>
  );
});
const Badge = ds
  .styles({ display: 'inline-block' })
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  .system({ space: true })
  .asComponent(Label);

type ButtonProps = ComponentPropsWithRef<typeof Button>;
type BadgeProps = ComponentProps<typeof Badge>;

export type _Element = [
  Assert<Equal<IsAny<ButtonProps>, false>>,
  Assert<Equal<ButtonProps['type'], 'submit' | 'reset' | 'button' | undefined>>,
  Assert<Equal<ButtonProps['size'], 'sm' | 'lg' | undefined>>,
  Assert<Equal<ButtonProps['asChild'], boolean | undefined>>,
  Assert<
    RefObject<HTMLButtonElement | null> extends NonNullable<ButtonProps['ref']>
      ? true
      : false
  >,
];

export type _Wrapped = [
  Assert<Equal<IsAny<BadgeProps>, false>>,
  Assert<Equal<BadgeProps['label'], string>>,
  Assert<Equal<BadgeProps['tone'], 'info' | 'warn' | undefined>>,
  Assert<Equal<BadgeProps['size'], 'sm' | 'lg' | undefined>>,
  Assert<Equal<'p' extends keyof BadgeProps ? true : false, true>>,
];

declare const maybeClass: string | undefined;
declare const maybeChild: boolean | undefined;
declare const maybeTag: 'a' | undefined;

export const accepted = (
  <>
    <Button as="a" href="/x" />
    <Button as={maybeTag} href="/x" />
    <Button asChild>
      <span>label</span>
    </Button>
    <Button asChild={maybeChild} className={maybeClass} />
    <Badge label="hi" tone="info" size="sm" p={4} className={maybeClass} />
  </>
);

export const rejected = (
  <>
    {/* @ts-expect-error */}
    <Button as="a" disabled />
    {/* @ts-expect-error */}
    <Button as="notATag" />
    {/* @ts-expect-error */}
    <Button asChild="yes" />
    {/* @ts-expect-error */}
    <Button className={1} />
    {/* @ts-expect-error */}
    <Badge size="sm" />
    {/* @ts-expect-error */}
    <Badge label="hi" tone="loud" />
    {/* @ts-expect-error */}
    <Badge label="hi" notAProp={1} />
  </>
);

interface ToggleState {
  pressed: boolean;
}
interface ToggleProps {
  className?: string | ((state: ToggleState) => string | undefined) | undefined;
  children?: ReactNode;
}
declare const Toggle: ForwardRefExoticComponent<
  ToggleProps & RefAttributes<HTMLButtonElement>
>;
const Chip = ds.styles({ display: 'inline-flex' }).asComponent(Toggle);
const Chips = compose({ Root: Button, Chip }, { shared: { size: true } });
const Bare = ds
  .styles({})
  .asComponent((props: { label: string }) => <span>{props.label}</span>);

export type _TargetClassName = [
  Assert<
    Equal<
      ComponentProps<typeof Chip>['className'],
      string | ((state: ToggleState) => string | undefined) | undefined
    >
  >,
  Assert<
    Equal<
      ComponentProps<typeof Chips.Chip>['className'],
      string | ((state: ToggleState) => string | undefined) | undefined
    >
  >,
  Assert<Equal<BadgeProps['className'], string | undefined>>,
  Assert<Equal<ComponentProps<typeof Bare>['className'], string | undefined>>,
  Assert<Equal<ButtonProps['className'], string | undefined>>,
];

export const classNames = (
  <>
    <Chip className={(state) => (state.pressed ? 'on' : undefined)} />
    <Chip className={maybeClass} />
    {/* @ts-expect-error */}
    <Chip className={(state) => (state.open ? 'on' : undefined)} />
    {/* @ts-expect-error */}
    <Badge label="hi" className={() => 'on'} />
    {/* @ts-expect-error */}
    <Button className={() => 'on'} />
  </>
);

export const AnnotatedBox: ForwardRefExoticComponent<
  ComponentPropsWithoutRef<'div'> & RefAttributes<HTMLDivElement>
> = ds.styles({}).asElement('div');
export const AnnotatedBadge: ForwardRefExoticComponent<
  LabelProps & RefAttributes<HTMLSpanElement>
> = ds.styles({}).asComponent(Label);

const buttonClass = ds
  .styles({ display: 'inline-flex' })
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  .states({ busy: {} })
  .system({ space: true })
  .asClass();
const extendedClass = Button.extend()
  .variant({ prop: 'tone', variants: { calm: {} } })
  .asClass();
export const classes = [
  buttonClass({ size: 'sm', busy: true, p: 4 }),
  buttonClass.attrs({ size: undefined }),
  extendedClass({ size: 'lg', tone: 'calm' }),
];
// @ts-expect-error
export const badClass = buttonClass({ size: 'xl' });
// @ts-expect-error
export const badExtendedClass = extendedClass({ tone: 'loud' });
