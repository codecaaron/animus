import { stableStringify } from './utils';

export interface StaticCssComponentOverride {
  variants?: '*' | Record<string, '*' | string[]>;
  states?: '*' | string[];
  dynamicProps?: string[];
}

export interface StaticCssConfig {
  components?: Record<string, StaticCssComponentOverride>;
  systemProps?: Record<
    string,
    Array<string | number | Record<string, string | number>>
  >;
}

export function serializeStaticCss(
  config: StaticCssConfig | undefined
): string | null {
  if (!config) return null;
  const json = stableStringify(config);
  return json === '{}' ? null : json;
}
