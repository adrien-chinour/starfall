import { TAU } from "../core/math.ts";
import type { Rng } from "../core/rng.ts";
import { RELAY } from "../data/quest.ts";
import { WORLD } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";

export interface Rock {
  x: number;
  y: number;
  r: number;
  /** Visual variant; wrecks are hull fragments of the Fall, found past the first ring. */
  kind: "rock" | "wreck";
  variant: number;
  rot: number;
  spin: number;
  tilt: number;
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
    rocks.push({ x, y, r, kind, variant, rot, spin, tilt });
  }
  return rocks;
}

/** Collision radius used by physics; visuals are slightly larger. */
export const rockRadius = (r: Rock): number => r.r * 0.85;
