import { describe, expect, it } from "vite-plus/test";
import { oreShopLevel, ORES } from "../data/industry.ts";
import { STATIONS } from "../data/quest.ts";
import { canCraftItem, holdMax, sellOre } from "./industry.ts";
import { buyOre, buyPrice, canBuyOre, shopMarkup } from "./shop.ts";
import { createState, newProgress, type Progress } from "./state.ts";

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({ ...newProgress(), level: 30, credits: 10_000, ...extra });
  s.player.docked = true;
  return s;
};

describe("station shop", () => {
  it("sells the ore an order at the workshop lacks", () => {
    const s = pilot({ level: 12, scrap: 20 });
    expect(canCraftItem(s, "nanites", 1).ok).toBe(false);
    expect(buyOre(s, "ferrite", 8)).toBe(768);
    expect(s.progress.credits).toBe(10_000 - 768);
    expect(canCraftItem(s, "nanites", 1).ok).toBe(true);
  });

  it("never pays to buy and sell back, at any station", () => {
    for (const o of ORES)
      for (const st of STATIONS) {
        const s = pilot({ level: oreShopLevel(o.kind), credits: 1e6 });
        s.port = st.id;
        const cost = buyOre(s, o.kind, 5);
        expect(cost).toBe(buyPrice(s.progress, o.kind) * 5);
        const back = sellOre(s);
        expect(back).toBeGreaterThan(0);
        expect(back).toBeLessThan(cost);
      }
  });

  it("refuses without credits, room or dock, and takes nothing", () => {
    const poor = pilot({ credits: 239 });
    expect(buyOre(poor, "ferrite", 1)).toBe(0);
    expect(poor.progress.credits).toBe(239);

    const full = pilot();
    full.progress.ore.ferrite = holdMax(full.progress) - 4;
    expect(canBuyOre(full, "iridium", 5)).toEqual({ ok: false, why: "Pas assez de place en soute" });
    expect(buyOre(full, "iridium", 4)).toBeGreaterThan(0);

    const flying = pilot();
    flying.player.docked = false;
    expect(buyOre(flying, "ferrite", 1)).toBe(0);
  });

  it("opens each ore with the first recipe that needs it, once the shop is open", () => {
    expect(ORES.map((o) => oreShopLevel(o.kind))).toEqual([12, 12, 16, 20]);
    expect(buyOre(pilot({ level: 19 }), "abyssite", 1)).toBe(0);
  });

  it("is closed to beginners, whatever their credits", () => {
    const s = pilot({ level: 11, credits: 1e6 });
    for (const o of ORES) expect(buyOre(s, o.kind, 1)).toBe(0);
    expect(s.progress.credits).toBe(1e6);
  });

  it("asks more from a higher pilot, as contracts pay more", () => {
    expect([12, 20, 30].map((level) => shopMarkup(pilot({ level }).progress))).toEqual([24, 40, 60]);
    expect(buyPrice(pilot({ level: 30 }).progress, "iridium")).toBe(660);
  });

  it("does not fill the mining daily", () => {
    const s = pilot();
    s.progress.dailies = {
      day: 1,
      streak: 0,
      lastFull: 0,
      list: [{ kind: "mine", goal: 3, progress: 0, done: false }],
    };
    expect(buyOre(s, "ferrite", 5)).toBeGreaterThan(0);
    expect(s.progress.dailies.list[0].progress).toBe(0);
  });
});
