import type {
  ComponentProps,
  ForwardRefExoticComponent,
  ReactElement,
} from 'react';

import {
  AnimusExtended,
  compose,
  createComponent,
  createComposedFamily,
  createSystem,
  renderAsChild,
  SystemBuilder,
} from '@animus-ui/react';
import { useColorMode } from '@animus-ui/react/appearance';
import { compose as subpathCompose } from '@animus-ui/react/compose';
import {
  composeWithContext,
  createComposedFamilyWithContext,
} from '@animus-ui/react/compose-with-context';
import {
  createClassResolver,
  createComponent as runtimeCreateComponent,
  createComposedFamily as runtimeCreateComposedFamily,
  renderAsChild as runtimeRenderAsChild,
} from '@animus-ui/react/runtime';

import { bundle, ds } from './kit';

import type { Assert, Equal, IsAny } from './guards';
import type {
  AnimusComponent,
  ClassResolver,
  ColorModeController,
  ComposedFamily,
  SealedSystemInstance,
  SharedConfig,
  SystemBundle,
  SystemInstance,
} from '@animus-ui/react';

const Root = ds
  .styles({ display: 'flex' })
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  .states({ busy: {} })
  .system({ space: true })
  .asElement('section');
const Item = ds
  .styles({})
  .variant({ prop: 'size', variants: { sm: {}, lg: {} } })
  .asElement('li');

type Slots = { Root: typeof Root; Item: typeof Item };
const Family = composeWithContext(
  { Root, Item },
  { shared: { size: true }, name: 'List', requireRoot: true }
);
const Plain = subpathCompose({ Root, Item }, { shared: {} });

declare const controller: ColorModeController;
const colorMode = useColorMode(controller);
const child = renderAsChild(<span />, { className: 'x' });
const runtimeComponent = createComponent('div', 'anm-x', {});
const runtimeFamily = createComposedFamily(
  { Root: runtimeComponent },
  { name: 'X' }
);
const contextFamily = createComposedFamilyWithContext(
  { Root: runtimeComponent },
  { name: 'X', sharedKeys: ['size'] }
);
const extended = Root.extend();
const builder = new SystemBuilder();

type BareLink = AnimusComponent<'a', {}, {}, {}, {}, {}, {}, {}>;
type PR = typeof ds.propRegistry;
type GR = typeof ds.groupRegistry;

export const instance: SystemInstance<PR, GR, '_motionReduce', '_childHover'> =
  bundle.system;
export const sealedInstance: SealedSystemInstance<
  PR,
  GR,
  '_motionReduce',
  '_childHover',
  'pulse'
> = ds;
export const sameBundle: SystemBundle<PR, GR, '_motionReduce', '_childHover'> =
  bundle;

export type _Entries = [
  Assert<Equal<typeof subpathCompose, typeof compose>>,
  Assert<Equal<typeof runtimeCreateComponent, typeof createComponent>>,
  Assert<
    Equal<typeof runtimeCreateComposedFamily, typeof createComposedFamily>
  >,
  Assert<Equal<typeof runtimeRenderAsChild, typeof renderAsChild>>,
  Assert<Equal<ReturnType<typeof createClassResolver>, ClassResolver>>,
  Assert<
    Equal<typeof colorMode, [mode: string, setMode: (mode: string) => void]>
  >,
  Assert<Equal<typeof child, ReactElement>>,
  Assert<Equal<IsAny<typeof runtimeComponent>, false>>,
  Assert<Equal<ReturnType<typeof runtimeComponent.extend>, never>>,
  Assert<
    Equal<
      typeof runtimeComponent.variantDefaults,
      Readonly<Record<string, string>>
    >
  >,
  Assert<
    Equal<typeof runtimeFamily, Record<string, ForwardRefExoticComponent<any>>>
  >,
  Assert<Equal<typeof contextFamily, typeof runtimeFamily>>,
  Assert<Equal<typeof builder, SystemBuilder>>,
  Assert<Equal<ReturnType<typeof createSystem>, SystemBuilder>>,
];

export type _Components = [
  Assert<Equal<typeof Family, ComposedFamily<Slots>>>,
  Assert<Equal<typeof Plain, ComposedFamily<Slots>>>,
  Assert<Equal<SharedConfig<Slots>, { size?: true }>>,
  Assert<Equal<ComponentProps<BareLink>['href'], string | undefined>>,
  Assert<Equal<ComponentProps<BareLink>['asChild'], boolean | undefined>>,
  Assert<
    Equal<'p' extends keyof ComponentProps<BareLink> ? true : false, false>
  >,
  Assert<
    Equal<
      typeof extended extends AnimusExtended<PR, GR, any, any, any, any, any>
        ? true
        : false,
      true
    >
  >,
  Assert<Equal<IsAny<typeof extended>, false>>,
  Assert<
    Equal<ComponentProps<typeof Family.Item>['size'], 'sm' | 'lg' | undefined>
  >,
];

export const accepted = (
  <Family.Root size="lg" busy p={4}>
    <Family.Item size="sm" />
  </Family.Root>
);

export const contextShared = composeWithContext(
  { Root, Item },
  // @ts-expect-error
  { shared: { busy: true } }
);
// @ts-expect-error
export const contextNoRoot = composeWithContext({ Item }, { shared: {} });
export const contextOption = composeWithContext(
  { Root, Item },
  // @ts-expect-error
  { shared: {}, requiresRoot: true }
);
// @ts-expect-error
export const composeNoRoot = subpathCompose({ Item }, { shared: {} });
// @ts-expect-error
export const composeNoOptions = subpathCompose({ Root, Item });
// @ts-expect-error
export const sealedFamily = Family.Item.extend;
// @ts-expect-error
export const familyItemProp = <Family.Item size="xl" />;
// @ts-expect-error
export const modeController = useColorMode({ get: () => 'light' });
// @ts-expect-error
export const modeIsString: [number, unknown] = colorMode;
// @ts-expect-error
export const childProps = renderAsChild(<span />, 'x');
export const runtimeConfig = createComponent('div', 'anm-x', {
  // @ts-expect-error
  states: 'busy',
});
// @ts-expect-error
export const contextConfig = createComposedFamilyWithContext({}, { name: 'X' });
// @ts-expect-error
export const extendedTerminal = extended.asElement('not-a-tag');
// @ts-expect-error
export const extendedStylesKey = extended.styles({ colr: 'red' });
// @ts-expect-error
export const wrongConditions: SystemInstance<PR, GR, '_print', '_childHover'> =
  bundle.system;
// @ts-expect-error
export const unsealed: SealedSystemInstance<
  PR,
  GR,
  '_motionReduce',
  '_childHover',
  'pulse'
> = bundle.system;
// @ts-expect-error
export const builderMethod = builder.addGroups;
