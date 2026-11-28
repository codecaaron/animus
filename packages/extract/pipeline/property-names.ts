import { tokenize } from '@animus-ui/properties';

export interface PropertyNames {
  identity(spelling: string): string | undefined;
  finalName(declared: string): string | undefined;
  ambiguous(): Array<{ name: string; contextual: string }>;
}

export function createPropertyNames(
  declared: Iterable<string>,
  prefix: string,
  themeNames: Iterable<string> = []
): PropertyNames {
  const finals = new Map<string, string>();
  for (const name of [...new Set(declared)].sort()) {
    finals.set(name, `${prefix}-${name}`);
  }
  const aliases = new Map<string, string>();
  for (const [name, final] of finals) {
    if (!finals.has(final)) aliases.set(final, name);
  }
  const others = new Map<string, string>();
  for (const name of [...new Set(themeNames)].sort()) {
    if (!finals.has(name)) others.set(name, `${prefix}-${name}`);
  }
  return {
    identity: (spelling) =>
      finals.has(spelling)
        ? spelling
        : (aliases.get(spelling) ??
          (others.has(spelling) ? spelling : undefined)),
    finalName: (name) => finals.get(name) ?? others.get(name),
    ambiguous: () =>
      [...others.keys()]
        .filter((name) => aliases.has(name))
        .map((name) => ({ name, contextual: aliases.get(name) ?? name })),
  };
}

export function renameCustomProperties(
  css: string,
  names: PropertyNames
): string {
  let out = '';
  let copied = 0;
  for (const token of tokenize(css)) {
    if (token.type !== 'ident' || !token.value.startsWith('--')) continue;
    const spelling = token.value.slice(2);
    const identity = names.identity(spelling);
    const final =
      identity === undefined ? undefined : names.finalName(identity);
    if (final === undefined || final === spelling) continue;
    out += `${css.slice(copied, token.start)}--${final}`;
    copied = token.end;
  }
  return out + css.slice(copied);
}
