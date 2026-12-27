import { describe, expect, it } from "vite-plus/test";
import { ORAGE, ORAGE_RELAY, QUEST } from "../data/quest.ts";
import { REGIONS, RODS, STORM, STORM_SPOTS } from "../data/regions.ts";
import { makeFoe } from "./combat.ts";
import { step, STEP } from "./sim.ts";
import { createState, maxShield, newProgress, type GameState } from "./state.ts";
import { openRelics, stormRelics } from "./storm.ts";
import { generateField } from "./world.ts";

const run = (s: GameState, seconds: number, each: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += STEP) {
    s.foes = [];
    each();
    step(s, {});
  }
};
const at = (s: GameState, p: { x: number; y: number }) => {
  s.player.x = p.x;
  s.player.y = p.y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};
const ship = (): GameState => {
  const s = createState({ ...newProgress(), level: 22, questIndex: QUEST.findIndex((m) => m.id === "4.5") });
  s.player.hull = 1e9;
  s.today = 20000;
  return s;
};

describe("the Storm", () => {
  it("cuts the shield in the open, and gives it back under a rod", () => {
    const s = ship();
    const open = STORM_SPOTS[1];
    at(s, open);
    step(s, {});
    s.player.shield = 0;
    run(s, 6, () => {
      at(s, open);
      s.strikes = [];
    });
    expect(s.player.shield).toBe(0);
    run(s, 12, () => at(s, RODS[0]));
    expect(s.player.shield).toBe(maxShield(s.progress));
  });

  it("strikes a ship that stays put, not one under a rod or out of the region", () => {
    const hits = (p: { x: number; y: number }) => {
      const s = ship();
      s.player.shield = 0;
      run(s, 20, () => at(s, p));
      return 1e9 - s.player.hull;
    };
    expect(hits({ x: ORAGE.x, y: ORAGE.y })).toBe(0); // the middle rod
    expect(hits(ORAGE_RELAY)).toBe(0);
    expect(hits(STORM_SPOTS[0])).toBeGreaterThan(0);
  });

  it("marks the ground first: a ship that turns away in time is spared", () => {
    const s = ship();
    at(s, STORM_SPOTS[0]);
    while (!s.strikes.length) {
      s.foes = [];
      step(s, {});
    }
    const [k] = s.strikes;
    expect(k.t).toBeGreaterThan(1);
    s.strikeT = 99;
    s.strikes = [k];
    at(s, { x: k.x + STORM.radius + 60, y: k.y });
    const { hull } = s.player;
    run(s, k.t + 0.1);
    expect(s.player.hull).toBe(hull);
  });

  it("strikes foes too", () => {
    const s = ship();
    at(s, RODS[0]);
    const f = makeFoe(s, "frigate", RODS[0].x + 700, RODS[0].y, 22, false);
    s.foes = [f];
    s.strikes = [{ x: f.x, y: f.y, t: 0.01, rod: false }];
    step(s, {});
    expect(f.hp).toBeLessThan(f.max);
  });

  it("surfaces three relics a day, decoded once each", () => {
    const days = Array.from({ length: 30 }, (_, i) => stormRelics(20000 + i).join());
    expect(new Set(days).size).toBeGreaterThan(5);
    const s = ship();
    const [i] = openRelics(s);
    expect(openRelics(s)).toHaveLength(STORM.relics);
    const { insignes } = s.progress;
    run(s, STORM.time + 0.2, () => at(s, STORM_SPOTS[i]));
    expect(s.progress.insignes).toBe(insignes + STORM.loot.insignes);
    expect(openRelics(s)).not.toContain(i);
    s.today++;
    expect(openRelics(s)).toHaveLength(STORM.relics);
  });

  it("leaves the relics out of the rods' reach, a step away from one, clear of rocks", () => {
    const { rocks } = generateField();
    for (const p of STORM_SPOTS) {
      const d = Math.min(...RODS.map((r) => Math.hypot(r.x - p.x, r.y - p.y)));
      expect(d).toBeGreaterThan(STORM.shelter + STORM.reach);
      expect(d).toBeLessThan(1300);
    }
    for (const p of [...STORM_SPOTS, ...RODS, ORAGE_RELAY]) {
      expect(Math.hypot(p.x - ORAGE.x, p.y - ORAGE.y)).toBeLessThan(REGIONS[3].radius + 400);
      expect(Math.min(...rocks.map((r) => Math.hypot(r.x - p.x, r.y - p.y) - r.r))).toBeGreaterThan(150);
    }
  });
});
