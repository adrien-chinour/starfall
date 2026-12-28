import { oreDef, oreShopLevel, SHOP, type Good } from "../data/industry.ts";
import { SALVAGE, STATION_RULES } from "../data/tuning.ts";
import { holdMax, holdUsed, type Check } from "./industry.ts";
import type { GameState, Progress } from "./state.ts";

/** Shop of every station: scrap, parts and ore against credits, dearer than they sell for. */

const isOre = (g: Good) => g !== "scrap" && g !== "parts";

/** How many times the sale price the shop asks from this pilot. */
export const shopMarkup = (p: Progress): number => SHOP.perLevel * p.level;

/** Credits for one unit. */
export const buyPrice = (p: Progress, g: Good): number =>
  shopMarkup(p) * (g === "scrap" ? STATION_RULES.scrapPrice : g === "parts" ? SALVAGE.partPrice : oreDef(g).price);

/** Pilot level from which the shop sells it. */
export const shopLevel = (g: Good): number => (g === "scrap" || g === "parts" ? SHOP.level : oreShopLevel(g));

export const stock = (p: Progress, g: Good): number => (g === "scrap" || g === "parts" ? p[g] : p.ore[g]);

export function canBuyGood(s: GameState, g: Good, n: number): Check {
  const p = s.progress;
  if (p.level < shopLevel(g)) return { ok: false, why: `Niveau ${shopLevel(g)} requis` };
  if (!s.player.docked) return { ok: false, why: "À quai seulement" };
  if (isOre(g) && holdUsed(p) + n > holdMax(p)) return { ok: false, why: "Pas assez de place en soute" };
  if (buyPrice(p, g) * n > p.credits) return { ok: false, why: "Crédits insuffisants" };
  return { ok: true };
}

/** Buys `n` units; purchases count for no mission nor daily. Returns the credits spent, 0 when not allowed. */
export function buyGood(s: GameState, g: Good, n: number): number {
  if (!canBuyGood(s, g, n).ok) return 0;
  const p = s.progress;
  const cost = buyPrice(p, g) * n;
  p.credits -= cost;
  if (g === "scrap" || g === "parts") p[g] += n;
  else p.ore[g] += n;
  return cost;
}
