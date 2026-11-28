export function assertRootSlot(slots: object, fnName: string): void {
  if (!Object.prototype.propertyIsEnumerable.call(slots, 'Root')) {
    throw new Error(
      `${fnName}(): No "Root" slot found. The root slot key must be exactly "Root" (PascalCase).`
    );
  }
}
