import { TAU, type Vec } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { REGIONS, RODS, STORM, STORM_SPOTS } from "../data/regions.ts";
import { foeDamage, xpNeeded } from "../data/tuning.ts";
import { levelAt } from "../data/zones.ts";
import { damageFoe, hurtPlayer } from "./combat.ts";
import { dropPlan } from "./industry.ts";
import { gainXp } from "./progress.ts";
import { shipStats } from "./ship.ts";
import type { GameState } from "./state.ts";

/**
 * The Storm: out of the lightning rods' reach the shield no longer recharges and lightning falls where the ship is
 * heading, marked on the ground just before. A few relics surface each day between the rods.
 */

const { at, radius } = REGIONS[3];

export const inStormAt = (x: number, y: number): boolean => Math.hypot(x - at.x, y - at.y) < radius;

/** The rod that shelters a point, if any. */
export const rodNear = (x: number, y: number): Vec | undefined =>
  RODS.find((r) => Math.hypot(x - r.x, y - r.y) < STORM.shelter);

/** The day's relics, as indices in STORM_SPOTS. */
export function stormRelics(day: number): number[] {
  if (day <= 0) return [];
  const rng = mulberry32(Math.imul(day, 48271) + 5);
  const pool = STORM_SPOTS.map((_, i) => i);
  return Array.from({ length: STORM.relics }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}

/** Today's relics not decoded yet. */
export const openRelics = (s: GameState): number[] => {
  const done = s.progress.storm.day === s.today ? s.progress.storm.done : [];
  return stormRelics(s.today).filter((i) => !done.includes(i));
};

function strike(s: GameState, x: number, y: number): void {
  // A rod draws the lightning that falls near it.
  const rod = RODS.find((r) => Math.hypot(x - r.x, y - r.y) < STORM.shelter + STORM.radius);
  s.strikes.push({ x: rod?.x ?? x, y: rod?.y ?? y, t: STORM.warn + s.rng() * 0.25, rod: !!rod });
}

function volley(s: GameState): void {
  const pl = s.player;
  const jitter = () => (s.rng() - 0.5) * 2 * STORM.aim;
  strike(s, pl.x + pl.vx * STORM.warn + jitter(), pl.y + pl.vy * STORM.warn + jitter());
  for (let i = 1; i < STORM.strikes; i++) {
    const a = s.rng() * TAU;
    const d = 180 + s.rng() * 260;
    strike(s, pl.x + Math.cos(a) * d, pl.y + Math.sin(a) * d);
  }
}

function fall(s: GameState, x: number, y: number, rod: boolean): void {
  s.events.push({ type: "lightning", x, y, rod });
  if (rod) return;
  const pl = s.player;
  if (Math.hypot(pl.x - x, pl.y - y) < STORM.radius + shipStats(s.progress).radius * 0.5)
    hurtPlayer(s, STORM.damage * foeDamage(levelAt(Math.hypot(x, y))));
  // It strikes the foes too: a pilot can lead them under it.
  for (const f of s.foes)
    if (Math.hypot(f.x - x, f.y - y) < STORM.radius && damageFoe(s, f, f.max * STORM.foes))
      s.foes = s.foes.filter((o) => o !== f);
}

function takeRelic(s: GameState, index: number): void {
  const p = s.progress;
  const L = STORM.loot;
  const spot = STORM_SPOTS[index];
  const credits = L.credits * p.level;
  const parts = L.parts + Math.floor(p.level / 10);
  if (p.storm.day !== s.today) p.storm = { day: s.today, done: [] };
  p.storm.done.push(index);
  p.insignes += L.insignes;
  p.credits += credits;
  p.parts += parts;
  s.relic = null;
  s.events.push({ type: "stormRelic", index, x: spot.x, y: spot.y });
  s.events.push({
    type: "toast",
    text: `Relique de l'Orage : +${L.insignes} insignes · +${credits} crédits · +${parts} pièces`,
  });
  dropPlan(s, "relic");
  gainXp(s, Math.round(xpNeeded(p.level) * L.xp));
}

function stepRelic(s: GameState, dt: number): void {
  const pl = s.player;
  const i = openRelics(s).find(
    (k) => Math.hypot(pl.x - STORM_SPOTS[k].x, pl.y - STORM_SPOTS[k].y) < STORM.reach * (s.relic?.index === k ? 2 : 1),
  );
  if (i === undefined) {
    s.relic = null;
    return;
  }
  if (s.relic?.index !== i) s.relic = { index: i, t: 0 };
  // Dodging pauses the work, leaving twice as far loses it.
  if (Math.hypot(pl.x - STORM_SPOTS[i].x, pl.y - STORM_SPOTS[i].y) > STORM.reach) return;
  s.relic.t += dt;
  if (s.relic.t >= STORM.time) takeRelic(s, i);
}

export function stepStorm(s: GameState, dt: number): void {
  const pl = s.player;
  for (const k of s.strikes) k.t -= dt;
  const due = s.strikes.filter((k) => k.t <= 0);
  s.strikes = s.strikes.filter((k) => k.t > 0);
  for (const k of due) fall(s, k.x, k.y, k.rod);
  const inside = pl.dead <= 0 && inStormAt(pl.x, pl.y);
  s.ionized = inside && !rodNear(pl.x, pl.y);
  if (!inside || s.jump) {
    s.relic = null;
    return;
  }
  stepRelic(s, dt);
  if (!s.ionized) return;
  s.strikeT -= dt;
  if (s.strikeT > 0) return;
  const depth = 1 - Math.hypot(pl.x - at.x, pl.y - at.y) / radius;
  s.strikeT = STORM.every - STORM.rush * depth + s.rng() * 0.8;
  volley(s);
}
