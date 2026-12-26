import { describe, expect, it } from "vite-plus/test";
import { QUEST } from "../data/quest.ts";
import { createState, newProgress } from "../game/state.ts";
import { clampMapView, initialMapView, mapRadius, mapScale, panMap, zoomMapAt } from "./map.ts";

const W = 360;
const H = 360;

describe("map view", () => {
  it("opens on the whole system when it fits, centred on the ship once labels would overlap", () => {
    const early = createState(newProgress());
    expect(initialMapView(early, 1200, 900).zoom).toBe(1);
    const late = createState({ ...newProgress(), level: 30, questIndex: QUEST.length });
    late.player.x = 2000;
    late.player.y = -1500;
    const v = initialMapView(late, W, H);
    expect(v.zoom).toBeGreaterThan(1);
    expect(v.cx).toBeCloseTo(2000);
    expect(v.cy).toBeCloseTo(-1500);
  });

  it("keeps the world point under the fingers while zooming", () => {
    const r = 38400;
    const v = { cx: 1000, cy: 500, zoom: 3 };
    const s0 = mapScale(W, H, r, v);
    const px = 300;
    const py = 80;
    const wx = v.cx + (px - W / 2) / s0;
    const wy = v.cy + (py - H / 2) / s0;
    const z = zoomMapAt(v, 2, px, py, W, H, r);
    const s1 = mapScale(W, H, r, z);
    expect(z.zoom).toBeCloseTo(6);
    expect(z.cx + (px - W / 2) / s1).toBeCloseTo(wx);
    expect(z.cy + (py - H / 2) / s1).toBeCloseTo(wy);
  });

  it("stays inside the system: zoom between the whole system and the closest view, centre within the edge", () => {
    const r = 8600;
    expect(clampMapView({ cx: 5000, cy: 0, zoom: 0.2 }, W, H, r)).toEqual({ cx: 0, cy: 0, zoom: 1 });
    expect(clampMapView({ cx: 0, cy: 0, zoom: 1e6 }, W, H, r).zoom).toBeCloseTo(r / 700);
    const far = panMap({ cx: 0, cy: 0, zoom: 4 }, -1e6, 0, W, H, r);
    expect(Math.hypot(far.cx, far.cy)).toBeLessThanOrEqual(r);
    expect(far.cx).toBeGreaterThan(0);
  });

  it("follows the finger: a drag to the right shows what lies to the left", () => {
    const v = panMap({ cx: 0, cy: 0, zoom: 4 }, 50, 0, W, H, mapRadius(newProgress()));
    expect(v.cx).toBeLessThan(0);
  });
});
