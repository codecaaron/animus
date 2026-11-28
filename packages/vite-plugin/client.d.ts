declare module 'virtual:animus/styles.css' {}

declare module 'virtual:animus/font-preloads' {
  interface PreloadedFontFace {
    family: string;
    weight?: string;
    style?: string;
    unicodeRange?: string;
  }
  interface FontPreload {
    href: string;
    type?: string;
    faces?: PreloadedFontFace[];
    fetchpriority?: 'high' | 'low' | 'auto';
  }
  const preloads: ReadonlyArray<FontPreload>;
  export default preloads;
}
