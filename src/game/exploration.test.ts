import { describe, expect, it } from "vite-plus/test";
import { EXPLORE } from "../data/exploration.ts";
import { QUEST } from "../data/quest.ts";
import { ZONES, zoneIndexAt } from "../data/zones.ts";
import { launchProbe, openSites, siteFuzz, sitesOf, siteSpec } from "./exploration.ts";
import { inSafeZone } from "./foes.ts";
import { step, STEP } from "./sim.ts";
import { createState, newProgress, type GameState, type Progress } from "./state.ts";

const DAY = 20_813;

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({ ...newProgress(), level: 30, questIndex: QUEST.length, ...extra });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  s.player.hull = 1e6;
  s.player.shield = 1e6;
  s.today = DAY;
  return s;
};

const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};

const run = (s: GameState, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) {
    step(s, {});
    s.player.hull = 1e6;
  }
};

describe("hidden sites", () => {
  it("are drawn each day, two per zone within reach, out of safe zones", () => {
    const p = { ...newProgress(), level: 30, questIndex: QUEST.length };
    const a = sitesOf(DAY, p);
    expect(a).toHaveLength(ZONES.length * EXPLORE.perZone);
    for (const site of a) {
      expect(zoneIndexAt(Math.hypot(site.x, site.y))).toBe(site.zone);
      expect(inSafeZone(site.x, site.y)).toBe(false);
    }
    expect(sitesOf(DAY, p)).toEqual(a);
    expect(sitesOf(DAY + 1, p)).not.toEqual(a);
    const early = sitesOf(DAY, { ...newProgress(), level: 6 });
    expect(early.every((site) => site.zone <= 1)).toBe(true);
  });

  it("need the probes of level 5 and a known day", () => {
    expect(openSites(pilot({ level: 4 }))).toEqual([]);
    const s = pilot();
    s.today = 0;
    expect(openSites(s)).toEqual([]);
  });

  it("probes narrow a site down: a wide circle, a small one, then the spot", () => {
    const s = pilot();
    const site = openSites(s).find((x) => x.zone === 2);
    if (!site) throw new Error("no site");
    at(s, site.x + 1000, site.y);
    expect(siteFuzz(s, site)).toBeNull();
    expect(launchProbe(s)).toBe(true);
    expect(siteFuzz(s, site)).toBe(EXPLORE.fuzz[0]);
    at(s, site.x - 900, site.y + 300);
    launchProbe(s);
    expect(siteFuzz(s, site)).toBe(EXPLORE.fuzz[1]);
    at(s, site.x, site.y - 1100);
    launchProbe(s);
    expect(siteFuzz(s, site)).toBe(0);
    expect(s.probeStock).toBe(EXPLORE.probes - 3);
    at(s, site.x + EXPLORE.see - 20, site.y);
    s.probes = [];
    expect(siteFuzz(s, site)).toBe(0);
  });

  it("probes run out, fade away and come back", () => {
    const s = pilot();
    const o = { x: (ZONES[2].inner + ZONES[2].outer) / 2, y: 0 };
    at(s, o.x, o.y);
    for (let i = 0; i < EXPLORE.probes; i++) expect(launchProbe(s)).toBe(true);
    expect(launchProbe(s)).toBe(false);
    run(s, EXPLORE.restock + 0.1);
    expect(s.probeStock).toBe(1);
    run(s, EXPLORE.life);
    expect(s.probes).toHaveLength(0);
  });

  it("a faint signal warns once when a site is near", () => {
    const s = pilot();
    const site = openSites(s).find((x) => x.zone === 1);
    if (!site) throw new Error("no site");
    at(s, site.x + EXPLORE.faint - 100, site.y);
    step(s, {});
    expect(s.events.filter((e) => e.type === "siteSignal")).toHaveLength(1);
    step(s, {});
    expect(s.events.filter((e) => e.type === "siteSignal")).toHaveLength(1);
  });

  it("staying on a site decodes it; it pays, counts for the dailies, and is gone for the day", () => {
    const s = pilot();
    s.progress.dailies = {
      day: DAY,
      streak: 0,
      lastFull: 0,
      list: [{ kind: "explore", goal: 1, progress: 0, done: false }],
    };
    const site = openSites(s).find((x) => x.zone === 3);
    if (!site) throw new Error("no site");
    const rng = s.rng;
    s.rng = () => 0.99;
    at(s, site.x + 20, site.y);
    step(s, {});
    s.rng = rng;
    expect(s.decode?.index).toBe(site.index);
    expect(s.decode?.ambush).toBe(false);
    const credits = s.progress.credits;
    run(s, EXPLORE.decode);
    expect(s.progress.explored.done).toContain(site.index);
    expect(openSites(s).some((x) => x.index === site.index)).toBe(false);
    expect(s.progress.sites).toBe(1);
    expect(s.progress.credits).toBeGreaterThanOrEqual(credits + siteSpec(site).credits * s.progress.level);
    expect(s.progress.dailies.list[0].done).toBe(true);
    if (site.kind === "archive") expect(s.progress.archives).toBe(1);
  });

  it("leaving a site starts the decoding over; it may draw an ambush", () => {
    const s = pilot();
    const site = openSites(s).find((x) => x.zone === 1);
    if (!site) throw new Error("no site");
    const rng = s.rng;
    s.rng = () => 0.01;
    at(s, site.x, site.y);
    step(s, {});
    s.rng = rng;
    expect(s.decode?.ambush).toBe(true);
    expect(s.foes.filter((f) => f.aggro).length).toBeGreaterThanOrEqual(EXPLORE.guards);
    run(s, 2);
    at(s, site.x + EXPLORE.radius * 2 + 50, site.y);
    step(s, {});
    expect(s.decode).toBeNull();
  });

  it("a new day brings new sites", () => {
    const s = pilot();
    s.progress.explored = { day: DAY - 1, done: [0, 1, 2] };
    step(s, {});
    expect(s.progress.explored).toEqual({ day: DAY, done: [] });
  });
});
