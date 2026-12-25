export interface Vec {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Signed smallest difference a - b, in (-PI, PI]. */
export const angDiff = (a: number, b: number): number => ((((a - b + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

export const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
