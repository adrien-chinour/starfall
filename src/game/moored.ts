import { angDiff, type Vec } from "../core/math.ts";
import { MOORED, type Moored } from "../data/showcase.ts";
import { stationHidden } from "./progress.ts";
import type { GameState, Progress } from "./state.ts";

/** Room the autopilot leaves between the ship and a moored one, u. */
const CLEARANCE = 14;
/** Distance ahead at which the autopilot starts going around, u. */
const LOOKAHEAD = 420;

const EARLY = MOORED.filter((m) => m.station !== "envers");
/** Ships moored in the stations that exist for this pilot. */
const mooredFor = (p: Progress): readonly Moored[] => (stationHidden(p, "envers") ? EARLY : MOORED);

/** Point of a moored ship's axis closest to p. */
function closest(m: Moored, p: Vec): Vec {
  const ux = Math.cos(m.a);
  const uy = Math.sin(m.a);
  const t = Math.max(-m.half, Math.min(m.half, (p.x - m.x) * ux + (p.y - m.y) * uy));
  return { x: m.x + ux * t, y: m.y + uy * t };
}

/** Half-size of a hull heading `a`, seen along the direction `n`: long by the nose, narrow by the flank. */
const extent = (length: number, radius: number, a: number, n: number): number =>
  Math.hypot(Math.cos(a - n) * length * 0.5, Math.sin(a - n) * radius);

/** Keeps the pilot's ship out of the ships moored in the cities: it slides along them, without damage. */
export function collideMoored(s: GameState, length: number, radius: number): void {
  const pl = s.player;
  for (const m of mooredFor(s.progress)) {
    if (Math.abs(pl.x - m.x) > 260 || Math.abs(pl.y - m.y) > 260) continue;
    const c = closest(m, pl);
    const d = Math.hypot(pl.x - c.x, pl.y - c.y);
    // Dead centre (an old save, a jump): out by the flank.
    const n = d > 0.01 ? Math.atan2(pl.y - c.y, pl.x - c.x) : m.a + Math.PI / 2;
    const min = m.r + extent(length, radius, pl.a, n);
    if (d >= min) continue;
    const nx = Math.cos(n);
    const ny = Math.sin(n);
    pl.x = c.x + nx * min;
    pl.y = c.y + ny * min;
    const vn = pl.vx * nx + pl.vy * ny;
    if (vn < 0) {
      pl.vx -= 1.2 * vn * nx;
      pl.vy -= 1.2 * vn * ny;
    }
    // Ordered onto the moored ship itself: stop alongside.
    if (s.dest) {
      const g = closest(m, s.dest);
      if (Math.hypot(s.dest.x - g.x, s.dest.y - g.y) < min + 12) s.dest = null;
    }
  }
}

/** Where to head to reach `dest`: straight there, or past the flank of the moored ship in the way. */
export function detour(s: GameState, dest: Vec, length: number): Vec {
  const p = s.player;
  const dx = dest.x - p.x;
  const dy = dest.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  let best: Vec = dest;
  let near = Infinity;
  for (const m of mooredFor(s.progress)) {
    const r = m.half + m.r + length * 0.5 + CLEARANCE;
    const mx = m.x - p.x;
    const my = m.y - p.y;
    const d = Math.hypot(mx, my);
    const along = (mx * dx + my * dy) / len;
    if (along <= 0 || along - r > Math.min(len, LOOKAHEAD) || d >= near) continue;
    if (Math.hypot(dest.x - m.x, dest.y - m.y) < r) continue;
    const off = (mx * dy - my * dx) / len;
    if (Math.abs(off) >= r) continue;
    near = d;
    // Tangent to the circle around it, on the side the straight line already leans to.
    const to = Math.atan2(my, mx);
    const side = Math.sign(angDiff(Math.atan2(dy, dx), to)) || 1;
    const a = to + side * (d > r ? Math.asin(r / d) : Math.PI / 2);
    best = { x: p.x + Math.cos(a) * 200, y: p.y + Math.sin(a) * 200 };
  }
  return best;
}
