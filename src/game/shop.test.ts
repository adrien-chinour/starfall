import { describe, expect, it } from "vite-plus/test";
import { ORES, SHOP, type Good } from "../data/industry.ts";
import { STATIONS } from "../data/quest.ts";
import { canCraftItem, holdMax, oreValue, sellOre } from "./industry.ts";
import { buyGood, buyPrice, canBuyGood, shopLevel } from "./shop.ts";
import { createState, newProgress, type Progress } from "./state.ts";
import { sellParts, sellScrap } from "./station.ts";

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({ ...newProgress(), level: 30, credits: 10_000, ...extra });
  s.player.docked = true;
  return s;
};

const GOODS: Good[] = ["scrap", "parts", ...ORES.map((o) => o.kind)];

describe("station shop", () => {
  it("sells what an order at the workshop needs", () => {
    const s = pilot({ level: 3, scrap: 0 });
    expect(canCraftItem(s, "nanites", 1).ok).toBe(false);
    expect(buyGood(s, "scrap", 20)).toBe(120);
    expect(buyGood(s, "ferrite", 8)).toBe(96);
    expect(s.progress.credits).toBe(10_000 - 216);
    expect(canCraftItem(s, "nanites", 1).ok).toBe(true);
  });

  it("never pays to buy and sell back, at any station", () => {
    for (const g of GOODS)
      for (const st of STATIONS) {
        const s = pilot({ scrap: 0, parts: 0 });
        s.port = st.id;
        const cost = buyGood(s, g, 5);
        expect(cost).toBe(buyPrice(g) * 5);
        const back = sellScrap(s) + sellParts(s) + sellOre(s);
        expect(back).toBeGreaterThan(0);
        expect(back).toBeLessThan(cost);
      }
  });

  it("refuses without credits, room, level or dock, and takes nothing", () => {
    const poor = pilot({ credits: buyPrice("parts") - 1 });
    expect(buyGood(poor, "parts", 1)).toBe(0);
    expect(poor.progress.credits).toBe(buyPrice("parts") - 1);

    const full = pilot();
    full.progress.ore.ferrite = holdMax(full.progress) - 4;
    expect(canBuyGood(full, "iridium", 5)).toEqual({ ok: false, why: "Pas assez de place en soute" });
    expect(buyGood(full, "iridium", 4)).toBeGreaterThan(0);
    // Scrap and parts take no room in the ore hold.
    expect(canBuyGood(full, "scrap", 20).ok).toBe(true);

    const low = pilot({ level: shopLevel("abyssite") - 1 });
    expect(buyGood(low, "abyssite", 1)).toBe(0);
    expect(oreValue(low.progress)).toBe(0);

    const flying = pilot();
    flying.player.docked = false;
    expect(buyGood(flying, "scrap", 1)).toBe(0);
  });

  it("opens each ore with the first recipe that needs it", () => {
    expect(ORES.map((o) => shopLevel(o.kind))).toEqual([3, 8, 16, 20]);
    expect(SHOP.markup).toBeGreaterThan(1);
  });

  it("does not fill the mining and scrap dailies", () => {
    const s = pilot();
    s.progress.dailies = {
      day: 1,
      streak: 0,
      lastFull: 0,
      list: [
        { kind: "mine", goal: 3, progress: 0, done: false },
        { kind: "scrap", goal: 3, progress: 0, done: false },
      ],
    };
    buyGood(s, "ferrite", 5);
    buyGood(s, "scrap", 5);
    expect(s.progress.dailies.list.map((d) => d.progress)).toEqual([0, 0]);
  });
});
