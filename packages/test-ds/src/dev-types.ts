import type { referenceTokens } from './theme';

type ReferenceTheme = typeof referenceTokens;

declare module '@animus-ui/react' {
  interface Theme extends ReferenceTheme {}
}
