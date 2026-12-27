import { describe, expect, it } from "vite-plus/test";
import { generateField } from "../game/world.ts";
import { ADS, BILLBOARDS } from "./billboards.ts";
import { DESTINATIONS, STATIONS } from "./quest.ts";
import { MOORED } from "./showcase.ts";

describe("billboards", () => {
  it("stand clear of rocks, sites, moored ships and each other", () => {
    const f = generateField();
    BILLBOARDS.forEach((b, i) => {
      const reach = 105 * b.size;
      const d = (p: { x: number; y: number }) => Math.hypot(p.x - b.x, p.y - b.y);
      for (const r of f.rocks) expect(d(r) - r.r).toBeGreaterThan(reach);
      for (const s of f.sites) expect(d(s)).toBeGreaterThan(260);
      for (const m of MOORED) expect(d(m) - m.half - m.r).toBeGreaterThan(reach);
      for (const o of BILLBOARDS.slice(i + 1)) expect(d(o)).toBeGreaterThan(200);
      for (const s of STATIONS)
        expect(Math.hypot(s.at.x + s.berth.x - b.x, s.at.y + s.berth.y - b.y)).toBeGreaterThan(200);
      for (const t of DESTINATIONS) expect(d(t.at)).toBeGreaterThan(120);
    });
  });

  it("show every ad somewhere", () => {
    expect(new Set(BILLBOARDS.map((b) => b.ad)).size).toBe(Object.keys(ADS).length);
  });
});
