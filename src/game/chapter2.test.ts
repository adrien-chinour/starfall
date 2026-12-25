import { describe, expect, it } from "vite-plus/test";
import { HIVE, KAPPA, QUEST, VIGILANT } from "../data/quest.ts";
import { AFFIXES, FOES } from "../data/tuning.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import { spawnSwarm } from "./foes.ts";
import { activeMission, questOver } from "./progress.ts";
import { salvageable } from "./salvage.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, newProgress, type GameState } from "./state.ts";
import { questTarget } from "./targets.ts";
import { generateField, rockRadius } from "./world.ts";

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

const ch2 = (id: string, extra: Partial<ReturnType<typeof newProgress>> = {}) => {
  const questIndex = QUEST.findIndex((m) => m.id === id);
  return createState({ ...newProgress(), level: QUEST[questIndex].level, questIndex, beam: questIndex > 5, ...extra });
};

describe("debris field", () => {
  it("is the same field every time, with its landmarks clear", () => {
    const a = generateField();
    const b = generateField();
    expect(a.rocks.length).toBe(b.rocks.length);
    expect(a.rocks[400]).toEqual(b.rocks[400]);
    expect(a.rocks.length).toBeGreaterThan(600);
    expect(a.rocks.filter((r) => r.kind === "vigilant")).toHaveLength(1);
    expect(a.sites.filter((x) => x.kind === "nest").length).toBeGreaterThanOrEqual(4);
    expect(a.sites.filter((x) => x.kind === "turret" && x.vigilant)).toHaveLength(3);
    expect(a.sites.filter((x) => x.kind === "turret" && !x.vigilant).length).toBeGreaterThanOrEqual(10);
    expect(a.rocks.some((r) => Math.hypot(r.x - KAPPA.x, r.y - KAPPA.y) < 420)).toBe(false);
  });
});

describe("chapter 2", () => {
  it("opens with the outpost Kappa once chapter 1 is over", () => {
    const s = createState({ ...newProgress(), level: 5, questIndex: 4 });
    s.rocks = [];
    at(s, 0, 2990);
    s.player.vy = 150;
    run(s, 1, { dest: { x: 0, y: 3400 } });
    expect(s.events.some((e) => e.type === "chapterDone" && e.chapter === 1)).toBe(true);
    expect(activeMission(s.progress)?.id).toBe("2.1");
  });

  it("docks at Kappa: mission done, beam installed, new home and jump destination", () => {
    const s = ch2("2.1");
    at(s, KAPPA.x, KAPPA.y + 200);
    step(s, {});
    expect(s.progress.known.kappa).toBe(true);
    step(s, { dock: true });
    expect(s.player.docked).toBe(true);
    expect(s.port).toBe("kappa");
    expect(s.progress.home).toBe("kappa");
    expect(s.progress.known.kappa).toBe(true);
    expect(s.progress.beam).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("2.2");
  });

  it("tows a destroyed ship to the last station docked at", () => {
    const s = ch2("2.2", { home: "kappa" });
    s.port = "kappa";
    at(s, KAPPA.x + 1500, KAPPA.y);
    s.player.shield = 0;
    s.player.hull = 1;
    s.bolts.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, life: 1, dmg: 99, hostile: true });
    run(s, 3);
    expect(s.player.docked).toBe(true);
    expect(Math.hypot(s.player.x - KAPPA.x, s.player.y - KAPPA.y)).toBeLessThan(200);
  });

  it("salvages a wreck with the beam: loot, quest progress, then the wreck is empty", () => {
    const s = ch2("2.2");
    const i = s.rocks.findIndex((r) => r.kind === "wreck" && Math.hypot(r.x, r.y) > 3500 && r.r < 40);
    const r = s.rocks[i];
    at(s, r.x + rockRadius(r) + 220, r.y);
    s.foes = [];
    step(s, { salvage: i });
    expect(s.salvage?.rock).toBe(i);
    run(s, 14);
    expect(salvageable(s, i)).toBe(false);
    expect(s.progress.scrap).toBeGreaterThan(0);
    expect(s.progress.salvages).toBe(1);
    expect(s.progress.questProgress).toBe(1);
  });

  it("drops the salvage on a manual move", () => {
    const s = ch2("2.2");
    const i = s.rocks.findIndex((r) => r.kind === "wreck" && Math.hypot(r.x, r.y) > 3500);
    step(s, { salvage: i });
    step(s, { dest: { x: 0, y: 0 } });
    expect(s.salvage).toBeNull();
  });

  it("raises a turret on its site, counts its destruction, and leaves the site empty for a while", () => {
    const s = ch2("2.3");
    const k = s.sites.findIndex((x) => x.kind === "turret" && !x.vigilant);
    const site = s.sites[k];
    at(s, site.x + 900, site.y);
    step(s, {});
    const t = s.foes.find((f) => f.site === k);
    expect(t?.type).toBe("turret");
    if (!t) return;
    const x0 = t.x;
    run(s, 2);
    expect(t.x).toBe(x0);
    const j = s.foes.indexOf(t);
    expect(damageFoe(s, t, 1e6)).toBe(true);
    s.foes.splice(j, 1);
    step(s, {});
    expect(s.progress.questProgress).toBe(1);
    expect(s.foes.some((f) => f.site === k)).toBe(false);
    expect(s.siteState[k].until).toBeGreaterThan(s.time);
  });

  it("breeds swarm drones from a nest, up to its brood size", () => {
    const s = ch2("2.5");
    const k = s.sites.findIndex((x) => x.kind === "nest");
    const site = s.sites[k];
    at(s, site.x + 400, site.y);
    s.player.hull = s.player.shield = 1e9;
    run(s, 30);
    const nest = s.foes.find((f) => f.site === k);
    expect(nest?.type).toBe("nest");
    const brood = s.foes.filter((f) => f.pack === nest?.id);
    expect(brood.length).toBeGreaterThan(0);
    expect(brood.length).toBeLessThanOrEqual(FOES.nest.brood);
  });

  it("swarm drones dive through the player and survive the contact", () => {
    const s = ch2("2.3");
    s.rocks = [];
    s.sites = [];
    s.siteState = [];
    at(s, 4000, 3000);
    s.player.hull = 1e6;
    s.player.shield = 0;
    const pack = spawnSwarm(s, 4100, 3000, 8, 4);
    for (const f of pack) f.hp = f.max = 1e9;
    run(s, 12);
    expect(s.player.hull).toBeLessThan(1e6);
    expect(pack.every((f) => s.foes.includes(f))).toBe(true);
  });

  it("armoured elites take less damage", () => {
    const s = createState();
    const f = makeFoe(s, "raider", 500, 500, 5, true);
    f.affixes = ["armored"];
    const hp = f.hp;
    damageFoe(s, f, 10);
    expect(hp - f.hp).toBeCloseTo(10 * AFFIXES.armored.damage);
  });

  it("gives the black box when the Vigilant is salvaged during its mission", () => {
    const s = ch2("2.4");
    s.sites = [];
    s.siteState = [];
    const i = s.rocks.findIndex((r) => r.kind === "vigilant");
    at(s, VIGILANT.x - 400, VIGILANT.y);
    step(s, { salvage: i });
    run(s, 16);
    expect(activeMission(s.progress)?.id).not.toBe("2.4");
    expect(s.progress.questIndex).toBe(QUEST.findIndex((m) => m.id === "2.5"));
  });

  it("points the quest marker at the nearest live post", () => {
    const s = ch2("2.3");
    const target = questTarget(s);
    expect(target).not.toBeNull();
    expect(s.sites.some((x) => x.kind === "turret" && x.x === target?.x && x.y === target?.y)).toBe(true);
  });

  it("brings the Queen at her lair, through her phases, and ends chapter 2 with her", () => {
    const s = ch2("2.6");
    s.sites = [];
    s.siteState = [];
    at(s, HIVE.x, HIVE.y + 600);
    s.player.hull = s.player.shield = 1e9;
    step(s, {});
    const q = s.foes.find((f) => f.boss);
    expect(q?.type).toBe("queen");
    if (!q) return;
    run(s, 2);
    q.hp = q.max * 0.5;
    run(s, 1);
    expect(q.mode).toBe(1);
    q.hp = q.max * 0.2;
    run(s, 1);
    expect(q.mode).toBe(2);
    const seen: string[] = [];
    damageFoe(s, q, 1e9);
    s.foes = s.foes.filter((f) => f !== q);
    for (const e of s.events) seen.push(e.type);
    expect(seen).toContain("chapterDone");
    expect(s.events.some((e) => e.type === "chapterDone" && e.chapter === 2)).toBe(true);
    expect(questOver(s.progress)).toBe(true);
  });
});
