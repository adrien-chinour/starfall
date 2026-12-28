import { describe, expect, it } from "vite-plus/test";
import { ORES, type Good } from "../data/industry.ts";
import { STATIONS } from "../data/quest.ts";
import { canCraftItem, holdMax, oreValue, sellOre } from "./industry.ts";
import { buyGood, buyPrice, canBuyGood, shopLevel, shopMarkup } from "./shop.ts";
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
    const s = pilot({ level: 12, scrap: 0 });
    expect(canCraftItem(s, "nanites", 1).ok).toBe(false);
    expect(buyGood(s, "scrap", 20)).toBe(960);
    expect(buyGood(s, "ferrite", 8)).toBe(768);
    expect(s.progress.credits).toBe(10_000 - 1728);
    expect(canCraftItem(s, "nanites", 1).ok).toBe(true);
  });

  it("never pays to buy and sell back, at any station", () => {
    for (const g of GOODS)
      for (const st of STATIONS) {
        const s = pilot({ level: shopLevel(g), credits: 1e6, scrap: 0, parts: 0 });
        s.port = st.id;
        const cost = buyGood(s, g, 5);
        expect(cost).toBe(buyPrice(s.progress, g) * 5);
        const back = sellScrap(s) + sellParts(s) + sellOre(s);
        expect(back).toBeGreaterThan(0);
        expect(back).toBeLessThan(cost);
      }
  });

  it("refuses without credits, room, level or dock, and takes nothing", () => {
    const poor = pilot({ credits: 719 });
    expect(buyGood(poor, "parts", 1)).toBe(0);
    expect(poor.progress.credits).toBe(719);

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
    expect(ORES.map((o) => shopLevel(o.kind))).toEqual([12, 12, 16, 20]);
  });

  it("is closed to beginners, whatever their credits", () => {
    const s = pilot({ level: 11, credits: 1e6 });
    for (const g of GOODS) expect(buyGood(s, g, 1)).toBe(0);
    expect(s.progress.credits).toBe(1e6);
  });

  it("asks more from a higher pilot, as contracts pay more", () => {
    expect([12, 20, 30].map((level) => shopMarkup(pilot({ level }).progress))).toEqual([24, 40, 60]);
    expect(buyPrice(pilot({ level: 30 }).progress, "parts")).toBe(720);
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
