/**
 * The game's icon (public/favicon.svg) rasterised to PNG at build time, for the web app manifest and iOS: drawn by
 * code like everything else, no image file in the repository. Node only (vite.config.ts), never in the game bundle.
 */
import { crc32, deflateSync } from "node:zlib";

type Pt = readonly [number, number];
type Rgb = readonly [number, number, number];

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const BG = hex("#060b13");
const SHIELD = hex("#17283c");
const RIM = hex("#e9b65a");
const UPPER = hex("#d5dfea");
const LOWER = hex("#4fc3f7");

// Same shapes as favicon.svg, in its 64-unit box.
const shield: Pt[] = [
  [14, 10],
  [50, 10],
  [50, 36],
  [32, 54],
  [14, 36],
];
const chevron = (y: number): Pt[] => [
  [32, y],
  [44, y + 10],
  [44, y + 15],
  [32, y + 5],
  [20, y + 15],
  [20, y + 10],
];
const upper = chevron(18);
const lower = chevron(30);

function inside(p: readonly Pt[], x: number, y: number): boolean {
  let n = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) n = !n;
  }
  return n;
}

/** Distance from a point to the outline of a polygon. */
function edgeDist(p: readonly Pt[], x: number, y: number): number {
  let d = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j];
    const [bx, by] = p[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d;
}

/** Inside the rounded square of side 64 and corner radius r. */
function inRounded(x: number, y: number, r: number): boolean {
  if (x < 0 || y < 0 || x > 64 || y > 64) return false;
  const cx = Math.min(Math.max(x, r), 64 - r);
  const cy = Math.min(Math.max(y, r), 64 - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

/** Colour of the emblem at (x, y) in the 64-unit box, or null where it is transparent. */
function sample(x: number, y: number, full: boolean): Rgb | null {
  if (!full && !inRounded(x, y, 10)) return null;
  if (inside(upper, x, y)) return UPPER;
  if (inside(lower, x, y)) return LOWER;
  if (edgeDist(shield, x, y) <= 1.5) return RIM;
  if (inside(shield, x, y)) return SHIELD;
  return BG;
}

/**
 * RGBA pixels of the icon, size × size. `full`: an opaque square (maskable icon, iOS), the emblem shrunk into the
 * centre so that the launcher's mask never cuts it; else the rounded square of the favicon on transparency.
 */
export function iconPixels(size: number, full: boolean): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const ss = 3;
  const zoom = full ? 0.78 : 1;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = ((px + (sx + 0.5) / ss) / size) * 64;
          const v = ((py + (sy + 0.5) / ss) / size) * 64;
          const c = sample(32 + (u - 32) / zoom, 32 + (v - 32) / zoom, full);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a++;
        }
      }
      const o = (py * size + px) * 4;
      if (a) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round((a / (ss * ss)) * 255);
    }
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** PNG file of RGBA pixels (8 bits per channel, no filter). */
export function encodePng(rgba: Uint8Array, w: number, h: number): Buffer {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

/** Icon files the manifest and index.html name: path → PNG. */
export const ICONS: readonly { file: string; size: number; full: boolean }[] = [
  { file: "icon-192.png", size: 192, full: false },
  { file: "icon-512.png", size: 512, full: false },
  { file: "icon-maskable-512.png", size: 512, full: true },
  { file: "apple-touch-icon.png", size: 180, full: true },
];

export const iconPng = (size: number, full: boolean): Buffer => encodePng(iconPixels(size, full), size, size);
