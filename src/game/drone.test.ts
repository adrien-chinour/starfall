import { describe, expect, it } from "vite-plus/test";
import { DRONE } from "../data/tuning.ts";
import { collectDrone, droneHaul, upgradeDrone, wakeDrone } from "./drone.ts";
import { createState } from "./state.ts";

const H = 3_600_000;

describe("harvest drone", () => {
  it("gathers in real time and stops when its hold is full", () => {
    const s = createState();
    const p = s.progress;
    wakeDrone(p, 1000);
    expect(p.droneSince).toBe(1000);
    wakeDrone(p, 5000);
    expect(p.droneSince).toBe(1000);
    const one = droneHaul(p, 1000 + H);
    expect(one.hours).toBeCloseTo(1);
    expect(one.value).toBeGreaterThan(0);
    expect(one.value).toBeLessThanOrEqual(DRONE.base + DRONE.perLevel * p.level);
    expect(one.parts).toBeGreaterThan(0);
    const late = droneHaul(p, 1000 + 40 * H);
    expect(late.full).toBe(true);
    expect(late.hours).toBe(DRONE.tiers[0].hours);
    // A clock set back never gives a negative haul.
    expect(droneHaul(p, 0).hours).toBe(0);
  });

  it("unloads only at a station, into the hold, and starts a new run", () => {
    const s = createState();
    const p = s.progress;
    wakeDrone(p, H);
    expect(collectDrone(s, 4 * H)).toBeNull();
    s.player.docked = true;
    const h = collectDrone(s, 4 * H);
    expect(h?.hours).toBeCloseTo(3);
    expect(p.scrap).toBe(h?.scrap);
    expect(p.parts).toBe(h?.parts);
    expect(p.droneSince).toBe(4 * H);
    expect(collectDrone(s, 4 * H)).toBeNull();
  });

  it("upgrades with credits, after unloading at the old rate", () => {
    const s = createState();
    const p = s.progress;
    s.player.docked = true;
    wakeDrone(p, 1);
    p.credits = DRONE.tiers[1].cost - 1;
    expect(upgradeDrone(s, 2 * H)).toBe(false);
    p.credits = DRONE.tiers[1].cost;
    const before = droneHaul(p, 2 * H);
    expect(upgradeDrone(s, 2 * H)).toBe(true);
    expect(p.drone).toBe(1);
    expect(p.credits).toBe(0);
    expect(p.scrap).toBe(before.scrap);
    const next = droneHaul(p, 3 * H);
    expect(next.value).toBeGreaterThan(before.value / 2);
  });
});
