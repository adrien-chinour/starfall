import { TAU, type Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import { DESTINATIONS, HIVE, KAPPA, RELAY, VIGILANT } from "../data/quest.ts";
import { WORLD } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";

export interface Rock {
  x: number;
  y: number;
  r: number;
  /** Visual kind; wrecks are hull fragments of the Fall, found past the first ring. */
  kind: "rock" | "wreck" | "vigilant";
  variant: number;
  rot: number;
  spin: number;
  tilt: number;
}

/** A fixed hostile post: abandoned turret on a large wreck, or swarm nest. */
export interface Site {
  kind: "turret" | "nest";
  x: number;
  y: number;
  /** Turrets guarding the Vigilant. */
  vigilant: boolean;
}

export const VIGILANT_RADIUS = 150;

/** Places that must stay clear of debris: stations, relay, jump arrivals, the hive. */
const CLEAR: readonly [Vec, number][] = [
  [RELAY, 260],
  [KAPPA, 420],
  [HIVE, 320],
  [VIGILANT, VIGILANT_RADIUS + 140],
  ...DESTINATIONS.map((d): [Vec, number] => [d.at, 160]),
];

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

  // Nothing may sit on a site.
  const kept = rocks.filter(
    (r) =>
      r.kind === "vigilant" ||
      !sites.some((st) => Math.hypot(st.x - r.x, st.y - r.y) < r.r + (st.kind === "nest" ? 70 : 28)),
  );
  return { rocks: kept, sites };
}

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
