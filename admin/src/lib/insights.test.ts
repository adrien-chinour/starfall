import { describe, expect, it } from "vite-plus/test";
import { QUEST } from "../../../src/data/quest.ts";
import { ZONES } from "../../../src/data/zones.ts";
import { change, contractName, funnel, itemName, mapPoint, retention, shipName, worstStep } from "./insights.ts";

describe("dashboard insights", () => {
  it("compares with the period before only when it had something", () => {
    expect(change(12, 10)).toBeCloseTo(0.2);
    expect(change(5, 10)).toBeCloseTo(-0.5);
    expect(change(5, 0)).toBeNull();
    expect(change(5, undefined)).toBeNull();
  });

  it("sums the returns over the cohorts whose day has come", () => {
    expect(
      retention([
        { day: 1, players: 4, d1: 2, d7: 1 },
        { day: 2, players: 6, d1: 3, d7: null },
        { day: 8, players: 3, d1: null, d7: null },
      ]),
    ).toEqual({ d1: { players: 10, back: 5 }, d7: { players: 4, back: 1 } });
    expect(retention([])).toEqual({ d1: null, d7: null });
  });

  it("walks the quest in its order up to the furthest mission, and finds the biggest loss", () => {
    const [a, b, c] = QUEST;
    const steps = funnel({
      players: 10,
      flew: 8,
      missions: [
        { id: c.id, players: 2 },
        { id: a.id, players: 7 },
        { id: "9.9", players: 5 },
      ],
    });
    expect(steps.map((s) => [s.key, s.players, s.lost])).toEqual([
      ["new", 10, 0],
      ["flew", 8, 2],
      [a.id, 7, 1],
      [b.id, 0, 7],
      [c.id, 2, 0],
    ]);
    expect(steps[2].share).toBeCloseTo(0.7);
    expect(steps[2].label).toBe(`${a.id} · ${a.name}`);
    expect(worstStep(steps)?.key).toBe(b.id);
    expect(funnel({ players: 0, flew: 0, missions: [] }).map((s) => s.share)).toEqual([0, 0]);
  });

  it("draws zones as rings of equal width, keeping the angle", () => {
    const n = ZONES.length;
    expect(mapPoint(0, 0)).toEqual([0, 0]);
    const [x, y] = mapPoint(ZONES[0].outer, 0);
    expect(x).toBeCloseTo(1 / n);
    expect(y).toBeCloseTo(0);
    const mid = (ZONES[2].inner + ZONES[2].outer) / 2;
    const [, y2] = mapPoint(0, mid);
    expect(y2).toBeCloseTo(2.5 / n);
    const [x3, y3] = mapPoint(1e9, 1e9);
    expect(Math.hypot(x3, y3)).toBeCloseTo(1);
  });

  it("names the side content as the game does, the raw key otherwise", () => {
    expect(contractName("bounty")).toBe("Prime");
    expect(itemName("nanites")).toBe("Nanites de réparation");
    expect(shipName("moucheron")).toBe("Moucheron");
    expect(shipName("inconnu")).toBe("inconnu");
  });
});
