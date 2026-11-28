/**
 * The one coalescing window (SA19). It opens on the first pending event and
 * fires a fixed interval later: a later event joins the open window and never
 * pushes it back, so a steady stream of edits cannot starve the work it
 * coalesces. Builds, startup and explicit flushes bypass it through `flush`.
 * Hosts add no timers of their own.
 */
export const COALESCING_WINDOW_MS = 75;

export class CoalescingWindow {
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    /** A returned promise is the window's work; nothing awaits it in
     *  production. */
    private readonly fire: () => void | Promise<void>,
    private readonly windowMs = COALESCING_WINDOW_MS
  ) {}

  /** A pending event: opens the window, or joins the open one. */
  note(): void {
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      return this.fire();
    }, this.windowMs);
    // A pending window never holds the process open.
    this.timer.unref?.();
  }

  /** Fires now, closing any open window: the bypass. */
  flush(): void | Promise<void> {
    this.cancel();
    return this.fire();
  }

  /** Closes an open window without firing it. */
  cancel(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
  }
}
