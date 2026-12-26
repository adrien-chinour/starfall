import { describe, expect, it } from "vite-plus/test";
import { DAILY, ROVERS } from "../data/endgame.ts";
import { QUEST } from "../data/quest.ts";
import { ZONES } from "../data/zones.ts";
import { damageFoe, foeRadius, makeFoe } from "./combat.ts";
import { dailyEvent, dailyReward, drawDailies } from "./dailies.ts";
import { inSafeZone } from "./foes.ts";
import { roverOpen, spawnRover } from "./rovers.ts";
import { step, STEP } from "./sim.ts";
import { createState, newProgress, type GameState, type Progress } from "./state.ts";

const DAY = 20_813;

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({ ...newProgress(), beam: true, ...extra });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  s.player.hull = 1e6;
  s.player.shield = 1e6;
  s.today = DAY;
  return s;
};

const open = (zone: number) => {
  const r = (ZONES[zone].inner + ZONES[zone].outer) / 2;
  for (let a = 0; ; a += 0.1) {
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (!inSafeZone(x, y, 4)) return { x, y };
  }
};

const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};

const after = (id: string) => QUEST.findIndex((m) => m.id === id) + 1;

describe("daily missions", () => {
  it("draws three missions per day, the same all day, others the next day", () => {
    const p = { ...newProgress(), level: 10, beam: true };
    const a = drawDailies(p, DAY);
    expect(a).toHaveLength(DAILY.count);
    expect(new Set(a.map((d) => d.kind)).size).toBe(3);
    expect(drawDailies(p, DAY)).toEqual(a);
    const week = Array.from({ length: 7 }, (_, i) => JSON.stringify(drawDailies(p, DAY + 1 + i)));
    expect(week.some((w) => w !== JSON.stringify(a))).toBe(true);
    const fresh = { ...newProgress(), level: 1 };
    for (let d = 0; d < 30; d++)
      for (const x of drawDailies(fresh, DAY + d))
        expect(["elite", "named", "incident", "salvage"]).not.toContain(x.kind);
  });

  it("are drawn on the first step of the day, and again when the day changes", () => {
    const s = pilot({ level: 8 });
    step(s, {});
    expect(s.progress.dailies.day).toBe(DAY);
    const list = s.progress.dailies.list;
    expect(list).toHaveLength(3);
    step(s, {});
    expect(s.progress.dailies.list).toBe(list);
    s.today = DAY + 1;
    step(s, {});
    expect(s.progress.dailies.day).toBe(DAY + 1);
    expect(s.events.some((e) => e.type === "toast" && e.text.includes("journalières"))).toBe(true);
  });

  it("pay as they are filled, and the three together pay a streak bonus", () => {
    const s = pilot({ level: 10 });
    s.progress.dailies = {
      day: DAY,
      streak: 2,
      lastFull: DAY - 1,
      list: [
        { kind: "hunt", goal: 2, progress: 0, done: false },
        { kind: "elite", goal: 1, progress: 0, done: false },
        { kind: "scrap", goal: 10, progress: 0, done: false },
      ],
    };
    const o = open(1);
    at(s, o.x, o.y);
    const insignes = s.progress.insignes;
    const credits = s.progress.credits;
    const r = dailyReward(s.progress);
    for (const elite of [false, true]) {
      const f = makeFoe(s, "drone", o.x + 200, o.y, 10, elite);
      s.foes.push(f);
      if (damageFoe(s, f, 1e12)) s.foes.splice(s.foes.indexOf(f), 1);
    }
    expect(s.progress.dailies.list[0].done).toBe(true);
    expect(s.progress.dailies.list[1].done).toBe(true);
    expect(s.progress.credits).toBeGreaterThanOrEqual(credits + 2 * r.credits);
    dailyEvent(s, "scrap", 25);
    expect(s.progress.dailies.list[2]).toMatchObject({ progress: 10, done: true });
    expect(s.progress.dailies.streak).toBe(3);
    expect(s.progress.dailies.lastFull).toBe(DAY);
    expect(s.progress.insignes).toBe(insignes + 3 * DAILY.insignes + 3);
    dailyEvent(s, "scrap", 25);
    expect(s.progress.insignes).toBe(insignes + 3 * DAILY.insignes + 3);
  });

  it("a missed day breaks the streak", () => {
    const s = pilot({ level: 10 });
    s.progress.dailies = { day: DAY - 2, list: [], streak: 5, lastFull: DAY - 2 };
    step(s, {});
    expect(s.progress.dailies.streak).toBe(0);
  });

  it("counts distance flown under power, not jumps", () => {
    const s = pilot({ level: 5 });
    s.progress.dailies = {
      day: DAY,
      streak: 0,
      lastFull: 0,
      list: [{ kind: "travel", goal: 1000, progress: 0, done: false }],
    };
    const o = open(1);
    at(s, o.x, o.y);
    s.dest = { x: o.x + 3000, y: o.y };
    for (let t = 0; t < 12; t += STEP) step(s, {});
    expect(s.progress.dailies.list[0].done).toBe(true);
  });
});

describe("roaming bosses", () => {
  it("roam a zone only once its chapter is over", () => {
    expect(roverOpen(newProgress(), 0)).toBe(false);
    expect(roverOpen({ ...newProgress(), questIndex: after("1.5") }, 0)).toBe(true);
    expect(roverOpen({ ...newProgress(), questIndex: after("1.5") }, 1)).toBe(false);
    expect(roverOpen({ ...newProgress(), questIndex: QUEST.length }, 4)).toBe(true);
  });

  it("rise after enough flight in an open zone, with an escort", () => {
    const s = pilot({ level: 14, questIndex: after("2.6") });
    const o = open(1);
    at(s, o.x, o.y);
    s.roverT = ROVERS.every;
    const rng = s.rng;
    s.rng = () => 0.2;
    step(s, {});
    s.rng = rng;
    const f = s.foes.find((x) => x.rover);
    expect(f?.name).toBe(ROVERS.bosses[1].name);
    expect(f?.affixes).toHaveLength(3);
    expect(s.foes.filter((x) => f && x.pack === f.id)).toHaveLength(ROVERS.escorts);
    expect(s.events.some((e) => e.type === "roverSpawn")).toBe(true);
  });

  it("is a far tougher, bigger elite that stays around, and pays insignia when it falls", () => {
    const s = pilot({ level: 14, questIndex: after("2.6") });
    const o = open(1);
    at(s, o.x, o.y);
    const f = spawnRover(s, 1, o.x + 500, o.y);
    const elite = makeFoe(s, "raider", o.x, o.y, f.lv, true);
    expect(f.max).toBeGreaterThan(elite.max * 5);
    expect(foeRadius(f)).toBeGreaterThan(foeRadius(elite) * 1.5);
    at(s, o.x + 500 + 2500, o.y);
    step(s, {});
    expect(s.foes.includes(f)).toBe(true);
    at(s, o.x + 500 + 3400, o.y);
    step(s, {});
    expect(s.foes.includes(f)).toBe(false);
    s.foes.push(f);
    const insignes = s.progress.insignes;
    if (damageFoe(s, f, 1e15)) s.foes.splice(s.foes.indexOf(f), 1);
    expect(s.progress.insignes).toBe(insignes + ROVERS.insignes[1]);
    expect(s.progress.rovers).toBe(1);
    expect(s.events.some((e) => e.type === "roverKill")).toBe(true);
  });
});
