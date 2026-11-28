const TOKEN_REF_RE = /\{([^}]+)\}/g;

interface ParsedReference {
  text: string;
  path: string;
  opacity?: string;
}

const UNVISITED = 0;
const RESOLVING = 1;
const RESOLVED = 2;

function parseReferences(value: string): ParsedReference[] {
  const references: ParsedReference[] = [];
  for (const match of value.matchAll(TOKEN_REF_RE)) {
    const text = match[1];
    const slashIdx = text.indexOf('/');
    references.push(
      slashIdx === -1
        ? { text, path: text }
        : {
            text,
            path: text.slice(0, slashIdx),
            opacity: text.slice(slashIdx + 1),
          }
    );
  }
  return references;
}

const OPACITY_RE = /^\d+(?:\.\d+)?$/;

function applyOpacity(base: string, opacity: string | undefined): string {
  if (opacity === undefined) return base;
  const alpha =
    OPACITY_RE.test(opacity) && Number(opacity) <= 100
      ? Number(opacity)
      : Number.parseInt(opacity, 10);
  if (Number.isNaN(alpha)) return base;
  if (alpha === 0) return 'transparent';
  if (alpha !== 100) {
    return `color-mix(in srgb, ${base} ${alpha}%, transparent)`;
  }
  return base;
}

export function resolveValueReferences(
  value: string,
  tokenMap: Record<string, string>,
  contextual: Record<string, string>
): string {
  if (!value.includes('{')) return value;
  return value.replace(TOKEN_REF_RE, (match) => {
    const [reference] = parseReferences(match);
    const target = tokenMap[reference.path] ?? contextual[reference.path];
    if (target === undefined) {
      // oxlint-disable-next-line no-console
      console.warn(
        `[animus] Token ref {${reference.text}} — path '${reference.path}' not found in token map`
      );
      return match;
    }
    return applyOpacity(target, reference.opacity);
  });
}

export interface ResolvedReferences {
  tokenMap: Record<string, string>;
  variables: Record<string, string>;
}

export function resolveReferences(
  tokenMap: Record<string, string>,
  variableMap: Record<string, string>,
  variables: Record<string, string>,
  contextual: Record<string, string>
): ResolvedReferences {
  const paths = Object.keys(tokenMap).sort();
  const known = new Set(paths);

  const rawValueOf = (path: string): string => {
    const varName = variableMap[path];
    if (varName !== undefined && variables[varName] !== undefined) {
      return variables[varName];
    }
    return tokenMap[path];
  };

  const referencesByPath = new Map<string, ParsedReference[]>();
  for (const path of paths) {
    const raw = rawValueOf(path);
    if (typeof raw === 'string' && raw.includes('{')) {
      const references = parseReferences(raw);
      if (references.length > 0) referencesByPath.set(path, references);
    }
  }

  const state = new Map<string, number>();
  const resolved = new Map<string, string>();
  const trail: string[] = [];
  const warnedMissing = new Set<string>();

  const substitute = (reference: ParsedReference, match: string): string => {
    if (!known.has(reference.path)) {
      const variable = contextual[reference.path];
      if (variable !== undefined)
        return applyOpacity(variable, reference.opacity);
      if (!warnedMissing.has(reference.path)) {
        warnedMissing.add(reference.path);
        // oxlint-disable-next-line no-console
        console.warn(
          `[animus] Token ref {${reference.text}} — path '${reference.path}' not found in token map`
        );
      }
      return match;
    }
    const targetVar = variableMap[reference.path];
    const targetValue = resolved.get(reference.path)!;
    const base =
      targetVar !== undefined && !targetValue.includes('{')
        ? `var(${targetVar})`
        : targetValue;
    return applyOpacity(base, reference.opacity);
  };

  const resolvePath = (path: string): void => {
    const status = state.get(path) ?? UNVISITED;
    if (status === RESOLVED) return;
    if (status === RESOLVING) {
      const cycle = [...trail.slice(trail.indexOf(path)), path];
      throw new Error(
        `build: token reference cycle — ${cycle
          .map((cyclePath) => `'${cyclePath}'`)
          .join(
            ' → '
          )}. Reference cycles cannot be resolved; give one of these tokens a literal value.`
      );
    }
    state.set(path, RESOLVING);
    trail.push(path);
    const references = referencesByPath.get(path);
    if (references) {
      for (const reference of references) {
        if (known.has(reference.path)) resolvePath(reference.path);
      }
    }
    let value = rawValueOf(path);
    if (references) {
      let index = 0;
      value = value.replace(TOKEN_REF_RE, (match) =>
        substitute(references[index++], match)
      );
    }
    trail.pop();
    state.set(path, RESOLVED);
    resolved.set(path, value);
  };

  for (const path of paths) resolvePath(path);

  const outTokenMap: Record<string, string> = {};
  const outVariables: Record<string, string> = {};
  for (const path of paths) {
    const varName = variableMap[path];
    if (varName === undefined) {
      outTokenMap[path] = resolved.get(path)!;
    } else {
      outTokenMap[path] = tokenMap[path];
      if (variables[varName] !== undefined) {
        outVariables[varName] = resolved.get(path)!;
      }
    }
  }
  for (const varName of Object.keys(variables).sort()) {
    if (outVariables[varName] === undefined) {
      outVariables[varName] = variables[varName];
    }
  }

  return { tokenMap: outTokenMap, variables: outVariables };
}
