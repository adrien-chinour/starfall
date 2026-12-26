import { describe, expect, it } from "vite-plus/test";
import { FrameStats, ResolutionGovernor } from "./perf.ts";

const run = (g: ResolutionGovernor, ms: number, seconds: number) => {
  const changes: number[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const d = g.frame(ms);
    if (d !== null) changes.push(d);
  }
  return changes;
};

describe("frame statistics", () => {
  it("give the rate of the median frame, whatever a few stalls", () => {
    const f = new FrameStats(3000);
    for (let i = 0; i < 170; i++) f.add(16.7);
    for (let i = 0; i < 5; i++) f.add(120);
    expect(f.fps()).toBeCloseTo(60, 0);
    expect(f.quantile(0.99)).toBe(120);
  });

  it("keep only the last window", () => {
    const f = new FrameStats(1000);
    for (let i = 0; i < 100; i++) f.add(50);
    expect(f.count).toBe(20);
  });
});

describe("resolution governor", () => {
  it("leaves a smooth game alone", () => {
    expect(run(new ResolutionGovernor(2), 16.7, 60)).toEqual([]);
  });

  it("steps the resolution down while the game runs slow, down to 1", () => {
    const g = new ResolutionGovernor(1.75);
    expect(run(g, 40, 60)).toEqual([1.5, 1.25, 1]);
    expect(g.dpr).toBe(1);
  });

  it("waits for two slow windows in a row, and ignores pauses", () => {
    const g = new ResolutionGovernor(2);
    expect(run(g, 40, 4)).toEqual([]);
    expect(run(g, 1000, 30)).toEqual([]);
  });
});
