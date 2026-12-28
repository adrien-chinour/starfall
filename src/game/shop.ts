import { oreDef, oreShopLevel, SHOP, type OreKind } from "../data/industry.ts";
import { holdMax, holdUsed, type Check } from "./industry.ts";
import type { GameState, Progress } from "./state.ts";

/** Shop of every station: ore against credits, far dearer than it sells for. Scrap and parts are only gathered. */

/** How many times the sale price the shop asks from this pilot. */
export const shopMarkup = (p: Progress): number => SHOP.perLevel * p.level;

/** Credits for one unit. */
export const buyPrice = (p: Progress, k: OreKind): number => shopMarkup(p) * oreDef(k).price;

export function canBuyOre(s: GameState, k: OreKind, n: number): Check {
  const p = s.progress;
  if (p.level < oreShopLevel(k)) return { ok: false, why: `Niveau ${oreShopLevel(k)} requis` };
  if (!s.player.docked) return { ok: false, why: "À quai seulement" };
  if (holdUsed(p) + n > holdMax(p)) return { ok: false, why: "Pas assez de place en soute" };
  if (buyPrice(p, k) * n > p.credits) return { ok: false, why: "Crédits insuffisants" };
  return { ok: true };
}

/** Buys `n` units; purchases count for no mission nor daily. Returns the credits spent, 0 when not allowed. */
export function buyOre(s: GameState, k: OreKind, n: number): number {
  if (!canBuyOre(s, k, n).ok) return 0;
  const p = s.progress;
  const cost = buyPrice(p, k) * n;
  p.credits -= cost;
  p.ore[k] += n;
  return cost;
}
