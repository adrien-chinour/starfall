import { shipClass, type GearSlot, type ShipId } from "../data/ships.ts";
import { canBuyGear, canBuyShip, maxHull, maxShield, nextGear } from "./ship.ts";
import { stationDef } from "../data/quest.ts";
import type { GameState } from "./state.ts";

/** The shipyard and the outfitter are open while docked at a city. */
export const atCity = (s: GameState): boolean => s.player.docked && stationDef(s.port).city;

/** Applies a change of ship or gear while keeping the share of hull left, shield full. */
export function refit(s: GameState, change: () => void): void {
  const ratio = s.player.hull / maxHull(s.progress);
  change();
  s.player.hull = Math.min(maxHull(s.progress), Math.max(1, ratio * maxHull(s.progress)));
  s.player.shield = maxShield(s.progress);
}

/** Buys a ship (insignia and credits spent) and flies it. Returns false when not allowed. */
export function buyShip(s: GameState, id: ShipId): boolean {
  if (!atCity(s) || !canBuyShip(s.progress, id).ok) return false;
  const c = shipClass(id);
  refit(s, () => {
    s.progress.insignes -= c.insignes;
    s.progress.credits -= c.credits;
    s.progress.ships.push(id);
    s.progress.ship = id;
  });
  return true;
}

/** Switches to a ship already bought. */
export function flyShip(s: GameState, id: ShipId): boolean {
  if (!atCity(s) || !s.progress.ships.includes(id) || s.progress.ship === id) return false;
  refit(s, () => {
    s.progress.ship = id;
  });
  return true;
}

/** Buys the next level of a gear slot. Returns the new level, or 0 when not allowed. */
export function buyGear(s: GameState, slot: GearSlot): number {
  const n = nextGear(s.progress, slot);
  if (!atCity(s) || !n || !canBuyGear(s.progress, slot).ok) return 0;
  refit(s, () => {
    s.progress.credits -= n.credits;
    s.progress.gear[slot] = n.level;
  });
  return n.level;
}
