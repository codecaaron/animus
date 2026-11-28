import { IS_DEV } from './is-dev.js';
import {
  type ClassResolverConfig,
  type DynamicPropConfig,
  resolveClasses,
  type SystemPropMap,
  resolveConfig,
} from './resolveClasses.js';
import { reportUncompiledRender } from './uncompiled.js';

declare const __ANIMUS_DEV__: boolean | undefined;

export interface ClassResolverAttributes {
  class: string;
  style?: string;
}

export type ClassResolverProps = {
  className: string;
  style?: Record<string, string | number | undefined>;
};

export interface ClassResolver<Props extends object = Record<string, unknown>> {
  (props?: Props): string;
  attrs(props?: Props): ClassResolverAttributes;
  props(
    props?: Props & {
      className?: string | undefined;
      style?: Record<string, any> | undefined;
    }
  ): ClassResolverProps;
}

function serializeDynamicStyle(style: Record<string, string>): string {
  return Object.entries(style)
    .map(([property, value]) => `${property}: ${value}`)
    .join('; ');
}

export function createClassResolver(
  className: string,
  resolverConfig: ClassResolverConfig,
  systemPropMap?: SystemPropMap,
  dynamicPropConfig?: DynamicPropConfig
): ClassResolver {
  const config = resolveConfig(className, resolverConfig);
  const resolveAttributes = (
    props?: Record<string, unknown>
  ): ClassResolverAttributes => {
    if (typeof __ANIMUS_DEV__ === 'boolean' ? __ANIMUS_DEV__ : IS_DEV) {
      reportUncompiledRender(config.uncompiled, undefined);
    }
    const { classes, dynamicStyle } = resolveClasses(
      className,
      props || {},
      config,
      systemPropMap,
      dynamicPropConfig
    );
    const attributes: ClassResolverAttributes = {
      class: classes.join(' '),
    };
    if (dynamicStyle && Object.keys(dynamicStyle).length > 0) {
      attributes.style = serializeDynamicStyle(dynamicStyle);
    }
    return attributes;
  };

  const resolveProps = (props?: {
    className?: string | undefined;
    style?: Record<string, any> | undefined;
  }): ClassResolverProps => {
    if (typeof __ANIMUS_DEV__ === 'boolean' ? __ANIMUS_DEV__ : IS_DEV) {
      reportUncompiledRender(config.uncompiled, undefined);
    }
    const { classes, dynamicStyle } = resolveClasses(
      className,
      props || {},
      config,
      systemPropMap,
      dynamicPropConfig
    );
    if (props?.className) classes.push(props.className);
    const attributes: ClassResolverProps = { className: classes.join(' ') };
    const style = props?.style
      ? { ...dynamicStyle, ...props.style }
      : dynamicStyle;
    if (style && Object.keys(style).length > 0) {
      attributes.style = style;
    }
    return attributes;
  };

  const resolver = (props?: Record<string, unknown>): string => {
    if (typeof __ANIMUS_DEV__ === 'boolean' ? __ANIMUS_DEV__ : IS_DEV) {
      reportUncompiledRender(config.uncompiled, undefined);
    }
    return resolveClasses(
      className,
      props || {},
      config,
      systemPropMap,
      dynamicPropConfig
    ).classes.join(' ');
  };

  return Object.assign(resolver, {
    attrs: resolveAttributes,
    props: resolveProps,
  });
}
