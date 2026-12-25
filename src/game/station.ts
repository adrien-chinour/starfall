import { STATION } from "../data/quest.ts";
import { STATION_RULES } from "../data/tuning.ts";
import { dockNow } from "./player.ts";
import { maxHull, maxShield, type GameState } from "./state.ts";

export const missingHull = (s: GameState): number => Math.max(0, maxHull(s.progress.level) - s.player.hull);

export const repairCost = (s: GameState): number => Math.ceil(missingHull(s) * STATION_RULES.repairCostPerHull);

/** Free emergency repair: only when credits cannot pay and the hull is under half. */
export const canEmergencyRepair = (s: GameState): boolean =>
  s.player.hull < maxHull(s.progress.level) * STATION_RULES.emergencyHull && s.progress.credits < repairCost(s);

/** Pays what the credits allow; a partial repair spends everything. Returns the hull points restored. */
export function repair(s: GameState): number {
  const cost = repairCost(s);
  if (cost === 0) return 0;
  const before = s.player.hull;
  if (s.progress.credits >= cost) {
    s.progress.credits -= cost;
    s.player.hull = maxHull(s.progress.level);
  } else {
    s.player.hull += s.progress.credits / STATION_RULES.repairCostPerHull;
    s.progress.credits = 0;
  }
  return s.player.hull - before;
}

export function emergencyRepair(s: GameState): void {
  if (!canEmergencyRepair(s)) return;
  s.player.hull = maxHull(s.progress.level) * STATION_RULES.emergencyHull;
}

export const scrapValue = (s: GameState): number => s.progress.scrap * STATION_RULES.scrapPrice;

export function sellScrap(s: GameState): number {
  const gain = scrapValue(s);
  s.progress.credits += gain;
  s.progress.scrap = 0;
  return gain;
}

export function requestDock(s: GameState): void {
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump) return;
  if (Math.hypot(pl.x - STATION.x, pl.y - STATION.y) < STATION_RULES.dockRadius) {
    dockNow(s);
    return;
  }
  s.order = null;
  s.steering = false;
  s.dest = { x: STATION.x, y: STATION.y + 150 };
  s.dockOnArrival = true;
}

export function undock(s: GameState): void {
  const pl = s.player;
  if (!pl.docked) return;
  pl.docked = false;
  pl.x = STATION.x;
  pl.y = STATION.y + 230;
  pl.a = Math.PI / 2;
  pl.turretA = pl.a;
  pl.vx = 0;
  pl.vy = 70;
  pl.shield = maxShield(s.progress.level);
  s.dest = { x: STATION.x, y: STATION.y + 340 };
  s.events.push({ type: "undocked" });
}

/** After a destruction the ship is towed to the station: cargo kept, hull to repair. */
export function respawn(s: GameState): void {
  const pl = s.player;
  pl.dead = 0;
  pl.hull = Math.max(1, maxHull(s.progress.level) * STATION_RULES.respawnHull);
  pl.shield = maxShield(s.progress.level);
  pl.sinceHit = 99;
  s.foes = s.foes.filter((f) => f.boss);
  s.bolts = [];
  s.events.push({ type: "respawn" });
  dockNow(s);
}
