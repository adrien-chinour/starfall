import { describe, expect, it } from "vite-plus/test";
import { shipClass } from "../data/ships.ts";
import { makeFoe } from "./combat.ts";
import { step } from "./sim.ts";
import { createState, newProgress } from "./state.ts";

/** First salvo of a Léviathan heading +x, on a raider at `d` u and at the angle `a`. */
const salvo = (d: number, a: number) => {
  const s = createState({ ...newProgress(), level: 30, questIndex: 25, ship: "leviathan", ships: ["leviathan"] });
  Object.assign(s, { rocks: [], sites: [], foes: [], grid: { cell: 256, maxR: 0, cells: new Map() } });
  Object.assign(s.player, { x: 9000, y: 0, a: 0, vx: 0, vy: 0, docked: false, turretA: a });
  const foe = makeFoe(s, "raider", 9000 + Math.cos(a) * d, Math.sin(a) * d, 1, false);
  foe.aggro = false;
  s.foes.push(foe);
  for (let i = 0; i < 240; i++) {
    step(s, {});
    // The escort's drones fire too: only the ship's salvo comes four at a time.
    const shots = s.events.filter((e) => e.type === "fire");
    if (shots.length >= 4) return { s, foe, bolts: s.bolts.filter((b) => !b.hostile).slice(-4) };
  }
  throw new Error("no salvo");
};

describe("Léviathan's side turrets", () => {
  it("are two per prow, mirrored", () => {
    const { guns } = shipClass("leviathan");
    expect(guns).toHaveLength(4);
    for (const g of guns) expect(guns).toContainEqual({ x: g.x, y: -g.y });
  });

  it("converge: every bolt of a salvo ahead passes through the target", () => {
    for (const d of [150, 300, 420]) {
      const { s, foe, bolts } = salvo(d, 0);
      expect(bolts).toHaveLength(4);
      for (const b of bolts) {
        const vx = b.vx - s.player.vx;
        const vy = b.vy - s.player.vy;
        const miss = Math.abs((foe.x - b.x) * vy - (foe.y - b.y) * vx) / Math.hypot(vx, vy);
        expect(miss).toBeLessThan(8);
      }
    }
  });
});
