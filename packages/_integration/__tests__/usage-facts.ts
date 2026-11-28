export interface UsageFactRecord {
  element?: { tag?: { ident?: string } };
}

export function usageTags(fileFacts: { usage: UsageFactRecord[] }): string[] {
  return fileFacts.usage.flatMap((fact) =>
    fact.element?.tag?.ident ? [fact.element.tag.ident] : []
  );
}
