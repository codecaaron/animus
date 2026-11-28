export const COALESCING_WINDOW_MS = 75;

export class CoalescingWindow {
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly fire: () => void | Promise<void>) {}

  note(): void {
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      return this.fire();
    }, COALESCING_WINDOW_MS);
    this.timer.unref?.();
  }

  flush(): void | Promise<void> {
    this.cancel();
    return this.fire();
  }

  cancel(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
  }
}
