import { describe, expect, it } from "vite-plus/test";
import { mulberry32 } from "../core/rng.ts";
import { angDiff } from "../core/math.ts";
import { gradeAt, GRADES } from "./grades.ts";
import { QUEST } from "./quest.ts";
import { levelAt } from "./zones.ts";

describe("data", () => {
  it("raises enemy level with distance", () => {
    expect(levelAt(600)).toBe(1);
    expect(levelAt(2900)).toBeGreaterThanOrEqual(4);
    expect(levelAt(3100)).toBeGreaterThanOrEqual(5);
  });

  it("maps levels to grades", () => {
    expect(GRADES[gradeAt(1)].name).toBe("Cadet");
    expect(GRADES[gradeAt(5)].name).toBe("Lieutenant");
    expect(GRADES[gradeAt(99)].name).toBe("Amiral");
  });

  it("orders missions by level", () => {
    for (let i = 1; i < QUEST.length; i++) expect(QUEST[i].level).toBeGreaterThanOrEqual(QUEST[i - 1].level);
  });

  it("has a deterministic rng and a wrapped angle difference", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(angDiff(Math.PI * 1.9, 0)).toBeCloseTo(-Math.PI * 0.1);
  });
});
