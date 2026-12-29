import { describe, expect, it } from "vite-plus/test";
import { TAU } from "../core/math.ts";
import { QUEST, stationDef } from "../data/quest.ts";
import { LUMEN_PIERS, MOORED, SHOWCASE } from "../data/showcase.ts";
import type { ShipId } from "../data/ships.ts";
import { step, STEP } from "./sim.ts";
import { createState, newProgress, type GameState } from "./state.ts";

const pilot = (ship: ShipId): GameState => {
  const s = createState({ ...newProgress(), level: 30, questIndex: QUEST.length, ship, ships: ["moucheron", ship] });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  s.sites = [];
  s.foes = [];
  return s;
};

const put = (s: GameState, x: number, y: number, a: number) => {
  Object.assign(s.player, { x, y, a, vx: 0, vy: 0, docked: false });
  s.dest = null;
};

/** Distance from the ship's centre to the moored hull. */
const gap = (s: GameState, m: (typeof MOORED)[number]) => {
  const ux = Math.cos(m.a);
  const uy = Math.sin(m.a);
  const dx = s.player.x - m.x;
  const dy = s.player.y - m.y;
  const t = Math.max(-m.half, Math.min(m.half, dx * ux + dy * uy));
  return Math.hypot(dx - ux * t, dy - uy * t) - m.r;
};

describe("moored ships", () => {
  it.each(["moucheron", "leviathan"] as const)(
    "are solid, and the autopilot of a %s goes around them from any side",
    (ship) => {
      const s = pilot(ship);
      const radius = ship === "moucheron" ? 16 : 32;
      for (const m of MOORED)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.05;
          const goal = { x: m.x + Math.cos(a) * 300, y: m.y + Math.sin(a) * 300 };
          // A goal against another moored ship cannot be reached: the next test covers it.
          if (MOORED.some((o) => o !== m && Math.hypot(o.x - goal.x, o.y - goal.y) < o.half + o.r + 90)) continue;
          put(s, m.x - Math.cos(a) * 300, m.y - Math.sin(a) * 300, a);
          s.dest = goal;
          let t = 0;
          for (; t < 30 && s.dest; t += STEP) {
            s.foes = [];
            step(s, {});
            expect(gap(s, m)).toBeGreaterThan(radius * 0.95);
          }
          expect(Math.hypot(s.player.x - goal.x, s.player.y - goal.y)).toBeLessThan(30);
        }
    },
  );

  it("stop a ship ordered onto them, and push out one found inside", () => {
    const s = pilot("bastion");
    for (const m of MOORED) {
      put(s, m.x, m.y + 280, -Math.PI / 2);
      s.dest = { x: m.x, y: m.y };
      for (let t = 0; t < 15; t += STEP) step(s, {});
      expect(s.dest).toBeNull();
      expect(gap(s, m)).toBeGreaterThan(22);
      put(s, m.x, m.y, 0);
      step(s, {});
      expect(gap(s, m)).toBeGreaterThan(22);
    }
  });

  it.each(["lumen", "envers"] as const)("leave the approach of %s and its berth free", (id) => {
    const { at, berth } = stationDef(id);
    for (const m of MOORED)
      for (let y = berth.y; y < 2000; y += 20)
        expect(Math.hypot(m.x - at.x, m.y - (at.y + y)) - m.half - m.r).toBeGreaterThan(120);
  });

  it("stand in L'Envers as in a mirror: what is on one side is on the other", () => {
    const all = SHOWCASE.filter((x) => x.station === "envers");
    expect(all.length).toBe(6);
    for (const x of all)
      expect(all.some((o) => o.ship === x.ship && o.at.x === -x.at.x && Math.abs(o.at.y - x.at.y) < 2)).toBe(true);
  });

  it("sit at the tips of piers that share no length", () => {
    const lengths = LUMEN_PIERS.map((p) => Math.round(Math.hypot(p.tip.x, p.tip.y)));
    expect(new Set(lengths).size).toBe(lengths.length);
  });
});
