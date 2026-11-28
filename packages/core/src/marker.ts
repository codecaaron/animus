type MarkerState = `:${string}` | `[${string}]`;

export interface Marker {
  readonly className: string;
  ancestor(state: MarkerState): string;
  descendant(state: MarkerState): string;
  siblingBefore(state: MarkerState): string;
  siblingAfter(state: MarkerState): string;
  anySibling(state: MarkerState): string;
}

const MARKER_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;

function markedIn(className: string, state: string): string {
  const pseudoClass = state.startsWith(':') && !state.startsWith('::');
  const attribute = state.startsWith('[') && state.endsWith(']');
  if (!pseudoClass && !attribute) {
    throw new TypeError(
      `marker: "${state}" is no state — pass a pseudo-class (":hover") or an ` +
        'attribute selector ("[data-open]"); a pseudo-element is no state.'
    );
  }
  return `.${className}${state}`;
}

export function marker(name: string): Marker {
  if (!MARKER_NAME.test(name)) {
    throw new TypeError(
      `marker: "${name}" is no marker name — start with a letter, then ` +
        'letters, digits, "_" or "-".'
    );
  }
  const className = `animus-marker-${name}`;
  return {
    className,
    ancestor: (state) => `&:where(${markedIn(className, state)} *)`,
    descendant: (state) => `&:where(:has(${markedIn(className, state)}))`,
    siblingBefore: (state) => `&:where(${markedIn(className, state)} ~ *)`,
    siblingAfter: (state) => `&:where(:has(~ ${markedIn(className, state)}))`,
    anySibling: (state) => {
      const marked = markedIn(className, state);
      return `&:where(${marked} ~ *, :has(~ ${marked}))`;
    },
  };
}
