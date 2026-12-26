import { TAU, type Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import {
  BEACONS,
  CITADEL,
  DESTINATIONS,
  FORGE,
  HIVE,
  HURLANT,
  KAPPA,
  LINE,
  LUMEN,
  MINEFIELDS,
  PHARE,
  PYLON_RING,
  RELAY,
  RIFTS,
  SENTINEL_RING,
  VIGILANT,
  WELL,
} from "../data/quest.ts";
import { HOLD, RIFT, WORLD } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";

export interface Rock {
  x: number;
  y: number;
  r: number;
  /** Visual kind; wrecks are hull fragments of the Fall, found past the first ring; cinders fill the nebula. */
  kind: "rock" | "wreck" | "vigilant" | "cinder" | "forge" | "crystal";
  variant: number;
  rot: number;
  spin: number;
  tilt: number;
}

/** A fixed hostile post: abandoned turret on a large wreck, swarm nest, or shield pylon of the Forge. */
export interface Site {
  kind: "turret" | "nest" | "pylon" | "mine" | "sentinel";
  x: number;
  y: number;
  /** Turrets guarding the Vigilant. */
  vigilant: boolean;
}

/** Ash cloud of the nebula: inside, radars see less far. */
export interface Cloud {
  x: number;
  y: number;
  r: number;
  seed: number;
}

export const VIGILANT_RADIUS = 150;
export const FORGE_RADIUS = 190;

/**
 * Places that must stay clear of debris: stations, relay, jump arrivals, the hive. Frozen with the chapter 2
 * layout: changing it would move every rock of the first two rings.
 */
const CLEAR: readonly [Vec, number][] = [
  [RELAY, 260],
  [KAPPA, 420],
  [HIVE, 320],
  [VIGILANT, VIGILANT_RADIUS + 140],
  ...DESTINATIONS.filter((d) => ["origin", "sigma", "kappa", "vigilant"].includes(d.id)).map((d): [Vec, number] => [
    d.at,
    160,
  ]),
];

/** Landmarks added since: the field is generated as before, then cleared around them. */
const LATE_CLEAR: readonly [Vec, number][] = [
  [LUMEN, 1100],
  [FORGE, PYLON_RING + 140],
  ...BEACONS.map((b): [Vec, number] => [b, 240]),
  ...DESTINATIONS.filter((d) => d.id === "lumen" || d.id === "forge" || d.id === "citadel").map((d): [Vec, number] => [
    d.at,
    180,
  ]),
  [CITADEL, 900],
  ...LINE.map((p): [Vec, number] => [p, HOLD.radius + 60]),
  [HURLANT, 520],
  [PHARE, 700],
  ...DESTINATIONS.filter((d) => d.id === "phare").map((d): [Vec, number] => [d.at, 180]),
  ...RIFTS.map((p): [Vec, number] => [p, RIFT.probe + 40]),
  [WELL, SENTINEL_RING + 160],
];

const lateBlocked = (x: number, y: number, r: number): boolean =>
  LATE_CLEAR.some(([p, c]) => Math.hypot(x - p.x, y - p.y) < c + r);

const blocked = (x: number, y: number, r: number): boolean =>
  CLEAR.some(([p, c]) => Math.hypot(x - p.x, y - p.y) < c + r);

function piece(rng: Rng, x: number, y: number, r: number, kind: Rock["kind"]): Rock {
  return {
    x,
    y,
    r,
    kind,
    variant: Math.floor(rng() * 6),
    rot: rng() * TAU,
    spin: (rng() - 0.5) * 0.2,
    tilt: rng() * TAU,
  };
}

/** Deterministic asteroid and wreck field. Same seed, same field. */
export function generateRocks(rng: Rng, count: number = WORLD.rocks): Rock[] {
  const rocks: Rock[] = [];
  const reach = ZONES[1].outer + 800;
  while (rocks.length < count) {
    const a = rng() * TAU;
    const d = 520 + Math.sqrt(rng()) * (reach - 520);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const r = 16 + rng() * 44;
    const kind = d > ZONES[0].outer && rng() < 0.45 ? "wreck" : "rock";
    const variant = Math.floor(rng() * 6);
    const rot = rng() * TAU;
    const spin = (rng() - 0.5) * 0.2;
    const tilt = rng() * TAU;
    if (Math.hypot(x - RELAY.x, y - RELAY.y) < 260 + r) continue;
    // The first ring keeps its original layout; later additions only clear their own landmarks.
    if (d > ZONES[0].outer && blocked(x, y, r)) continue;
    rocks.push({ x, y, r, kind, variant, rot, spin, tilt });
  }
  return rocks;
}

export interface Field {
  rocks: Rock[];
  sites: Site[];
  clouds: Cloud[];
}

/** Uniform point in the ring between radii lo and hi. */
function ringPoint(rng: Rng, lo: number, hi: number): Vec {
  const a = rng() * TAU;
  const d = Math.sqrt(lo * lo + rng() * (hi * hi - lo * lo));
  return { x: Math.cos(a) * d, y: Math.sin(a) * d };
}

/** The ash nebula, from a third seed: ash clouds, cinder rocks, the Forge and its shield pylons. */
function generateNebula(seed: number, rocks: Rock[], sites: Site[]): Cloud[] {
  const rng = mulberry32(seed + 2);
  const lo = ZONES[2].inner + 150;
  const hi = ZONES[2].outer - 150;
  const clouds: Cloud[] = [];
  for (let tries = 0; clouds.length < 36 && tries < 400; tries++) {
    const p = ringPoint(rng, lo + 200, hi - 200);
    const r = 380 + rng() * 420;
    if (BEACONS.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < r + 160)) continue;
    if (clouds.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < (c.r + r) * 0.8)) continue;
    clouds.push({ x: p.x, y: p.y, r, seed: Math.floor(rng() * 1e6) });
  }
  for (let i = 0; i < 380; i++) {
    const p = ringPoint(rng, lo, hi);
    const r = 14 + rng() * 46;
    if (!lateBlocked(p.x, p.y, r)) rocks.push(piece(rng, p.x, p.y, r, "cinder"));
  }
  for (let c = 0; c < 28; c++) {
    const cp = ringPoint(rng, lo + 300, hi - 300);
    const n = 6 + Math.floor(rng() * 8);
    for (let i = 0; i < n; i++) {
      const pa = rng() * TAU;
      const pd = Math.sqrt(rng()) * 340;
      const x = cp.x + Math.cos(pa) * pd;
      const y = cp.y + Math.sin(pa) * pd;
      const r = 10 + rng() * 34;
      if (!lateBlocked(x, y, r)) rocks.push(piece(rng, x, y, r, "cinder"));
    }
  }
  rocks.push(piece(rng, FORGE.x, FORGE.y, FORGE_RADIUS, "forge"));
  for (const b of [-1.9, 0.2, 2.3])
    sites.push({
      kind: "pylon",
      x: FORGE.x + Math.cos(b) * PYLON_RING,
      y: FORGE.y + Math.sin(b) * PYLON_RING,
      vigilant: false,
    });
  return clouds;
}

/** The Frontier, from a fourth seed: sparse rocks and battle debris, and the Black Fleet's minefields. */
function generateFrontier(seed: number, rocks: Rock[], sites: Site[]): void {
  const rng = mulberry32(seed + 3);
  const lo = ZONES[3].inner + 150;
  const hi = ZONES[3].outer - 150;
  for (let i = 0; i < 300; i++) {
    const p = ringPoint(rng, lo, hi);
    const r = 14 + rng() * 50;
    const kind = rng() < 0.3 ? "wreck" : "rock";
    if (!lateBlocked(p.x, p.y, r)) rocks.push(piece(rng, p.x, p.y, r, kind));
  }
  for (const m of MINEFIELDS)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + rng() * 0.5;
      const d = 120 + rng() * 380;
      sites.push({ kind: "mine", x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vigilant: false });
    }
}

/** The Abyss, from a fifth seed: dark crystal rocks, rare old wrecks, and the Well's three sentinels. */
function generateAbyss(seed: number, rocks: Rock[], sites: Site[]): void {
  const rng = mulberry32(seed + 4);
  const lo = ZONES[4].inner + 150;
  const hi = ZONES[4].outer - 150;
  for (let i = 0; i < 340; i++) {
    const p = ringPoint(rng, lo, hi);
    const r = 12 + rng() * 54;
    const kind = rng() < 0.15 ? "wreck" : "crystal";
    if (!lateBlocked(p.x, p.y, r)) rocks.push(piece(rng, p.x, p.y, r, kind));
  }
  for (const b of [-2.0, 0.1, 2.2])
    sites.push({
      kind: "sentinel",
      x: WELL.x + Math.cos(b) * SENTINEL_RING,
      y: WELL.y + Math.sin(b) * SENTINEL_RING,
      vigilant: false,
    });
}

/**
 * The whole field: the original scatter, then the debris field's own content from a second seed, so that the
 * first ring never moves: clouds of debris, large hulks carrying turrets, the Vigilant, and swarm nests.
 */
export function generateField(seed: number = WORLD.seed): Field {
  const rocks = generateRocks(mulberry32(seed));
  const rng = mulberry32(seed + 1);
  const sites: Site[] = [];
  const inner = ZONES[1].inner + 250;
  const outer = ZONES[1].outer - 150;

  // Clouds of debris around the ring.
  for (let c = 0; c < 44; c++) {
    const a = rng() * TAU;
    const d = inner + rng() * (outer - inner);
    const cx = Math.cos(a) * d;
    const cy = Math.sin(a) * d;
    const n = 6 + Math.floor(rng() * 9);
    for (let i = 0; i < n; i++) {
      const pa = rng() * TAU;
      const pd = Math.sqrt(rng()) * 360;
      const x = cx + Math.cos(pa) * pd;
      const y = cy + Math.sin(pa) * pd;
      const r = 9 + rng() * 32;
      if (blocked(x, y, r)) continue;
      rocks.push(piece(rng, x, y, r, rng() < 0.7 ? "wreck" : "rock"));
    }
  }

  // Large hulks, each guarded by one or two abandoned turrets.
  let hulks = 0;
  for (let tries = 0; hulks < 13 && tries < 200; tries++) {
    const a = rng() * TAU;
    const d = inner + 350 + rng() * (outer - inner - 500);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const r = 70 + rng() * 40;
    if (blocked(x, y, r + 500) || sites.some((st) => Math.hypot(st.x - x, st.y - y) < 900)) continue;
    rocks.push(piece(rng, x, y, r, "wreck"));
    hulks++;
    const turrets = rng() < 0.5 ? 1 : 2;
    const ta = rng() * TAU;
    for (let t = 0; t < turrets; t++) {
      const b = ta + t * Math.PI * (0.7 + rng() * 0.6);
      sites.push({ kind: "turret", x: x + Math.cos(b) * (r + 30), y: y + Math.sin(b) * (r + 30), vigilant: false });
    }
  }

  // The Vigilant and the three turrets left on it.
  rocks.push(piece(rng, VIGILANT.x, VIGILANT.y, VIGILANT_RADIUS, "vigilant"));
  for (const b of [-2.2, 0.4, 2.4]) {
    sites.push({
      kind: "turret",
      x: VIGILANT.x + Math.cos(b) * (VIGILANT_RADIUS + 40),
      y: VIGILANT.y + Math.sin(b) * (VIGILANT_RADIUS + 40),
      vigilant: true,
    });
  }

  // Swarm nests, gathered on the hive's side of the ring.
  const ha = Math.atan2(HIVE.y, HIVE.x);
  let nests = 0;
  for (let tries = 0; nests < 6 && tries < 300; tries++) {
    const a = ha + (rng() - 0.5) * 2.4;
    const d = 5200 + rng() * 2500;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (blocked(x, y, 450) || sites.some((st) => Math.hypot(st.x - x, st.y - y) < 1100)) continue;
    sites.push({ kind: "nest", x, y, vigilant: false });
    nests++;
  }

  // Clear the landmarks added since chapter 2, then add the nebula.
  const early = rocks.filter((r) => !lateBlocked(r.x, r.y, r.r));
  const posts = sites.filter((st) => !lateBlocked(st.x, st.y, 300));
  const clouds = generateNebula(seed, early, posts);
  generateFrontier(seed, early, posts);
  generateAbyss(seed, early, posts);

  // Nothing may sit on a site.
  const kept = early.filter(
    (r) =>
      r.kind === "vigilant" ||
      r.kind === "forge" ||
      !posts.some((st) => Math.hypot(st.x - r.x, st.y - r.y) < r.r + (st.kind === "nest" ? 70 : 28)),
  );
  return { rocks: kept, sites: posts, clouds };
}

/** Ash cloud containing a point, if any. */
export const cloudAt = (clouds: readonly Cloud[], x: number, y: number): Cloud | undefined =>
  clouds.find((c) => Math.hypot(x - c.x, y - c.y) < c.r);

/** Collision radius used by physics; visuals are slightly larger. */
export const rockRadius = (r: Rock): number => r.r * 0.85;

/** Uniform grid over the rocks, so that collisions only test nearby ones. */
export interface RockGrid {
  cell: number;
  maxR: number;
  cells: Map<number, number[]>;
}

const key = (ix: number, iy: number): number => (ix + 512) * 1024 + (iy + 512);

export function buildGrid(rocks: readonly Rock[], cell = 256): RockGrid {
  const cells = new Map<number, number[]>();
  let maxR = 0;
  rocks.forEach((r, i) => {
    maxR = Math.max(maxR, rockRadius(r));
    const k = key(Math.floor(r.x / cell), Math.floor(r.y / cell));
    const list = cells.get(k);
    if (list) list.push(i);
    else cells.set(k, [i]);
  });
  return { cell, maxR, cells };
}

/** Calls fn for every rock whose centre may lie within `reach` + its radius of (x, y). Stops when fn returns true. */
export function rocksNear(
  grid: RockGrid,
  rocks: readonly Rock[],
  x: number,
  y: number,
  reach: number,
  fn: (r: Rock, i: number) => boolean | void,
): void {
  const span = reach + grid.maxR;
  const x0 = Math.floor((x - span) / grid.cell);
  const x1 = Math.floor((x + span) / grid.cell);
  const y0 = Math.floor((y - span) / grid.cell);
  const y1 = Math.floor((y + span) / grid.cell);
  for (let ix = x0; ix <= x1; ix++)
    for (let iy = y0; iy <= y1; iy++) {
      const list = grid.cells.get(key(ix, iy));
      if (!list) continue;
      for (const i of list) {
        const r = rocks[i];
        if (r && fn(r, i) === true) return;
      }
    }
}
