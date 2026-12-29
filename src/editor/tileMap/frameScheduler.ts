/** Coalesces repeated redraw requests into one animation-frame callback. */
export class RenderFrameScheduler {
  private frameId: number | null = null;

  isScheduled(): boolean {
    return this.frameId !== null;
  }

  schedule(draw: () => void): void {
    if (this.frameId !== null) return;
    if (typeof requestAnimationFrame !== 'function') {
      draw();
      return;
    }
    this.frameId = requestAnimationFrame(() => {
      this.frameId = null;
      draw();
    });
  }

  cancel(): void {
    if (this.frameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.frameId);
    }
    this.frameId = null;
  }
}
