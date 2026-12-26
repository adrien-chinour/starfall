import { DRONE, SALVAGE, STATION_RULES } from "../data/tuning.ts";
import type { GameState, Progress } from "./state.ts";

const HOUR = 3_600_000;

/** What the harvest drone holds right now. `now` is wall-clock time in ms, given by the caller. */
export interface DroneHaul {
  hours: number;
  scrap: number;
  parts: number;
  /** Sale value at a station, in credits. */
  value: number;
  full: boolean;
}

export const droneTier = (p: Progress) => DRONE.tiers[Math.min(p.drone, DRONE.tiers.length - 1)];
export const droneNext = (p: Progress) => DRONE.tiers[p.drone + 1] ?? null;

/** Credits worth gathered per hour: grows with the pilot's level and the drone's tier. */
export const droneRate = (p: Progress): number => (DRONE.base + DRONE.perLevel * p.level) * droneTier(p).rate;

export function droneHaul(p: Progress, now: number): DroneHaul {
  const t = droneTier(p);
  const since = p.droneSince || now;
  const hours = Math.min(t.hours, Math.max(0, (now - since) / HOUR));
  const worth = hours * droneRate(p);
  const parts = Math.floor((worth * DRONE.partsShare) / SALVAGE.partPrice);
  const scrap = Math.floor((worth * (1 - DRONE.partsShare)) / STATION_RULES.scrapPrice);
  return {
    hours,
    scrap,
    parts,
    value: parts * SALVAGE.partPrice + scrap * STATION_RULES.scrapPrice,
    full: hours >= t.hours,
  };
}

/** Starts the drone's clock the first time the game sees the save. */
export function wakeDrone(p: Progress, now: number): void {
  if (!p.droneSince) p.droneSince = now;
}

/** Unloads the drone into the hold, docked only; it starts a new run at once. */
export function collectDrone(s: GameState, now: number): DroneHaul | null {
  const p = s.progress;
  if (!s.player.docked) return null;
  const h = droneHaul(p, now);
  if (h.scrap + h.parts === 0) return null;
  p.scrap += h.scrap;
  p.parts += h.parts;
  p.droneSince = now;
  return h;
}

/** Buys the next tier, docked only. The haul so far is unloaded first, at the old rate. */
export function upgradeDrone(s: GameState, now: number): boolean {
  const p = s.progress;
  const next = droneNext(p);
  if (!s.player.docked || !next || p.credits < next.cost) return false;
  collectDrone(s, now);
  p.credits -= next.cost;
  p.drone++;
  p.droneSince = now;
  return true;
}

/** "2 h 05" */
export const fmtHours = (h: number): string => {
  const m = Math.floor(h * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
};
