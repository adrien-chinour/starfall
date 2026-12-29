import { describe, expect, it } from "vite-plus/test";
import { maxHull, maxShield } from "../game/ship.ts";
import { newProgress } from "../game/state.ts";
import { boltDamage, FOES, foeDamage, foeScale, xpNeeded } from "./tuning.ts";

describe("late game curves", () => {
  it("hits as before up to level 12, then grows slower than the foes' hull, up to the last gear", () => {
    for (let lv = 1; lv <= 12; lv++) expect(foeDamage(lv)).toBeCloseTo(foeScale(lv), 9);
    for (let lv = 13; lv <= 36; lv++) {
      expect(foeDamage(lv)).toBeGreaterThan(foeDamage(lv - 1));
      expect(foeDamage(lv) / foeDamage(lv - 1)).toBeCloseTo(1.12, 9);
    }
  });

  it("past the last gear, foes grow no faster than the pilot", () => {
    for (let lv = 37; lv <= 45; lv++) {
      expect(foeScale(lv) / foeScale(lv - 1)).toBeCloseTo(boltDamage(lv) / boltDamage(lv - 1), 9);
      expect(foeDamage(lv)).toBeGreaterThan(foeDamage(lv - 1));
      const hull = (l: number) => maxHull({ ...newProgress(), level: l });
      expect(foeDamage(lv) / foeDamage(lv - 1)).toBeLessThan(hull(lv) / hull(lv - 1) + 0.015);
    }
  });

  it("lets a pilot of the Abyss's level take at least a dozen bolts of its foes", () => {
    const p = { ...newProgress(), level: 33, ship: "leviathan" as const };
    p.gear = { weapon: 3, shield: 3, engine: 3, armor: 3 };
    const life = maxHull(p) + maxShield(p);
    for (const type of ["shard", "wraith", "sentinel", "watcher"] as const)
      expect(life / (FOES[type].bolt * foeDamage(33)), type).toBeGreaterThan(12);
  });

  it("asks the same XP as before up to level 30, then ever more, without a jump", () => {
    for (let lv = 1; lv <= 30; lv++) expect(xpNeeded(lv)).toBe(Math.round(40 * lv ** 1.5));
    for (let lv = 31; lv <= 80; lv++) {
      const step = xpNeeded(lv) / xpNeeded(lv - 1);
      expect(step).toBeGreaterThan(1.08);
      expect(step).toBeLessThan(1.15);
    }
  });
});
