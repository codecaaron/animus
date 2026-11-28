import {
  DEFAULT_EXTENSIONS,
  ENGINE_TRANSFORM_EXTENSIONS,
} from './mdx-preprocessor';

const KIT_ENTRY_EXTENSIONS = ['cjs', 'mts', 'cts'];

export function literalPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\0/g, '\\x00');
}

export function extensionIdFilter(extensions: Iterable<string>): RegExp {
  const names = new Set(
    [...extensions].map((extension) =>
      literalPattern(extension.replace(/^\./, ''))
    )
  );
  return new RegExp(`^[^?\\x00]*\\.(?:${[...names].join('|')})(?:\\?|$)`);
}

export function sourceIdFilter(
  extensions: Iterable<string> = DEFAULT_EXTENSIONS
): RegExp {
  return extensionIdFilter([
    ...ENGINE_TRANSFORM_EXTENSIONS,
    ...KIT_ENTRY_EXTENSIONS,
    ...extensions,
  ]);
}
