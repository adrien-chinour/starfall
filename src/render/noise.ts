import { mulberry32 } from "../core/rng.ts";

/** Seeded 2D/3D value noise with fractal sum, for procedural textures and rock shapes. */
export function makeNoise(seed: number) {
  const rng = mulberry32(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = rng();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const h3 = (x: number, y: number, z: number) => vals[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
  const n3 = (x: number, y: number, z: number): number => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const w = fade(z - zi);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    const x00 = l(h3(xi, yi, zi), h3(xi + 1, yi, zi), u);
    const x10 = l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u);
    const x01 = l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u);
    const x11 = l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u);
    return l(l(x00, x10, v), l(x01, x11, v), w);
  };
  const fbm3 = (x: number, y: number, z: number, oct = 4): number => {
    let a = 0.5;
    let f = 1;
    let s = 0;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n3(x * f, y * f, z * f);
      n += a;
      a *= 0.5;
      f *= 2.03;
    }
    return s / n;
  };
  return { n3, fbm3, fbm2: (x: number, y: number, oct = 4) => fbm3(x, y, 0.5, oct) };
}
