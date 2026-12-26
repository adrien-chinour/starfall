import { dropPlan } from "./industry.ts";
import { TAU } from "../core/math.ts";
import { ROSTER } from "../data/contracts.ts";
import { ROVERS } from "../data/endgame.ts";
import { QUEST } from "../data/quest.ts";
import { levelAt, ZONES, zoneIndexAt } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { nameFoe } from "./contracts.ts";
import { inSafeZone } from "./foes.ts";
import { flightLimit } from "./player.ts";
import { missionDone } from "./progress.ts";
import type { Foe, FoeType, GameState, Progress } from "./state.ts";

/**
 * Roaming bosses: once a zone's chapter is over, every ROVERS.every seconds of flight in it a roll may raise its
 * boss, with an escort of elites. It wanders until the pilot comes close, gives up past ROVERS.leash, and comes back
 * on a later roll.
 */

/** True once the chapter of this zone is over (zone 0: chapter 1, and so on). */
export function roverOpen(p: Progress, zone: number): boolean {
  const last = QUEST.filter((m) => m.chapter === zone + 1).at(-1);
  return !!last && missionDone(p, last.id);
}

export function spawnRover(s: GameState, zone: number, x: number, y: number): Foe {
  const spec = ROVERS.bosses[zone];
  const lv = levelAt(Math.hypot(x, y)) + ROVERS.level;
  const f = makeFoe(s, spec.type, x, y, lv, true);
  const eliteHull = f.max;
  nameFoe(s, f, spec.name);
  f.rover = true;
  // nameFoe made it a named elite; a roaming boss is tougher still, with every affix.
  f.hp = f.max = eliteHull * ROVERS.hull;
  for (const a of ["armored", "fast", "regen"] as const) if (!f.affixes.includes(a)) f.affixes.push(a);
  s.foes.push(f);
  const light = ROSTER[zone].filter((t) => t !== "swarm" && t !== "frigate" && t !== "bomber") as FoeType[];
  for (let i = 0; i < ROVERS.escorts; i++) {
    const a = (i / ROVERS.escorts) * TAU;
    const e = makeFoe(s, light[i % light.length], x + Math.cos(a) * 90, y + Math.sin(a) * 90, lv - 2, true);
    e.pack = f.id;
    s.foes.push(e);
  }
  s.events.push({ type: "roverSpawn", id: f.id, name: spec.name, zone });
  s.events.push({ type: "toast", text: `Boss errant : « ${spec.name} » rôde dans ${ZONES[zone].name}` });
  return f;
}

export function stepRovers(s: GameState, dt: number): void {
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump) return;
  if (s.foes.some((f) => f.rover || f.boss)) return;
  const d = Math.hypot(pl.x, pl.y);
  const zone = zoneIndexAt(d);
  if (!roverOpen(s.progress, zone) || inSafeZone(pl.x, pl.y)) return;
  s.roverT += dt;
  if (s.roverT < ROVERS.every) return;
  s.roverT = 0;
  if (s.rng() > ROVERS.chance) return;
  const lim = flightLimit(s.progress).radius - 200;
  for (let i = 0; i < 10; i++) {
    const a = s.rng() * TAU;
    const r = ROVERS.near + s.rng() * (ROVERS.far - ROVERS.near);
    const x = pl.x + Math.cos(a) * r;
    const y = pl.y + Math.sin(a) * r;
    if (Math.hypot(x, y) < lim && !inSafeZone(x, y, 1.2) && zoneIndexAt(Math.hypot(x, y)) === zone) {
      spawnRover(s, zone, x, y);
      return;
    }
  }
}

/** Loot of a roaming boss: insignia, credits and parts. */
export function roverLoot(s: GameState, f: Foe): void {
  const zone = Math.max(
    0,
    ROVERS.bosses.findIndex((b) => b.name === f.name),
  );
  const insignes = ROVERS.insignes[zone];
  const credits = ROVERS.credits * f.lv;
  const p = s.progress;
  p.insignes += insignes;
  p.credits += credits;
  p.rovers++;
  s.loot.push({
    id: s.nextId++,
    kind: "part",
    x: f.x,
    y: f.y,
    vx: (s.rng() - 0.5) * 90,
    vy: (s.rng() - 0.5) * 90,
    value: ROVERS.parts + Math.floor(f.lv / 4),
  });
  s.events.push({ type: "roverKill", name: f.name, zone, insignes, credits });
  dropPlan(s, "rover");
  s.events.push({ type: "toast", text: `« ${f.name} » abattu : +${insignes} insignes, +${credits} crédits` });
}
