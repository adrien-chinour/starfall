import { angDiff, clamp, TAU } from "../core/math.ts";
import { RELAY, STATION } from "../data/quest.ts";
import { FOES, foeScale, STATION_RULES, WORLD } from "../data/tuning.ts";
import { levelAt, zoneIndexAt } from "../data/zones.ts";
import { activeMission } from "./progress.ts";
import { hurtPlayer, makeFoe } from "./combat.ts";
import type { Foe, GameState } from "./state.ts";
import { rockRadius } from "./world.ts";

const STATION_GUARD = 520;

export function seedFoes(s: GameState): void {
  for (const [x, y, t] of [
    [-360, 640, "raider"],
    [380, 600, "drone"],
    [60, 760, "drone"],
  ] as const) {
    s.foes.push(makeFoe(s, t, x, y, levelAt(Math.hypot(x, y)), false));
  }
}

/** Keeps a few foes around the player, more in outer rings, none near the station. */
export function spawnFoes(s: GameState): void {
  const pl = s.player;
  const d0 = Math.hypot(pl.x, pl.y);
  const target = d0 < 500 ? 0 : 3 + zoneIndexAt(d0) * 2;
  if (s.foes.filter((f) => !f.boss).length >= target) return;
  const a = s.rng() * TAU;
  const r = WORLD.spawnMin + s.rng() * WORLD.spawnSpread;
  const x = pl.x + Math.cos(a) * r;
  const y = pl.y + Math.sin(a) * r;
  const d = Math.hypot(x, y);
  if (d < WORLD.safeRadius) return;
  s.foes.push(
    makeFoe(
      s,
      s.rng() < 0.55 ? "drone" : "raider",
      x,
      y,
      levelAt(d),
      s.rng() < WORLD.eliteChance * (1 + zoneIndexAt(d)),
    ),
  );
}

export function spawnBoss(s: GameState): void {
  const m = activeMission(s.progress);
  const pl = s.player;
  if (!m || m.kind !== "boss" || pl.dead > 0 || s.foes.some((f) => f.boss)) return;
  if (Math.hypot(pl.x - RELAY.x, pl.y - RELAY.y) > 1100) return;
  const f = makeFoe(s, "raider", RELAY.x + 170, RELAY.y - 120, 5, true);
  f.boss = true;
  f.name = "Croc";
  f.hp = f.max = f.hp * 1.6;
  s.foes.push(f);
  s.events.push({ type: "bossSpawn", id: f.id });
}

function wander(s: GameState, f: Foe, dt: number): void {
  f.wander += (s.rng() - 0.5) * dt * 2;
  f.vx += (Math.cos(f.wander) * 30 - f.vx) * dt;
  f.vy += (Math.sin(f.wander) * 30 - f.vy) * dt;
  f.a = f.type === "drone" ? f.a + dt * 0.8 : f.a + clamp(angDiff(Math.atan2(f.vy, f.vx), f.a), -dt, dt);
}

/** Returns true when the drone rammed the player and must be removed. */
function droneAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): boolean {
  const sp = (FOES.drone.speed + f.lv * 2) * (f.elite ? 1.2 : 1);
  f.vx += ((dx / d) * sp - f.vx) * 1.6 * dt;
  f.vy += ((dy / d) * sp - f.vy) * 1.6 * dt;
  f.a += dt * 3;
  if (d < 20 && s.player.dead <= 0) {
    hurtPlayer(s, FOES.drone.contact * foeScale(f.lv) * (f.elite ? 2 : 1));
    s.events.push({ type: "explode", x: f.x, y: f.y, size: 1, kind: "drone" });
    return true;
  }
  return false;
}

function raiderAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const R = FOES.raider;
  const rad = (d - R.keep) / d;
  f.vx += (dx * rad * 1.1 + (-dy / d) * f.orbit * 60 - f.vx) * 1.2 * dt;
  f.vy += (dy * rad * 1.1 + (dx / d) * f.orbit * 60 - f.vy) * 1.2 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -2.2 * dt, 2.2 * dt);
  f.cd -= dt;
  if (f.cd > 0 || d > R.fireRange || s.player.dead > 0 || Math.abs(angDiff(aim, f.a)) > 0.3) return;
  f.cd = (f.boss ? 1.8 : 2.6) + s.rng() * 1.2;
  const spread = f.elite ? [-0.12, 0, 0.12] : [0];
  for (const o of spread) {
    const a = f.a + o;
    s.bolts.push({
      x: f.x + Math.cos(f.a) * 22,
      y: f.y + Math.sin(f.a) * 22,
      vx: Math.cos(a) * R.boltSpeed,
      vy: Math.sin(a) * R.boltSpeed,
      life: 2.4,
      dmg: R.bolt * foeScale(f.lv),
      hostile: true,
    });
  }
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
}

export function stepFoes(s: GameState, dt: number): void {
  const pl = s.player;
  const hidden = pl.dead > 0 || pl.docked;
  for (let i = s.foes.length - 1; i >= 0; i--) {
    const f = s.foes[i];
    const dx = pl.x - f.x;
    const dy = pl.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    f.hitT = Math.max(0, f.hitT - dt);
    if (!f.boss && (d > WORLD.despawn || (hidden && d > 900))) {
      s.foes.splice(i, 1);
      continue;
    }
    if (!f.aggro && !hidden && d < FOES[f.type].aggro) {
      f.aggro = true;
      s.events.push({ type: "aggro", id: f.id });
    }
    if (!f.aggro || hidden) wander(s, f, dt);
    else if (f.type === "drone") {
      if (droneAi(s, f, dx, dy, d, dt)) {
        s.foes.splice(i, 1);
        continue;
      }
    } else raiderAi(s, f, dx, dy, d, dt);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    for (const r of s.rocks) {
      const ex = f.x - r.x;
      const ey = f.y - r.y;
      const ed = Math.hypot(ex, ey);
      const mm = rockRadius(r) + 14;
      if (ed < mm && ed > 0) {
        f.x = r.x + (ex / ed) * mm;
        f.y = r.y + (ey / ed) * mm;
      }
    }
  }
}

/** Station turrets clear hostiles that come too close: the station is a safe harbour. */
export function stationDefense(s: GameState, dt: number): void {
  for (let i = s.foes.length - 1; i >= 0; i--) {
    const f = s.foes[i];
    if (Math.hypot(f.x - STATION.x, f.y - STATION.y) > STATION_GUARD) continue;
    f.hp -= f.max * 0.9 * dt;
    if (s.rng() < dt * 6) s.events.push({ type: "stationFire", x1: STATION.x, y1: STATION.y, x2: f.x, y2: f.y });
    if (f.hp <= 0) {
      s.events.push({ type: "explode", x: f.x, y: f.y, size: 1, kind: "foe" });
      s.foes.splice(i, 1);
    }
  }
}

export const dockRange = STATION_RULES.dockRadius;
