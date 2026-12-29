import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { mulberry32, type Rng } from "../core/rng.ts";
import { makeNoise } from "./noise.ts";

export type Livery =
  | "player"
  | "rust"
  | "boss"
  | "station"
  | "wreck"
  | "chitin"
  | "outpost"
  | "lumen"
  | "stealth"
  | "cinder"
  | "legion"
  | "citadel"
  | "abyss"
  | "mirror";

export interface Palette {
  base: [number, number, number];
  panel: number;
  line: string;
  hi: string;
  seam: string;
  stripe: string;
  grime: number;
}

export const PALETTES: Record<Livery, Palette> = {
  abyss: {
    base: [36, 42, 56],
    panel: 0.07,
    line: "rgba(0,4,8,.85)",
    hi: "rgba(180,255,255,.2)",
    seam: "#7af7ff",
    stripe: "#c0f8ff",
    grime: 0.2,
  },
  /** L'Envers: polished obsidian, no wear at all. */
  mirror: {
    base: [58, 54, 76],
    panel: 0.035,
    line: "rgba(6,4,14,.8)",
    hi: "rgba(230,220,255,.3)",
    seam: "#c9b0ff",
    stripe: "#a89ccc",
    grime: 0,
  },
  legion: {
    base: [62, 64, 76],
    panel: 0.09,
    line: "rgba(8,8,14,.85)",
    hi: "rgba(220,220,255,.16)",
    seam: "#ff2d6f",
    stripe: "#9aa4b8",
    grime: 0.35,
  },
  citadel: {
    base: [150, 156, 162],
    panel: 0.08,
    line: "rgba(24,28,34,.75)",
    hi: "rgba(255,255,255,.22)",
    seam: "#ffb74d",
    stripe: "#c62828",
    grime: 0.4,
  },
  player: {
    base: [188, 198, 210],
    panel: 0.07,
    line: "rgba(30,38,50,.75)",
    hi: "rgba(255,255,255,.28)",
    seam: "#4fc3f7",
    stripe: "#e9b65a",
    grime: 0.3,
  },
  rust: {
    base: [128, 62, 46],
    panel: 0.1,
    line: "rgba(20,8,6,.8)",
    hi: "rgba(255,200,170,.18)",
    seam: "#ff6a2a",
    stripe: "#d9a441",
    grime: 0.55,
  },
  boss: {
    base: [96, 34, 34],
    panel: 0.12,
    line: "rgba(10,2,2,.85)",
    hi: "rgba(255,180,150,.2)",
    seam: "#ff3b2a",
    stripe: "#e9b65a",
    grime: 0.45,
  },
  station: {
    base: [176, 186, 198],
    panel: 0.06,
    line: "rgba(30,38,50,.7)",
    hi: "rgba(255,255,255,.25)",
    seam: "#4fc3f7",
    stripe: "#e9b65a",
    grime: 0.22,
  },
  wreck: {
    base: [92, 98, 108],
    panel: 0.1,
    line: "rgba(10,12,16,.8)",
    hi: "rgba(255,255,255,.12)",
    seam: "#ff7832",
    stripe: "#8a6a3a",
    grime: 0.75,
  },
  chitin: {
    base: [54, 46, 64],
    panel: 0.14,
    line: "rgba(8,4,12,.85)",
    hi: "rgba(220,255,160,.14)",
    seam: "#b8ff3a",
    stripe: "#6a2e8a",
    grime: 0.5,
  },
  outpost: {
    base: [138, 128, 110],
    panel: 0.12,
    line: "rgba(20,16,10,.8)",
    hi: "rgba(255,240,210,.2)",
    seam: "#5fd38d",
    stripe: "#e9b65a",
    grime: 0.6,
  },
  /** Free city of Lumen and its traffic: pale ceramic, teal lights. */
  lumen: {
    base: [168, 176, 184],
    panel: 0.06,
    line: "rgba(28,40,46,.65)",
    hi: "rgba(255,255,255,.3)",
    seam: "#5ff2d6",
    stripe: "#e9b65a",
    grime: 0.18,
  },
  /** Stealth fighters of the nebula: graphite, violet seams. */
  stealth: {
    base: [52, 54, 62],
    panel: 0.1,
    line: "rgba(6,6,10,.85)",
    hi: "rgba(200,180,255,.14)",
    seam: "#b07aff",
    stripe: "#3a3f4a",
    grime: 0.35,
  },
  /** The Forge and Varek's fleet: soot-black iron, ember seams. */
  cinder: {
    base: [70, 58, 52],
    panel: 0.12,
    line: "rgba(10,4,2,.85)",
    hi: "rgba(255,190,140,.16)",
    seam: "#ff8a2a",
    stripe: "#e9b65a",
    grime: 0.6,
  },
};

const canvas = (w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [c, ctx];
};

const tex = (c: HTMLCanvasElement, srgb = true): CanvasTexture => {
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  t.minFilter = LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
};

const rgb = (c: [number, number, number], k: number) =>
  `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;

/** Ship-unit drawing area: textures cover [-S, S] on both axes. */
export const TEX_SPAN = 64;

export type Painter = (c: CanvasRenderingContext2D, rng: Rng) => void;

function panels(
  c: CanvasRenderingContext2D,
  rng: Rng,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  pal: Palette,
): void {
  if (depth > 0 && (w > 40 || h > 40) && rng() < 0.92) {
    if (w > h ? rng() < 0.8 : rng() < 0.2) {
      const k = 0.3 + rng() * 0.4;
      panels(c, rng, x, y, w * k, h, depth - 1, pal);
      panels(c, rng, x + w * k, y, w * (1 - k), h, depth - 1, pal);
    } else {
      const k = 0.3 + rng() * 0.4;
      panels(c, rng, x, y, w, h * k, depth - 1, pal);
      panels(c, rng, x, y + h * k, w, h * (1 - k), depth - 1, pal);
    }
    return;
  }
  c.fillStyle = rgb(pal.base, 1 + (rng() - 0.5) * 2 * pal.panel);
  c.fillRect(x, y, w, h);
  c.strokeStyle = pal.line;
  c.lineWidth = 2;
  c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  c.strokeStyle = pal.hi;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + 3, y + h - 3);
  c.lineTo(x + 3, y + 3);
  c.lineTo(x + w - 3, y + 3);
  c.stroke();
  if (rng() < 0.35 && w > 30 && h > 30) {
    c.fillStyle = "rgba(20,26,34,.55)";
    const n = Math.floor(w / 14);
    for (let i = 1; i < n; i++) {
      c.beginPath();
      c.arc(x + (i * w) / n, y + 6, 1.4, 0, Math.PI * 2);
      c.arc(x + (i * w) / n, y + h - 6, 1.4, 0, Math.PI * 2);
      c.fill();
    }
  }
  if (rng() < 0.12 && w > 50 && h > 24) {
    c.save();
    c.beginPath();
    c.rect(x + 6, y + 6, w - 12, Math.min(18, h - 12));
    c.clip();
    for (let i = -20; i < w + 20; i += 12) {
      c.fillStyle = (i / 12) % 2 === 0 ? pal.stripe : "#1a1a1a";
      c.beginPath();
      c.moveTo(x + i, y + 6);
      c.lineTo(x + i + 6, y + 6);
      c.lineTo(x + i - 12, y + 30);
      c.lineTo(x + i - 18, y + 30);
      c.fill();
    }
    c.restore();
  }
  if (rng() < 0.1 && w > 40 && h > 40) {
    c.fillStyle = "rgba(10,14,20,.6)";
    for (let i = 0; i < 5; i++) c.fillRect(x + 8, y + 10 + i * 6, w * 0.45, 3);
  }
}

/**
 * Albedo and emissive maps for a livery. `decals` and `glow` draw in ship units
 * (nose +x, y down), so the same art lines up with the hull geometry.
 */
export function hullTextures(
  livery: Livery,
  seed: number,
  decals?: Painter,
  glow?: Painter,
  size = 1024,
): { map: Texture; emissive: Texture } {
  const pal = PALETTES[livery];
  const rng = mulberry32(seed);
  const noise = makeNoise(seed);
  const [cv, c] = canvas(size);
  panels(c, rng, 0, 0, size, size, 7, pal);
  const gs = 160;
  const [gv, gc] = canvas(gs);
  const gimg = gc.createImageData(gs, gs);
  for (let y = 0; y < gs; y++) {
    for (let x = 0; x < gs; x++) {
      const i = (y * gs + x) * 4;
      const g = noise.fbm2(x / 14, y / 14, 4);
      const streak = noise.fbm2(x / 40, y / 1.6, 2);
      const k = 1 - pal.grime * Math.max(0, g - 0.45) * 1.6 - pal.grime * 0.35 * Math.max(0, streak - 0.55);
      const v = Math.max(0, Math.min(255, k * 255));
      gimg.data[i] = v;
      gimg.data[i + 1] = v;
      gimg.data[i + 2] = v;
      gimg.data[i + 3] = 255;
    }
  }
  gc.putImageData(gimg, 0, 0);
  c.globalCompositeOperation = "multiply";
  c.imageSmoothingEnabled = true;
  c.drawImage(gv, 0, 0, size, size);
  c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = rng() < 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.04)";
    c.fillRect(rng() * size, rng() * size, 1 + rng() * 3, 1 + rng() * 2);
  }
  c.strokeStyle = "rgba(255,255,255,.08)";
  c.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const l = 10 + rng() * 40;
    const a = (rng() - 0.5) * 0.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  const toUnits = (ctx: CanvasRenderingContext2D) => {
    ctx.setTransform(size / (2 * TEX_SPAN), 0, 0, size / (2 * TEX_SPAN), size / 2, size / 2);
  };
  if (decals) {
    toUnits(c);
    decals(c, rng);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
  const [ev, e] = canvas(size / 2);
  e.fillStyle = "#000";
  e.fillRect(0, 0, size / 2, size / 2);
  if (glow) {
    e.setTransform(size / 2 / (2 * TEX_SPAN), 0, 0, size / 2 / (2 * TEX_SPAN), size / 4, size / 4);
    e.strokeStyle = pal.seam;
    e.fillStyle = pal.seam;
    glow(e, rng);
  }
  return { map: tex(cv), emissive: tex(ev) };
}

/** Soft radial dot used by sprites, particles and flares. */
export function glowTexture(size = 128): Texture {
  const [cv, c] = canvas(size);
  const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,.75)");
  g.addColorStop(0.45, "rgba(255,255,255,.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, size, size);
  return tex(cv, false);
}

/** Elongated bolt: hot core, soft halo, along +x. */
export function boltTexture(): Texture {
  const [cv, c] = canvas(128, 32);
  const g = c.createRadialGradient(80, 16, 0, 80, 16, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,.7)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.setTransform(1, 0, 0, 0.25, 0, 12);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return tex(cv, false);
}

/** Flame plume pointing to -x, hot at the nozzle (right edge). */
export function flameTexture(): Texture {
  const [cv, c] = canvas(128, 64);
  for (let i = 0; i < 3; i++) {
    const g = c.createRadialGradient(118, 32, 0, 118, 32, 118);
    g.addColorStop(0, "rgba(255,255,255,.95)");
    g.addColorStop(0.15, "rgba(255,255,255,.6)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.save();
    c.translate(118, 32);
    c.scale(1, 0.22 + i * 0.08);
    c.translate(-118, -32);
    c.fillStyle = g;
    c.globalAlpha = 0.5;
    c.fillRect(0, -200, 128, 464);
    c.restore();
  }
  return tex(cv, false);
}

export function ringTexture(): Texture {
  const [cv, c] = canvas(256);
  const g = c.createRadialGradient(128, 128, 90, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.7, "rgba(255,255,255,.9)");
  g.addColorStop(0.8, "rgba(255,255,255,.4)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return tex(cv, false);
}

/** Deep-space backdrop: layered nebula clouds, dust lanes and faint star clusters. */
export function nebulaTexture(seed: number, size = 2048): Texture {
  const [cv, c] = canvas(size);
  const low = 384;
  const [lv, lc] = canvas(low);
  const noise = makeNoise(seed);
  const rng = mulberry32(seed);
  const img = lc.createImageData(low, low);
  const d = img.data;
  const step = 1;
  const cols: [number, number, number][] = [
    [40, 70, 160],
    [90, 40, 140],
    [20, 120, 140],
    [150, 70, 60],
  ];
  for (let y = 0; y < low; y += step) {
    for (let x = 0; x < low; x += step) {
      const u = x / low;
      const v = y / low;
      const w1 = noise.fbm2(u * 3.2, v * 3.2, 5);
      const w2 = noise.fbm2(u * 2.1 + 7, v * 2.1 + 3, 5);
      const w3 = noise.fbm2(u * 5 + 13, v * 5 + 11, 4);
      const lane = Math.max(0, noise.fbm2(u * 6 + 21, v * 6 + 2, 4) - 0.5) * 2.4;
      const a = Math.max(0, w1 - 0.5) * 3;
      const b = Math.max(0, w2 - 0.52) * 2.8;
      const t = Math.max(0, w3 - 0.55) * 2;
      const dim = Math.max(0, 1 - lane);
      let r = 3 + (cols[0][0] * a + cols[1][0] * b + cols[2][0] * t * a + cols[3][0] * t * b) * dim;
      let g = 5 + (cols[0][1] * a + cols[1][1] * b + cols[2][1] * t * a + cols[3][1] * t * b) * dim;
      let bl = 10 + (cols[0][2] * a + cols[1][2] * b + cols[2][2] * t * a + cols[3][2] * t * b) * dim;
      r = Math.min(255, r);
      g = Math.min(255, g);
      bl = Math.min(255, bl);
      for (let yy = 0; yy < step; yy++) {
        for (let xx = 0; xx < step; xx++) {
          const i = ((y + yy) * low + x + xx) * 4;
          d[i] = r;
          d[i + 1] = g;
          d[i + 2] = bl;
          d[i + 3] = 255;
        }
      }
    }
  }
  lc.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "high";
  c.drawImage(lv, 0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = rng() < 0.97 ? 0.6 + rng() * 0.8 : 1.4 + rng() * 1.6;
    c.fillStyle = `rgba(${200 + rng() * 55},${210 + rng() * 45},255,${0.3 + rng() * 0.6})`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  const t = tex(cv);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Equirectangular gas giant with turbulent bands and a storm. */
export function planetTexture(seed: number, palette: [number, number, number][], W = 1024, H = 512): Texture {
  const [cv, out] = canvas(W, H);
  const w = 384;
  const h = 192;
  const [lv, c] = canvas(w, h);
  const noise = makeNoise(seed);
  const img = c.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      const a = u * Math.PI * 2;
      const nx = Math.cos(a) * 1.6;
      const nz = Math.sin(a) * 1.6;
      const turb = noise.fbm3(nx, v * 6, nz, 5);
      const band = Math.min(
        1,
        Math.max(0, Math.sin(v * 24 + turb * 0.9) * 0.4 + Math.sin(v * 88 + turb * 2.2) * 0.12 + 0.5),
      );
      const k = band * (palette.length - 1);
      const i0 = Math.floor(k);
      const f = k - i0;
      const p0 = palette[i0];
      const p1 = palette[Math.min(palette.length - 1, i0 + 1)];
      const shade = 0.85 + turb * 0.3;
      const i = (y * w + x) * 4;
      d[i] = (p0[0] + (p1[0] - p0[0]) * f) * shade;
      d[i + 1] = (p0[1] + (p1[1] - p0[1]) * f) * shade;
      d[i + 2] = (p0[2] + (p1[2] - p0[2]) * f) * shade;
      d[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  const g = c.createRadialGradient(w * 0.62, h * 0.6, 0, w * 0.62, h * 0.6, w * 0.035);
  g.addColorStop(0, "rgba(255,240,220,.55)");
  g.addColorStop(0.6, "rgba(200,120,90,.35)");
  g.addColorStop(1, "rgba(200,120,90,0)");
  c.save();
  c.translate(w * 0.62, h * 0.6);
  c.scale(1.8, 1);
  c.translate(-w * 0.62, -h * 0.6);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.restore();
  out.imageSmoothingEnabled = true;
  out.imageSmoothingQuality = "high";
  out.drawImage(lv, 0, 0, W, H);
  return tex(cv);
}

/** Solar panel cells: blue grid with glints. */
export function solarTexture(): Texture {
  const [cv, c] = canvas(256, 128);
  c.fillStyle = "#0c1a33";
  c.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 16; x++) {
      const g = c.createLinearGradient(x * 16, y * 16, x * 16 + 16, y * 16 + 16);
      g.addColorStop(0, "#1d3f7a");
      g.addColorStop(1, "#0e2350");
      c.fillStyle = g;
      c.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    }
  }
  c.fillStyle = "rgba(200,220,255,.5)";
  c.fillRect(0, 63, 256, 2);
  return tex(cv);
}

/** Soft puff of ash: a lumpy radial blob, white, alpha only; tinted by the sprite material. */
export function smokeTexture(seed: number, size = 256): Texture {
  const [cv, c] = canvas(size);
  const noise = makeNoise(seed);
  const img = c.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1;
      const v = (y / size) * 2 - 1;
      const r = Math.hypot(u, v);
      const n = noise.fbm2(x / 38, y / 38, 5);
      const a = Math.max(0, 1 - r * (1.05 + (0.5 - n) * 0.9)) ** 1.6 * (0.55 + n * 0.6);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.max(0, Math.min(255, a * 255));
    }
  }
  c.putImageData(img, 0, 0);
  return tex(cv, false);
}

/** A torn banner in shades of white, tinted by its material: hem, three claw marks, shredded foot. */
export function bannerTexture(seed: number): Texture {
  const [cv, c] = canvas(128);
  const rng = mulberry32(seed);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(128, 0);
  for (let i = 0; i <= 8; i++) c.lineTo(128 - i * 16, i % 2 ? 84 + rng() * 16 : 108 + rng() * 20);
  c.closePath();
  c.clip();
  c.fillStyle = "#8a8a8a";
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    c.fillStyle = `rgba(0,0,0,${0.05 + rng() * 0.15})`;
    c.fillRect(rng() * 128, 0, 2 + rng() * 7, 128);
  }
  c.fillStyle = "#1a1a1a";
  c.fillRect(0, 0, 128, 12);
  c.strokeStyle = "#ffffff";
  c.lineWidth = 11;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(48 + i * 26, 26);
    c.quadraticCurveTo(34 + i * 26, 54, 22 + i * 26, 78);
    c.stroke();
  }
  return tex(cv);
}
