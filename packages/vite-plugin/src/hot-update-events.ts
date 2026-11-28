export type HotUpdateResult =
  | { kind: 'ignored' }
  | { kind: 'evicted' }
  | { kind: 'unchanged' }
  | {
      kind: 'analyzed';
      staleDefinitionFiles: string[];
      systemPropsChanged: boolean;
      presentationOnly: boolean;
    };

export class HotUpdateEvents {
  private readonly results = new Map<string, HotUpdateResult>();
  private readonly evicted = new Set<string>();

  constructor(private readonly historyLimit = 16) {}

  claim(environmentName: string, file: string, timestamp: number): boolean {
    const key = eventKey(file, timestamp);
    if (
      environmentName !== 'client' &&
      (this.results.has(key) || this.evicted.has(key))
    ) {
      return false;
    }
    this.results.set(key, { kind: 'ignored' });
    this.evicted.delete(key);
    this.retireOldest();
    return true;
  }

  record(file: string, timestamp: number, result: HotUpdateResult): void {
    const key = eventKey(file, timestamp);
    this.results.set(key, result);
    this.evicted.delete(key);
    this.retireOldest();
  }

  resultOf(file: string, timestamp: number): HotUpdateResult {
    const key = eventKey(file, timestamp);
    const result = this.results.get(key);
    if (result) return result;
    return this.evicted.has(key) ? { kind: 'evicted' } : { kind: 'ignored' };
  }

  private retireOldest(): void {
    while (this.results.size > this.historyLimit) {
      const oldest = this.results.keys().next().value;
      if (oldest === undefined) break;
      this.results.delete(oldest);
      this.evicted.add(oldest);
    }
    while (this.evicted.size > this.historyLimit) {
      const oldest = this.evicted.values().next().value;
      if (oldest === undefined) break;
      this.evicted.delete(oldest);
    }
  }
}

function eventKey(file: string, timestamp: number): string {
  return `${file}\u0000${timestamp}`;
}
