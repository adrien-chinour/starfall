import { angDiff, TAU, type Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import {
  BEACONS,
  CARRIERES,
  CARRIERES_RELAY,
  CIMETIERE,
  CITADEL,
  DESTINATIONS,
  ENVERS,
  FORGE,
  GHOST,
  HIVE,
  HURLANT,
  KAPPA,
  LINE,
  LUMEN,
  MINEFIELDS,
  MIROIR,
  MIRROR_SENTINELS,
  PHARE,
  PRISMS,
  PYLON_RING,
  RELAY,
  RIFTS,
  SENTINEL_RING,
  VIGILANT,
  WELL,
} from "../data/quest.ts";
import { CRUISER, CRUISERS, cruiserHalf, FIEFS, QUARRY, REGIONS, RODS, STORM, STORM_SPOTS } from "../data/regions.ts";
import { HOLD, RIFT, WORLD } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";

export interface Rock {
  x: number;
  y: number;
  r: number;
  /**
   * Visual kind; wrecks are hull fragments of the Fall, found past the first ring; cinders fill the nebula. A vein is a rich
   * rock of the Quarries; hull and cargo are the solid parts of the Fleet's cruisers, the cargo bays hold salvage.
   */
  kind: "rock" | "wreck" | "vigilant" | "cinder" | "forge" | "crystal" | "vein" | "hull" | "cargo";
  /** Cruiser of the Graveyard it belongs to (index in CRUISERS), and whether it is the bow. */
  cruiser?: number;
  bow?: boolean;
  variant: number;
  rot: number;
  spin: number;
  tilt: number;
}

/** A fixed hostile post: abandoned turret on a large wreck, swarm nest, or shield pylon of the Forge. */
export interface Site {
  kind: "turret" | "nest" | "pylon" | "mine" | "sentinel" | "prism";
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

/** Room left between a rock and the edge of the others, u, or -1 when it overlaps one. */
const roomAround = (rocks: readonly Rock[], x: number, y: number, r: number): number =>
  rocks.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.y - y) - o.r - r), Infinity);

/** The Quarries, from a sixth seed: a tight ring of large rocks one can weave through, and rich veins. */
function generateQuarry(seed: number): Rock[] {
  const rng = mulberry32(seed + 5);
  const gate = Math.atan2(CARRIERES_RELAY.y - CARRIERES.y, CARRIERES_RELAY.x - CARRIERES.x);
  const out: Rock[] = [];
  const scatter = (n: number, lo: number, hi: number, gap: number, kind: Rock["kind"]) => {
    for (let placed = 0, tries = 0; placed < n && tries < n * 60; tries++) {
      const p = ringPoint(rng, QUARRY.inner, QUARRY.outer);
      const r = lo + rng() * (hi - lo);
      if (Math.abs(angDiff(Math.atan2(p.y, p.x), gate)) < QUARRY.gate) continue;
      const x = CARRIERES.x + p.x;
      const y = CARRIERES.y + p.y;
      if (Math.hypot(x, y) + r > ZONES[1].outer - 60 || roomAround(out, x, y, r) < gap) continue;
      out.push({ ...piece(rng, x, y, r, kind), ...(kind === "vein" ? { spin: 0 } : {}) });
      placed++;
    }
  };
  scatter(QUARRY.big, 75, 140, 115, "rock");
  scatter(QUARRY.veins, 44, 62, 85, "vein");
  scatter(QUARRY.small, 14, 38, 60, "rock");
  return out;
}

/** The Graveyard of the Fleet, from a seventh seed: cruisers broken in two, their turrets, and plain debris. */
function generateGraveyard(seed: number, sites: Site[]): Rock[] {
  const rng = mulberry32(seed + 6);
  const out: Rock[] = [];
  CRUISERS.forEach((c, i) => {
    for (const side of [1, -1] as const) {
      const h = cruiserHalf(c, side);
      for (const d of CRUISER.hull) {
        // The bay next to the break holds the cargo.
        const kind = d === -50 * side ? "cargo" : "hull";
        out.push({
          ...piece(rng, h.x + Math.cos(h.a) * d, h.y + Math.sin(h.a) * d, CRUISER.r, kind),
          cruiser: i,
          bow: side === 1,
        });
      }
      // A turret off the flank of the stern, and of every other bow.
      if (side === 1 && i % 2) continue;
      const flank = h.a + (rng() < 0.5 ? 1 : -1) * (Math.PI / 2);
      sites.push({
        kind: "turret",
        x: h.x + Math.cos(flank) * (CRUISER.r + 45),
        y: h.y + Math.sin(flank) * (CRUISER.r + 45),
        vigilant: false,
      });
    }
  });
  for (let placed = 0, tries = 0; placed < CRUISER.debris && tries < 2000; tries++) {
    const p = ringPoint(rng, 0, REGIONS[1].radius);
    const r = 12 + rng() * 34;
    const x = CIMETIERE.x + p.x;
    const y = CIMETIERE.y + p.y;
    // The passage between two halves stays open.
    if (CRUISERS.some((c) => Math.hypot(c.at.x - x, c.at.y - y) < 190 + r)) continue;
    if (Math.hypot(REGIONS[1].relay.x - x, REGIONS[1].relay.y - y) < 300 + r) continue;
    if (roomAround(out, x, y, r) < 50) continue;
    out.push(piece(rng, x, y, r, "wreck"));
    placed++;
  }
  return out;
}

type Spot = readonly [Vec, number];

const clearOf = (spots: readonly Spot[], x: number, y: number, r: number): boolean =>
  spots.every(([p, c]) => Math.hypot(p.x - x, p.y - y) > c + r);

/** What must stay free of rocks in the Fiefs and in the Storm. */
const FIEF_CLEAR: readonly Spot[] = [[REGIONS[2].relay, 300], ...FIEFS.map((f): Spot => [f.at, 640])];
const STORM_CLEAR: readonly Spot[] = [
  [REGIONS[3].relay, 300],
  ...RODS.map((p): Spot => [p, STORM.shelter + 40]),
  ...STORM_SPOTS.map((p): Spot => [p, STORM.reach + 60]),
];

/** What must stay free of rocks in the Mirror. */
const MIRROR_CLEAR: readonly Spot[] = [
  [MIROIR, SENTINEL_RING + 420],
  [ENVERS, 1150],
  [{ x: ENVERS.x, y: ENVERS.y + 1300 }, 300],
  ...MIRROR_SENTINELS.map((p): Spot => [p, 420]),
  [GHOST, 420],
  ...PRISMS.map((p): Spot => [p, 330]),
];

/** Scatters `n` rocks around a point, clear of `spots` and `gap` apart. */
function scatterRocks(
  rng: Rng,
  out: Rock[],
  spots: readonly Spot[],
  o: { at: Vec; lo: number; hi: number; n: number; r: readonly [number, number]; gap: number; wrecks: number },
): void {
  for (let placed = 0, tries = 0; placed < o.n && tries < o.n * 40; tries++) {
    const p = ringPoint(rng, o.lo, o.hi);
    const r = o.r[0] + rng() * (o.r[1] - o.r[0]);
    const kind = rng() < o.wrecks ? "wreck" : "rock";
    const x = o.at.x + p.x;
    const y = o.at.y + p.y;
    if (!clearOf(spots, x, y, r) || roomAround(out, x, y, r) < o.gap) continue;
    out.push(piece(rng, x, y, r, kind));
    placed++;
  }
}

/** The Fiefs, from an eighth seed: a belt of scrap around every post, and rocks between them. */
function generateFiefs(seed: number): Rock[] {
  const rng = mulberry32(seed + 7);
  const out: Rock[] = [];
  for (const f of FIEFS)
    scatterRocks(rng, out, FIEF_CLEAR, { at: f.at, lo: 660, hi: 1000, n: 16, r: [22, 62], gap: 90, wrecks: 0.75 });
  const { at, radius } = REGIONS[2];
  scatterRocks(rng, out, FIEF_CLEAR, { at, lo: 0, hi: radius, n: 60, r: [16, 70], gap: 120, wrecks: 0.4 });
  return out;
}

/** The Storm, from a ninth seed: rocks to weave around, none near a rod or a relic. */
function generateStorm(seed: number): Rock[] {
  const out: Rock[] = [];
  const { at, radius } = REGIONS[3];
  scatterRocks(mulberry32(seed + 8), out, STORM_CLEAR, {
    at,
    lo: 0,
    hi: radius,
    n: 90,
    r: [18, 85],
    gap: 130,
    wrecks: 0.15,
  });
  return out;
}

/** Lays the regions of the west over the finished field: nothing else moves, what stood in the way goes. */
function layRegions(seed: number, rocks: Rock[], sites: Site[]): Rock[] {
  const [quarry, graveyard] = REGIONS;
  const added = [...generateQuarry(seed), ...generateGraveyard(seed, sites)];
  const frontier = [...generateFiefs(seed), ...generateStorm(seed)];
  const kept = rocks.filter(
    (r) =>
      clearOf(FIEF_CLEAR, r.x, r.y, r.r) &&
      clearOf(STORM_CLEAR, r.x, r.y, r.r) &&
      clearOf(MIRROR_CLEAR, r.x, r.y, r.r) &&
      (Math.hypot(r.x, r.y) < ZONES[3].inner || roomAround(frontier, r.x, r.y, r.r) > 60) &&
      Math.hypot(r.x - quarry.at.x, r.y - quarry.at.y) > quarry.radius + r.r &&
      Math.hypot(r.x - graveyard.relay.x, r.y - graveyard.relay.y) > 300 + r.r &&
      (Math.hypot(r.x - graveyard.at.x, r.y - graveyard.at.y) > graveyard.radius ||
        (roomAround(added, r.x, r.y, r.r) > 50 &&
          !CRUISERS.some((c) => Math.hypot(c.at.x - r.x, c.at.y - r.y) < 190 + r.r))),
  );
  for (const p of PRISMS) sites.push({ kind: "prism", x: p.x, y: p.y, vigilant: false });
  return [...kept, ...added, ...frontier];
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
  const all = layRegions(seed, early, posts);

  // Nothing may sit on a site.
  const kept = all.filter(
    (r) =>
      r.kind === "vigilant" ||
      r.kind === "forge" ||
      r.cruiser !== undefined ||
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
