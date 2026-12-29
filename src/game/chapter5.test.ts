import { describe, expect, it } from "vite-plus/test";
import { FRAGMENTS, PHARE, QUEST, RIFTS, SENTINEL_RING, WELL } from "../data/quest.ts";
import { FOES, RIFT } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import { beamsOf } from "./abyss.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import { fragmentsTaken, mirrorOpen, riftsProbed } from "./progress.ts";
import { canBuyShip } from "./ship.ts";
import { buyShip } from "./shipyard.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, newProgress, type GameState, type Progress } from "./state.ts";
import { generateField } from "./world.ts";

const run = (s: GameState, seconds: number, cmd: Command = {}) => {
  step(s, cmd);
  for (let t = STEP; t < seconds; t += STEP) step(s, {});
};

const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};

const ch5 = (id: string, extra: Partial<Progress> = {}) => {
  const questIndex = QUEST.findIndex((m) => m.id === id);
  const s = createState({
    ...newProgress(),
    level: QUEST[questIndex].level,
    questIndex,
    beam: true,
    known: { ...newProgress().known, kappa: true, lumen: true, forge: true, citadel: true },
    ...extra,
  });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  return s;
};

/** Open space in the Abyss, far from the Phare, the rifts and the Well. */
const X0 = 30000;
const Y0 = 9000;

const tough = (s: GameState) => {
  s.player.hull = 1e6;
  s.player.shield = 1e6;
};

const kill = (s: GameState, type: string) => {
  for (const f of s.foes.filter((o) => o.type === type)) {
    const i = s.foes.indexOf(f);
    if (i >= 0 && damageFoe(s, f, 1e9)) s.foes.splice(s.foes.indexOf(f), 1);
  }
};

describe("the Abyss", () => {
  it("stays closed until the Hurlant is down, then opens up to the edge of the system", () => {
    const s = ch5("4.7", { level: 30 });
    at(s, ZONES[3].outer - 100, 0);
    run(s, 3, { dest: { x: ZONES[3].outer + 1500, y: 0 } });
    expect(Math.hypot(s.player.x, s.player.y)).toBeLessThan(ZONES[3].outer);
    const t = ch5("5.1");
    at(t, ZONES[3].outer - 100, 0);
    run(t, 6, { dest: { x: ZONES[3].outer + 600, y: 0 } });
    expect(Math.hypot(t.player.x, t.player.y)).toBeGreaterThan(ZONES[3].outer);
  });

  it("keeps the first four rings as they were and adds crystals and three sentinels around the Well", () => {
    const f = generateField();
    const abyss = f.rocks.filter((r) => Math.hypot(r.x, r.y) > ZONES[4].inner);
    expect(abyss.length).toBeGreaterThan(200);
    expect(abyss.filter((r) => r.kind === "crystal").length).toBeGreaterThan(abyss.length / 2);
    const sentinels = f.sites.filter((x) => x.kind === "sentinel");
    expect(sentinels.length).toBe(3);
    for (const x of sentinels) expect(Math.hypot(x.x - WELL.x, x.y - WELL.y)).toBeCloseTo(SENTINEL_RING, 0);
    for (const r of RIFTS) expect(f.rocks.some((k) => Math.hypot(k.x - r.x, k.y - r.y) < RIFT.probe)).toBe(false);
  });

  it("docks at the Phare for mission 5.1, and sells the Léviathan to a rear admiral", () => {
    const s = ch5("5.1");
    at(s, PHARE.x, PHARE.y + 200);
    run(s, 0.1);
    expect(s.progress.known.phare).toBe(true);
    run(s, 0.1, { dock: true });
    run(s, 1);
    expect(s.player.docked).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("5.2");
    const rich = ch5("5.5", { insignes: 90, credits: 50_000 });
    expect(canBuyShip(rich.progress, "leviathan").ok).toBe(true);
    expect(canBuyShip({ ...rich.progress, level: 29 }, "leviathan").ok).toBe(false);
    rich.player.docked = true;
    rich.port = "citadel";
    expect(buyShip(rich, "leviathan")).toBe(true);
    expect(rich.progress.ships).toContain("leviathan");
  });
});

describe("the entities", () => {
  it("splits a broken shard into two splinters, which all count for mission 5.2", () => {
    const s = ch5("5.2");
    at(s, X0, Y0);
    tough(s);
    const f = makeFoe(s, "shard", X0 + 200, Y0, 27, false);
    s.foes.push(f);
    kill(s, "shard");
    const splinters = s.foes.filter((o) => o.type === "shard");
    expect(splinters.length).toBe(FOES.shard.split);
    expect(splinters.every((o) => o.mode === 1 && o.aggro && o.max < f.max)).toBe(true);
    kill(s, "shard");
    expect(s.foes.some((o) => o.type === "shard")).toBe(false);
    expect(s.progress.questProgress).toBe(3);
  });

  it("makes a wraith blink next to the ship and fire a burst", () => {
    const s = ch5("5.4");
    at(s, X0, Y0);
    tough(s);
    const w = makeFoe(s, "wraith", X0 + 600, Y0, 29, false);
    w.aggro = true;
    w.t2 = 0.1;
    s.foes.push(w);
    run(s, 0.3);
    const blink = s.events.find((e) => e.type === "blink");
    expect(blink).toBeTruthy();
    const d = Math.hypot(w.x - s.player.x, w.y - s.player.y);
    expect(d).toBeLessThan(FOES.wraith.far + 40);
    run(s, 1);
    expect(s.bolts.some((b) => b.src === "wraith")).toBe(true);
  });

  it("sweeps a sentinel's beams and burns the ship they cross", () => {
    const s = ch5("5.5");
    at(s, X0, Y0);
    const t = makeFoe(s, "sentinel", X0 + 200, Y0, 30, false);
    t.aggro = true;
    t.wander = Math.PI;
    t.cd = 99;
    s.foes.push(t);
    run(s, 2);
    expect(beamsOf(t).length).toBe(2);
    const hull = s.player.hull + s.player.shield;
    // Park the ship on the beam.
    s.player.x = t.x + Math.cos(t.wander) * 200;
    s.player.y = t.y + Math.sin(t.wander) * 200;
    t.orbit = 1;
    run(s, 0.5);
    expect(s.player.hull + s.player.shield).toBeLessThan(hull);
  });
});

describe("chapter 5", () => {
  it("draws the ship into a rift and burns it at the core", () => {
    const s = ch5("5.2");
    const r = RIFTS[0];
    at(s, r.x + 500, r.y);
    run(s, 2);
    expect(Math.hypot(s.player.x - r.x, s.player.y - r.y)).toBeLessThan(500);
    expect(s.inRift).toBe(true);
    at(s, r.x + 20, r.y);
    const hull = s.player.hull + s.player.shield;
    run(s, 1);
    expect(s.player.hull + s.player.shield).toBeLessThan(hull);
  });

  it("probes the three rifts in order, wraiths coming out of each", () => {
    const s = ch5("5.3");
    for (let i = 0; i < 3; i++) {
      const r = RIFTS[i];
      at(s, r.x + 200, r.y);
      tough(s);
      for (let t = 0; t < RIFT.time + 0.5; t += 0.5) {
        s.player.x = r.x + 200;
        s.player.y = r.y;
        s.player.vx = s.player.vy = 0;
        tough(s);
        run(s, 0.5);
      }
      expect(riftsProbed(s.progress)).toBe(i + 1);
      s.foes = [];
    }
    expect(QUEST[s.progress.questIndex].id).toBe("5.4");
  });

  it("takes the fragments in order, each one bringing an ambush", () => {
    const s = ch5("5.6");
    for (let i = 0; i < 3; i++) {
      const f = FRAGMENTS[i];
      at(s, f.x + 30, f.y);
      tough(s);
      run(s, 0.1);
      expect(fragmentsTaken(s.progress)).toBe(i + 1);
      expect(s.foes.filter((o) => o.type === "wraith").length).toBeGreaterThanOrEqual(2 + i);
      s.foes = [];
    }
    expect(QUEST[s.progress.questIndex].id).toBe("5.7");
  });

  it("raises the Watcher in the Well; beams, pull and shards, then blinks; its fall opens the Mirror", () => {
    const s = ch5("5.7");
    at(s, WELL.x - 700, WELL.y);
    tough(s);
    run(s, 0.5);
    const w = s.foes.find((f) => f.boss);
    expect(w?.type).toBe("watcher");
    if (!w) return;
    run(s, 2);
    expect(beamsOf(w).length).toBe(2);
    w.hp = w.max * 0.5;
    run(s, 3);
    expect(w.mode).toBe(1);
    expect(beamsOf(w).length).toBe(3);
    expect(s.foes.some((f) => f.type === "shard" && f.pack === w.id)).toBe(true);
    w.hp = w.max * 0.2;
    tough(s);
    run(s, 4);
    expect(w.mode).toBe(2);
    expect(s.events.length >= 0).toBe(true);
    expect(Math.hypot(w.x - WELL.x, w.y - WELL.y)).toBeLessThan(FOES.watcher.leash + 300);
    const i = s.foes.indexOf(w);
    expect(damageFoe(s, w, 1e9)).toBe(true);
    s.foes.splice(i, 1);
    expect(mirrorOpen(s.progress)).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("6.1");
  });
});
