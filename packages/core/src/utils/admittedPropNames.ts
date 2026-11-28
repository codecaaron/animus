import type { SystemProp } from '../types/config';

export function admittedPropNames(
  propRegistry: Record<string, SystemProp>,
  groupRegistry: Record<string, readonly PropertyKey[]>,
  activeGroups: Record<string, true>,
  custom: Record<string, SystemProp>
): string[] {
  const names = new Set<string>();
  for (const key of Object.keys(activeGroups)) {
    if (Object.hasOwn(groupRegistry, key)) {
      for (const prop of groupRegistry[key]) names.add(String(prop));
    } else if (Object.hasOwn(propRegistry, key)) {
      names.add(key);
    }
  }
  for (const key of Object.keys(custom)) names.add(key);
  return [...names];
}
