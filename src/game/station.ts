import { stationHidden } from "./progress.ts";
import { STATIONS, stationDef, type StationDef } from "../data/quest.ts";
import { SALVAGE, STATION_RULES } from "../data/tuning.ts";
import { underAssault } from "./fiefs.ts";
import { dockNow } from "./player.ts";
import { maxHull, maxShield, type GameState } from "./state.ts";

export const missingHull = (s: GameState): number => Math.max(0, maxHull(s.progress) - s.player.hull);

export const repairCost = (s: GameState): number => Math.ceil(missingHull(s) * STATION_RULES.repairCostPerHull);

/** Free emergency repair: only when credits cannot pay and the hull is under half. */
export const canEmergencyRepair = (s: GameState): boolean =>
  s.player.hull < maxHull(s.progress) * STATION_RULES.emergencyHull && s.progress.credits < repairCost(s);

/** Pays what the credits allow; a partial repair spends everything. Returns the hull points restored. */
export function repair(s: GameState): number {
  const cost = repairCost(s);
  if (cost === 0) return 0;
  const before = s.player.hull;
  if (s.progress.credits >= cost) {
    s.progress.credits -= cost;
    s.player.hull = maxHull(s.progress);
  } else {
    s.player.hull += s.progress.credits / STATION_RULES.repairCostPerHull;
    s.progress.credits = 0;
  }
  return s.player.hull - before;
}

export function emergencyRepair(s: GameState): void {
  if (!canEmergencyRepair(s)) return;
  s.player.hull = maxHull(s.progress) * STATION_RULES.emergencyHull;
}

export const scrapValue = (s: GameState): number => s.progress.scrap * STATION_RULES.scrapPrice;
export const partsValue = (s: GameState): number => s.progress.parts * SALVAGE.partPrice;

/** Sells the scrap, or the salvaged parts (the workshop uses both). Returns the credits earned. */
export function sellScrap(s: GameState): number {
  const gain = scrapValue(s);
  s.progress.credits += gain;
  s.progress.scrap = 0;
  return gain;
}

export function sellParts(s: GameState): number {
  const gain = partsValue(s);
  s.progress.credits += gain;
  s.progress.parts = 0;
  return gain;
}

/** Stations the pilot may dock at: Origine, and the others once found. */
export const openStations = (s: GameState): StationDef[] =>
  STATIONS.filter(
    (st) =>
      st.id === "origin" ||
      (s.progress.known[st.dest] && !stationHidden(s.progress, st.id) && !(st.fief && underAssault(s, st.fief))),
  );

/** Nearest station the pilot may dock at, with its distance. */
export function nearestStation(s: GameState): { st: StationDef; d: number } {
  const pl = s.player;
  let best = { st: stationDef("origin"), d: Infinity };
  for (const st of openStations(s)) {
    const d = Math.hypot(pl.x - st.at.x, pl.y - st.at.y);
    if (d < best.d) best = { st, d };
  }
  return best;
}

export function requestDock(s: GameState): void {
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump) return;
  if (s.wave) {
    s.events.push({ type: "toast", text: "Quai fermé tant que l'Envers est attaqué" });
    return;
  }
  const { st, d } = nearestStation(s);
  if (d < st.dock) {
    dockNow(s, st.id);
    return;
  }
  s.order = null;
  s.steering = false;
  s.salvage = null;
  s.dest = { x: st.at.x + st.berth.x, y: st.at.y + st.berth.y };
  s.dockOnArrival = st.id;
}

export function undock(s: GameState): void {
  const pl = s.player;
  if (!pl.docked) return;
  const st = stationDef(s.port);
  pl.docked = false;
  pl.x = st.at.x;
  pl.y = st.at.y + st.berth.y + 80;
  pl.a = Math.PI / 2;
  pl.turretA = pl.a;
  pl.vx = 0;
  pl.vy = 70;
  pl.shield = maxShield(s.progress);
  s.dest = { x: st.at.x, y: st.at.y + st.berth.y + 190 };
  s.events.push({ type: "undocked" });
}

/** After a destruction the ship is towed to the last station docked at: cargo kept, hull to repair. */
export function respawn(s: GameState): void {
  const pl = s.player;
  pl.dead = 0;
  pl.hull = Math.max(1, maxHull(s.progress) * STATION_RULES.respawnHull);
  pl.shield = maxShield(s.progress);
  pl.sinceHit = 99;
  pl.sinceFight = 99;
  s.hold = 0;
  s.holdWave = 0;
  s.wave = null;
  pl.energy = 1;
  pl.drained = false;
  s.foes = s.foes.filter((f) => f.boss);
  s.bolts = [];
  s.strikes = [];
  s.ionized = false;
  s.events.push({ type: "respawn" });
  dockNow(s, s.progress.home);
}
