import { LayergateConfigError, resolvePlan } from '@animus-ui/layergate';
import layergateDefault, { layergate } from '@animus-ui/layergate/vite';
import LayergatePluginDefault, {
  insertLoader,
  LayergatePlugin,
} from '@animus-ui/layergate/webpack';

import type {
  Assert,
  Equal,
  IsAny,
  RequiredKeys,
} from '../../../react/types/published/guards';
import type {
  CompileOptions,
  CompiledUnit,
  LayergateDiagnostic,
  LayergateOptions,
  LayergatePlan,
  Severity,
} from '@animus-ui/layergate';
import type {
  LayergateOptions as ViteBaseOptions,
  LayergatePlugin as VitePlugin,
  LayergateViteOptions,
} from '@animus-ui/layergate/vite';
import type {
  Coverage,
  LayergateOptions as WebpackBaseOptions,
  LayergateWebpackOptions,
  LoaderEntry,
} from '@animus-ui/layergate/webpack';

const plan = resolvePlan({ layer: 'vendor' });
const vitePlugin = layergate({ sheets: ['./vendor.css'] });
const webpackPlugin = new LayergatePlugin({ watchIgnored: true });

export type _Options = [
  Assert<Equal<IsAny<LayergateOptions>, false>>,
  Assert<Equal<RequiredKeys<LayergateOptions>, never>>,
  Assert<
    Equal<
      keyof LayergateOptions,
      'layer' | 'order' | 'sheets' | 'dependencies' | 'optOut'
    >
  >,
  Assert<Equal<NonNullable<LayergateOptions['layer']>, string>>,
  Assert<Equal<NonNullable<LayergateOptions['order']>, readonly string[]>>,
  Assert<
    Equal<
      NonNullable<LayergateOptions['dependencies']>,
      boolean | readonly string[]
    >
  >,
  Assert<Equal<ViteBaseOptions, LayergateOptions>>,
  Assert<Equal<WebpackBaseOptions, LayergateOptions>>,
  Assert<
    Equal<
      Exclude<keyof LayergateViteOptions, keyof LayergateOptions>,
      'declaredBy'
    >
  >,
  Assert<
    Equal<
      Exclude<keyof LayergateWebpackOptions, keyof LayergateOptions>,
      'declaredBy' | 'watchIgnored'
    >
  >,
  Assert<Equal<NonNullable<LayergateWebpackOptions['watchIgnored']>, boolean>>,
];

export type _Plan = [
  Assert<Equal<typeof plan, LayergatePlan>>,
  Assert<Equal<RequiredKeys<LayergatePlan>, keyof LayergatePlan>>,
  Assert<Equal<LayergatePlan['dependencies'], boolean | ReadonlySet<string>>>,
  Assert<
    Equal<Parameters<typeof resolvePlan>[0], LayergateOptions | undefined>
  >,
  Assert<Equal<LayergateConfigError extends Error ? true : false, true>>,
];

export type _Hosts = [
  Assert<Equal<IsAny<typeof vitePlugin>, false>>,
  Assert<Equal<typeof layergateDefault, typeof layergate>>,
  Assert<Equal<typeof LayergatePluginDefault, typeof LayergatePlugin>>,
  Assert<Equal<typeof vitePlugin, VitePlugin>>,
  Assert<Equal<typeof vitePlugin.name, string>>,
  Assert<Equal<typeof vitePlugin.enforce, 'pre'>>,
  Assert<Equal<ReturnType<typeof vitePlugin.stylesheetHead>, Promise<string>>>,
  Assert<
    Equal<Parameters<typeof layergate>[0], LayergateViteOptions | undefined>
  >,
  Assert<
    Equal<
      ConstructorParameters<typeof LayergatePlugin>[0],
      LayergateWebpackOptions | undefined
    >
  >,
  Assert<Equal<typeof webpackPlugin.id, string>>,
  Assert<Equal<ReturnType<typeof webpackPlugin.watches>, boolean>>,
  Assert<Equal<ReturnType<typeof insertLoader>, Coverage>>,
  Assert<Equal<Coverage, { wrapped: number; skipped: string[] }>>,
  Assert<Equal<LoaderEntry, { loader: string; options: { id: string } }>>,
];

export type _Compile = [
  Assert<Equal<Severity, 'error' | 'warning' | 'info'>>,
  Assert<Equal<LayergateDiagnostic['severity'], Severity>>,
  Assert<
    Equal<RequiredKeys<LayergateDiagnostic>, 'code' | 'severity' | 'message'>
  >,
  Assert<
    Equal<RequiredKeys<CompileOptions>, 'layer' | 'order' | 'resolve' | 'read'>
  >,
  Assert<Equal<NonNullable<CompileOptions['remote']>, 'hoist' | 'refuse'>>,
  Assert<Equal<CompiledUnit['css'], string>>,
  Assert<Equal<CompiledUnit['diagnostics'], LayergateDiagnostic[]>>,
];

export const accepted = [
  resolvePlan(),
  resolvePlan({ order: ['vendor', 'app'], dependencies: ['normalize.css'] }),
  layergate(),
  layergate({ layer: 'vendor', optOut: ['./own.css'], declaredBy: 'animus' }),
  new LayergatePlugin(),
  new LayergatePlugin({ dependencies: true, declaredBy: 'animus' }),
];

// @ts-expect-error
export const unknownKey = resolvePlan({ layers: 'vendor' });
// @ts-expect-error
export const hostKeyOnBase = resolvePlan({ declaredBy: 'animus' });
// @ts-expect-error
export const badLayer = resolvePlan({ layer: ['vendor'] });
// @ts-expect-error
export const badDependencies = resolvePlan({ dependencies: 'all' });
// @ts-expect-error
export const viteUnknownKey = layergate({ sheet: ['./vendor.css'] });
// @ts-expect-error
export const viteWebpackKey = layergate({ watchIgnored: true });
// @ts-expect-error
export const webpackUnknownKey = new LayergatePlugin({ watch: true });
// @ts-expect-error
export const webpackBadFlag = new LayergatePlugin({ watchIgnored: 'yes' });
// @ts-expect-error
export const planIsReadonly = plan.order.push('late');
