/**
 * Frame timing, measured in the browser (never in the simulation): the on-screen meter, the `perf` statistics event,
 * and the governor that lowers the render resolution while a device runs slow.
 */

/** Frame durations over a sliding window of time. */
export class FrameStats {
  private times: number[] = [];
  private total = 0;
  readonly span: number;

  constructor(span = 3000) {
    this.span = span;
  }

  /** One frame of `ms` milliseconds. */
  add(ms: number): void {
    this.times.push(ms);
    this.total += ms;
    while (this.total > this.span && this.times.length > 1) this.total -= this.times.shift() ?? 0;
  }

  reset(): void {
    this.times = [];
    this.total = 0;
  }

  get count(): number {
    return this.times.length;
  }

  /** Frame time at quantile q (0.5: median, 0.95: the slow frames), ms. */
  quantile(q: number): number {
    if (!this.times.length) return 0;
    const sorted = [...this.times].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  }

  /** Frames per second from the median frame: a stall or a hidden tab does not drag it down. */
  fps(): number {
    const m = this.quantile(0.5);
    return m > 0 ? 1000 / m : 0;
  }
}

/** Below this median rate, two windows running, the governor lowers the resolution. */
export const SLOW_FPS = 40;
const WINDOW = 3000;
const STEP = 0.25;

/**
 * Lowers the render pixel ratio by steps of 0.25, down to 1, while the game runs under SLOW_FPS for two windows of
 * 3 s in a row. Never raises it back during a session: no back and forth between two resolutions.
 */
export class ResolutionGovernor {
  private stats = new FrameStats(WINDOW);
  private clock = 0;
  private slow = 0;
  dpr: number;
  readonly floor: number;

  constructor(dpr: number, floor = 1) {
    this.dpr = dpr;
    this.floor = floor;
  }

  /** Feeds a frame of `ms` milliseconds; returns the new pixel ratio when it changes. */
  frame(ms: number): number | null {
    // A frame this long is a pause (hidden tab, loading), not the device's pace.
    if (ms > 250) return null;
    this.stats.add(ms);
    this.clock += ms;
    if (this.clock < WINDOW) return null;
    this.clock = 0;
    this.slow = this.stats.fps() < SLOW_FPS ? this.slow + 1 : 0;
    if (this.slow < 2 || this.dpr <= this.floor) return null;
    this.slow = 0;
    this.stats.reset();
    this.dpr = Math.max(this.floor, Math.round((this.dpr - STEP) * 100) / 100);
    return this.dpr;
  }
}
