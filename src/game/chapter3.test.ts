import { describe, expect, it } from "vite-plus/test";
import { BEACONS, FORGE, LUMEN, PYLON_RING, QUEST, stationDef } from "../data/quest.ts";
import { FOES } from "../data/tuning.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import { lockRange } from "./player.ts";
import { missionDone } from "./progress.ts";
import { maxHull, shipStats } from "./ship.ts";
import { atCity, buyGear, buyShip, flyShip } from "./shipyard.ts";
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

const ch3 = (id: string, extra: Partial<Progress> = {}) => {
  const questIndex = QUEST.findIndex((m) => m.id === id);
  const s = createState({
    ...newProgress(),
    level: QUEST[questIndex].level,
    questIndex,
    beam: true,
    known: { ...newProgress().known, kappa: true, lumen: true },
    ...extra,
  });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  return s;
};

/** Docked at the Lumen city, rich enough for anything. */
const docked = (extra: Partial<Progress> = {}) => {
  const s = ch3("3.2", { credits: 50_000, insignes: 60, ...extra });
  at(s, LUMEN.x, LUMEN.y + 200);
  step(s, { dock: true });
  expect(s.player.docked).toBe(true);
  return s;
};

describe("ash nebula", () => {
  it("is generated the same way every time, with its landmarks clear", () => {
    const a = generateField();
    const b = generateField();
    expect(a.clouds).toEqual(b.clouds);
    expect(a.clouds.length).toBeGreaterThanOrEqual(20);
    expect(a.rocks.filter((r) => r.kind === "cinder").length).toBeGreaterThan(300);
    expect(a.rocks.filter((r) => r.kind === "forge")).toHaveLength(1);
    expect(a.sites.filter((x) => x.kind === "pylon")).toHaveLength(3);
    for (const x of a.sites.filter((x) => x.kind === "pylon"))
      expect(Math.hypot(x.x - FORGE.x, x.y - FORGE.y)).toBeCloseTo(PYLON_RING, 0);
    expect(a.rocks.some((r) => Math.hypot(r.x - LUMEN.x, r.y - LUMEN.y) < 900)).toBe(false);
    for (const bc of BEACONS) expect(a.rocks.some((r) => Math.hypot(r.x - bc.x, r.y - bc.y) < 200)).toBe(false);
    expect(a.sites.some((x) => x.kind !== "pylon" && Math.hypot(x.x - LUMEN.x, x.y - LUMEN.y) < 1200)).toBe(false);
  });

  it("opens to a Commandant only", () => {
    const s = ch3("3.1");
    at(s, 0, -7900);
    run(s, 3, { dest: { x: 0, y: -8600 } });
    expect(Math.hypot(s.player.x, s.player.y)).toBeLessThanOrEqual(7961);
    expect(s.events.some((e) => e.type === "toast" && e.text.includes("Commandant"))).toBe(true);
    const t = ch3("3.2");
    at(t, 0, -7900);
    run(t, 4, { dest: { x: 0, y: -8600 } });
    expect(Math.hypot(t.player.x, t.player.y)).toBeGreaterThan(8100);
  });

  it("shortens the radar inside an ash cloud", () => {
    const s = ch3("3.2");
    const c = s.clouds[0];
    at(s, c.x, c.y);
    step(s, {});
    expect(s.inAsh).toBe(true);
    expect(lockRange(s)).toBeCloseTo(shipStats(s.progress).lockRange * 0.7);
  });
});

describe("Lumen city", () => {
  it("is found on approach, and docking there completes mission 3.1", () => {
    const s = ch3("3.1", { known: newProgress().known });
    at(s, LUMEN.x, LUMEN.y + 1200);
    step(s, {});
    expect(s.progress.known.lumen).toBe(true);
    at(s, LUMEN.x, LUMEN.y + 200);
    step(s, { dock: true });
    expect(s.player.docked).toBe(true);
    expect(s.progress.home).toBe("lumen");
    expect(missionDone(s.progress, "3.1")).toBe(true);
    expect(atCity(s)).toBe(true);
    expect(stationDef("kappa").city).toBe(false);
  });

  it("sells ships for a grade, insignia and credits, and keeps the share of hull left", () => {
    const s = docked({ level: 11, credits: 3000, insignes: 26 });
    s.player.hull = maxHull(s.progress) / 2;
    expect(buyShip(s, "bastion")).toBe(false);
    expect(buyShip(s, "faucon")).toBe(true);
    expect(s.progress.ship).toBe("faucon");
    expect(s.progress.ships).toEqual(["moucheron", "faucon"]);
    expect(s.progress.credits).toBe(500);
    expect(s.progress.insignes).toBe(16);
    expect(s.player.hull / maxHull(s.progress)).toBeCloseTo(0.5);
    expect(buyShip(s, "faucon")).toBe(false);
    expect(flyShip(s, "moucheron")).toBe(true);
    expect(s.progress.ship).toBe("moucheron");
  });

  it("sells the Bastion to a Commandant with 30 insignia", () => {
    const s = docked({ level: 12, insignes: 29 });
    expect(buyShip(s, "bastion")).toBe(false);
    s.progress.insignes = 30;
    expect(buyShip(s, "bastion")).toBe(true);
    expect(shipStats(s.progress).maxHull).toBeGreaterThan(2 * shipStats({ ...s.progress, ship: "moucheron" }).maxHull);
  });

  it("installs gear for credits, Mk III from Capitaine, up to Mk IV", () => {
    const s = docked({ level: 7, credits: 20_000 });
    const before = shipStats(s.progress).damage;
    expect(buyGear(s, "weapon")).toBe(1);
    expect(shipStats(s.progress).damage).toBeCloseTo(before * 1.12);
    expect(s.progress.credits).toBe(19_200);
    expect(buyGear(s, "weapon")).toBe(0);
    s.progress.level = 12;
    expect(buyGear(s, "weapon")).toBe(2);
    expect(buyGear(s, "weapon")).toBe(3);
    expect(buyGear(s, "weapon")).toBe(0);
  });

  it("sells nothing outside a city", () => {
    const s = ch3("3.2", { credits: 50_000, insignes: 60 });
    expect(buyShip(s, "faucon")).toBe(false);
    expect(buyGear(s, "armor")).toBe(0);
  });

  it("keeps roaming foes out of its safe zone", () => {
    const s = ch3("3.2");
    at(s, LUMEN.x + 400, LUMEN.y);
    run(s, 10);
    expect(s.foes.filter((f) => !f.boss)).toHaveLength(0);
  });
});

describe("ships in flight", () => {
  const fire = (ship: "moucheron" | "faucon" | "bastion") => {
    const s = ch3("3.2", { ship, ships: ["moucheron", "faucon", "bastion"] });
    at(s, 9000, 0);
    s.foes.push(makeFoe(s, "raider", 9200, 0, 1, false));
    s.foes[0].aggro = false;
    s.player.a = s.player.turretA = 0;
    let bolts = 0;
    for (let i = 0; i < 120 && bolts === 0; i++) {
      step(s, {});
      bolts = s.bolts.filter((b) => !b.hostile).length;
    }
    return bolts;
  };

  it("fires one bolt with the Moucheron, two with the Faucon and the Bastion", () => {
    expect(fire("moucheron")).toBe(1);
    expect(fire("faucon")).toBe(2);
    expect(fire("bastion")).toBe(2);
  });
});

describe("chapter 3 foes", () => {
  it("stalker: cloaked and out of lock, shows itself to fire, and counts for mission 3.2", () => {
    const s = ch3("3.2");
    at(s, 9000, 0);
    s.player.hull = s.player.shield = 1e9;
    const f = makeFoe(s, "stalker", 9250, 0, 12, false);
    f.aggro = true;
    f.cd = 0.5;
    s.foes.push(f);
    step(s, {});
    expect(f.cloaked).toBe(true);
    expect(s.lock).toBeNull();
    let shown = false;
    let shots = 0;
    for (let i = 0; i < 60 * 6; i++) {
      step(s, {});
      if (!f.cloaked) shown = true;
      shots += s.bolts.filter((b) => b.hostile && b.src === "stalker").length > 0 ? 1 : 0;
    }
    expect(shown).toBe(true);
    expect(shots).toBeGreaterThan(0);
    f.mode = 0;
    f.calm = 99;
    damageFoe(s, f, 1);
    step(s, {});
    expect(f.cloaked).toBe(false);
    damageFoe(s, f, 1e9);
    expect(s.progress.questProgress).toBe(1);
  });

  it("frigate: fans of bolts, up to three escort drones, counts for mission 3.3", () => {
    const s = ch3("3.3");
    at(s, 9000, 0);
    s.player.hull = s.player.shield = 1e9;
    const f = makeFoe(s, "frigate", 9300, 0, 13, false);
    f.aggro = true;
    f.cd = 0;
    f.t2 = 0;
    // The player's turret keeps firing at it: it must outlast the test.
    f.hp = f.max = 1e12;
    s.foes.push(f);
    step(s, {});
    expect(s.bolts.filter((b) => b.src === "frigate")).toHaveLength(5);
    let most = 0;
    let launched = 0;
    for (let t = 0; t < FOES.frigate.launch * 5; t += STEP) {
      step(s, {});
      most = Math.max(most, s.foes.filter((o) => o.pack === f.id && o.type === "drone").length);
      launched += s.events.filter((e) => e.type === "brood").length;
      s.events = [];
    }
    expect(launched).toBeGreaterThanOrEqual(3);
    expect(most).toBeLessThanOrEqual(3);
    damageFoe(s, f, 1e13);
    expect(s.progress.questProgress).toBe(1);
  });

  it("beacons light in order, bring stalkers, and mission 3.4 reveals the Forge", () => {
    const s = ch3("3.4");
    s.foes = [];
    at(s, BEACONS[1].x, BEACONS[1].y);
    step(s, {});
    expect(s.progress.questProgress).toBe(0);
    at(s, BEACONS[0].x, BEACONS[0].y);
    step(s, {});
    expect(s.progress.questProgress).toBe(1);
    at(s, BEACONS[1].x, BEACONS[1].y);
    step(s, {});
    expect(s.progress.questProgress).toBe(2);
    expect(s.foes.filter((f) => f.type === "stalker" && f.aggro).length).toBeGreaterThanOrEqual(2);
    s.foes = [];
    at(s, BEACONS[2].x, BEACONS[2].y);
    step(s, {});
    expect(missionDone(s.progress, "3.4")).toBe(true);
    expect(s.progress.known.forge).toBe(true);
    expect(s.events.some((e) => e.type === "unlock" && e.what === "forge")).toBe(true);
  });

  it("pylons guard the Forge until mission 3.5, then stay down", () => {
    const s = ch3("3.5");
    s.player.hull = s.player.shield = 1e9;
    at(s, FORGE.x, FORGE.y + 900);
    step(s, {});
    const pylons = s.foes.filter((f) => f.type === "pylon");
    expect(pylons).toHaveLength(3);
    for (const p of pylons) {
      damageFoe(s, p, 1e9);
      s.foes = s.foes.filter((f) => f !== p);
    }
    expect(missionDone(s.progress, "3.5")).toBe(true);
    s.time += 10_000;
    step(s, {});
    expect(s.foes.filter((f) => f.type === "pylon")).toHaveLength(0);
  });

  it("Varek rises at the Forge, cloaks with stalkers, spirals, and ends chapter 3", () => {
    const s = ch3("3.6");
    s.sites = [];
    s.siteState = [];
    s.player.hull = s.player.shield = 1e9;
    at(s, FORGE.x, FORGE.y + 900);
    step(s, {});
    const v = s.foes.find((f) => f.boss);
    expect(v?.type).toBe("varek");
    if (!v) return;
    run(s, 2);
    v.hp = v.max * 0.5;
    run(s, 2.5);
    expect(v.mode).toBe(1);
    expect(v.cloaked).toBe(true);
    expect(s.foes.some((f) => f.type === "stalker" && f.pack === v.id)).toBe(true);
    v.hp = v.max * 0.2;
    s.bolts = [];
    run(s, 2);
    expect(v.mode).toBe(2);
    expect(v.cloaked).toBe(false);
    expect(s.bolts.filter((b) => b.src === "varek").length).toBeGreaterThan(10);
    damageFoe(s, v, 1e9);
    expect(s.events.some((e) => e.type === "chapterDone" && e.chapter === 3)).toBe(true);
    expect(QUEST[s.progress.questIndex].id).toBe("4.1");
  });
});
