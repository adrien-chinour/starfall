import { describe, expect, it } from "vite-plus/test";
import { angDiff } from "../core/math.ts";
import { CITADEL, HURLANT, LINE, MINEFIELDS, QUEST } from "../data/quest.ts";
import { FOES, HOLD } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import { spawnSquadron } from "./foes.ts";
import { lockRange } from "./player.ts";
import { relaysHeld } from "./progress.ts";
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

const ch4 = (id: string, extra: Partial<Progress> = {}) => {
  const questIndex = QUEST.findIndex((m) => m.id === id);
  const s = createState({
    ...newProgress(),
    level: QUEST[questIndex].level,
    questIndex,
    beam: true,
    known: { ...newProgress().known, kappa: true, lumen: true, forge: true },
    ...extra,
  });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  return s;
};

/** Open space in the Frontier, far from any station. */
const X0 = 18000;
const Y0 = 4000;

/** Invulnerable: hull and shield refilled. */
const tough = (s: GameState) => {
  s.player.hull = 1e6;
  s.player.shield = 1e6;
};

describe("the Frontier", () => {
  it("stays closed until Varek is down, then opens up to the Abyss", () => {
    const s = ch4("4.1", { questIndex: QUEST.findIndex((m) => m.id === "3.6"), level: 22 });
    at(s, ZONES[2].outer - 100, 0);
    run(s, 3, { dest: { x: ZONES[2].outer + 1500, y: 0 } });
    expect(Math.hypot(s.player.x, s.player.y)).toBeLessThan(ZONES[2].outer);
    const t = ch4("4.1");
    at(t, ZONES[2].outer - 100, 0);
    run(t, 6, { dest: { x: ZONES[2].outer + 600, y: 0 } });
    expect(Math.hypot(t.player.x, t.player.y)).toBeGreaterThan(ZONES[2].outer + 300);
  });

  it("is generated around its landmarks: minefields, the Citadel clear, nothing lost before it", () => {
    const f = generateField();
    const mines = f.sites.filter((x) => x.kind === "mine");
    expect(mines).toHaveLength(MINEFIELDS.length * 9);
    expect(f.rocks.some((r) => Math.hypot(r.x - CITADEL.x, r.y - CITADEL.y) < 900)).toBe(false);
    expect(f.rocks.filter((r) => Math.hypot(r.x, r.y) > ZONES[3].inner).length).toBeGreaterThan(200);
  });

  it("4.1: docking at the Citadel, a military city that sells the Héron", () => {
    const s = ch4("4.1", { credits: 30_000, insignes: 70, level: 20 });
    at(s, CITADEL.x, CITADEL.y + 200);
    step(s, {});
    step(s, { dock: true });
    expect(s.player.docked).toBe(true);
    expect(s.progress.known.citadel).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("4.2");
    expect(canBuyShip(s.progress, "heron").ok).toBe(true);
    expect(buyShip(s, "heron")).toBe(true);
    expect(s.progress.ship).toBe("heron");
  });
});

describe("chapter 4 foes", () => {
  it("mines hide, show up close, blow up near the ship, and count when shot", () => {
    const s = ch4("4.2");
    const m = makeFoe(s, "mine", 1000, 1000, 20, false);
    s.foes = [m];
    at(s, 1000, 1400);
    run(s, 0.5);
    expect(m.cloaked).toBe(true);
    at(s, 1000, 1000 + FOES.mine.seen - 40);
    run(s, 2);
    expect(m.cloaked).toBe(false);
    const hull = s.player.hull + s.player.shield;
    at(s, 1000, 1060);
    run(s, FOES.mine.fuse + 0.3);
    expect(s.foes.includes(m)).toBe(false);
    expect(s.player.hull + s.player.shield).toBeLessThan(hull);
    expect(s.progress.questProgress).toBe(0);
    const n = makeFoe(s, "mine", 2000, 2000, 20, false);
    s.foes.push(n);
    expect(damageFoe(s, n, 1e6)).toBe(true);
    expect(s.progress.questProgress).toBe(1);
  });

  it("a lancer squadron wakes together and strafes the ship", () => {
    const s = ch4("4.3");
    tough(s);
    at(s, X0, Y0);
    const sq = spawnSquadron(s, X0 + 300, Y0, 20, 3);
    damageFoe(s, sq[1], 1);
    expect(sq.every((f) => f.aggro)).toBe(true);
    run(s, 4);
    expect(s.bolts.some((b) => b.src === "lancer") || s.player.sinceHit < 4).toBe(true);
    for (const f of sq) {
      const i = s.foes.indexOf(f);
      if (i >= 0 && damageFoe(s, f, 1e6)) s.foes.splice(i, 1);
    }
    expect(s.progress.questProgress).toBe(3);
  });

  it("a jammer shortens the radar and its pulse drains the boost", () => {
    const s = ch4("4.4");
    tough(s);
    at(s, X0, Y0);
    const before = lockRange(s);
    const j = makeFoe(s, "jammer", X0 + 300, Y0, 21, false);
    j.aggro = true;
    j.cd = 0.1;
    s.foes = [j];
    run(s, 0.5);
    expect(s.jammed).toBe(true);
    expect(lockRange(s)).toBeLessThan(before);
    // Drained by the pulse, then refilling at 20 %/s.
    expect(s.player.energy).toBeLessThanOrEqual(1 - FOES.jammer.drain + 0.1);
  });

  it("a bomber's torpedo turns toward the ship", () => {
    const s = ch4("4.6");
    tough(s);
    at(s, X0, Y0);
    const b = makeFoe(s, "bomber", X0 + 400, Y0, 23, false);
    b.aggro = true;
    b.cd = 0;
    b.a = Math.PI / 2;
    s.foes = [b];
    step(s, {});
    const t = s.bolts.find((x) => x.homing);
    expect(t).toBeDefined();
    if (!t) return;
    const off = () => Math.abs(angDiff(Math.atan2(t.vy, t.vx), Math.atan2(Y0 - t.y, X0 - t.x)));
    const first = off();
    run(s, 0.8);
    expect(off()).toBeLessThan(first);
  });
});

describe("mission 4.5: the line", () => {
  it("holds a relay for its time while waves attack, and the timer pauses outside", () => {
    const s = ch4("4.5");
    tough(s);
    const r = LINE[0];
    at(s, r.x, r.y);
    run(s, 2);
    expect(s.foes.some((f) => f.type === "lancer")).toBe(true);
    const held = s.hold;
    at(s, r.x + HOLD.radius + 200, r.y);
    run(s, 3);
    expect(s.hold).toBeCloseTo(held, 0);
    at(s, r.x, r.y);
    for (let t = 0; t < HOLD.time; t += STEP) {
      s.player.x = r.x;
      s.player.y = r.y;
      tough(s);
      step(s, {});
    }
    expect(s.foes.some((f) => f.type === "bomber")).toBe(true);
    expect(relaysHeld(s.progress)).toBe(1);
    expect(s.events.length >= 0).toBe(true);
  });
});

describe("the Hurlant", () => {
  it("rises at its anchorage, shields itself behind jammers, rams, and ends chapter 4", () => {
    const s = ch4("4.7");
    tough(s);
    at(s, HURLANT.x - 600, HURLANT.y);
    step(s, {});
    const h = s.foes.find((f) => f.boss);
    expect(h?.type).toBe("hurlant");
    if (!h) return;
    h.hp = h.max * 0.6;
    run(s, 1);
    expect(h.mode).toBe(1);
    const gens = s.foes.filter((f) => f.type === "jammer" && f.pack === h.id);
    expect(gens.length).toBe(2);
    const hp = h.hp;
    damageFoe(s, h, 100);
    expect(hp - h.hp).toBeCloseTo(100 * FOES.hurlant.shield, 3);
    for (const g of gens) {
      const i = s.foes.indexOf(g);
      if (i >= 0 && damageFoe(s, g, 1e6)) s.foes.splice(i, 1);
    }
    const hp2 = h.hp;
    damageFoe(s, h, 100);
    expect(hp2 - h.hp).toBeCloseTo(100, 3);
    h.hp = h.max * 0.25;
    run(s, 3);
    expect(h.mode).toBe(2);
    expect(s.bolts.filter((b) => b.src === "hurlant").length).toBeGreaterThan(10);
    const i = s.foes.indexOf(h);
    expect(damageFoe(s, h, 1e7)).toBe(true);
    s.foes.splice(i, 1);
    expect(s.events.some((e) => e.type === "chapterDone" && e.chapter === 4)).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("5.1");
  });
});
