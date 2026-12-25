import { describe, expect, it } from "vite-plus/test";
import { RELAY } from "../data/quest.ts";
import { BOOST, COMBAT, JUMP, PLAYER } from "../data/tuning.ts";
import { makeFoe } from "./combat.ts";
import { activeMission, lockedMission } from "./progress.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, maxHull, newProgress } from "./state.ts";
import { canEmergencyRepair, emergencyRepair, repair, repairCost, sellScrap } from "./station.ts";

const run = (s: ReturnType<typeof createState>, seconds: number, cmd: Command = {}) => {
  step(s, cmd);
  for (let t = STEP; t < seconds; t += STEP) step(s, {});
};

/** Like run, but the command is held every step (the boost). */
const hold = (s: ReturnType<typeof createState>, seconds: number, cmd: Command) => {
  for (let t = 0; t < seconds; t += STEP) step(s, cmd);
};

describe("flight", () => {
  it("reaches a clicked destination and stops there", () => {
    const s = createState();
    run(s, 12, { dest: { x: 400, y: 300 } });
    expect(Math.hypot(s.player.x - 400, s.player.y - 300)).toBeLessThan(25);
    expect(Math.hypot(s.player.vx, s.player.vy)).toBeLessThan(40);
  });

  it("never exceeds the top speed", () => {
    const s = createState();
    let top = 0;
    step(s, { dest: { x: 2500, y: 300 } });
    for (let i = 0; i < 600; i++) {
      step(s, {});
      top = Math.max(top, Math.hypot(s.player.vx, s.player.vy));
    }
    expect(top).toBeLessThanOrEqual(PLAYER.maxSpeed + 1);
  });

  it("boosts faster than the top speed, drains the gauge, then refills it", () => {
    const s = createState();
    s.rocks = [];
    let top = 0;
    for (let i = 0; i < 120; i++) {
      step(s, { boost: true });
      top = Math.max(top, Math.hypot(s.player.vx, s.player.vy));
    }
    expect(top).toBeGreaterThan(PLAYER.maxSpeed * 1.3);
    expect(top).toBeLessThanOrEqual(PLAYER.maxSpeed * BOOST.speed + 1);
    hold(s, 1.7, { boost: true });
    expect(s.player.energy).toBe(0);
    expect(s.player.drained).toBe(true);
    expect(s.player.boosting).toBe(false);
    run(s, 3, {});
    expect(s.player.drained).toBe(false);
    expect(s.player.energy).toBeGreaterThan(BOOST.restart);
    run(s, 4, {});
    expect(s.player.energy).toBe(1);
    expect(Math.hypot(s.player.vx, s.player.vy)).toBeLessThanOrEqual(PLAYER.maxSpeed + 1);
  });

  it("keeps a cadet inside the first ring", () => {
    const s = createState();
    s.rocks = [];
    s.player.x = 2800;
    s.player.y = 0;
    run(s, 10, { dest: { x: 3600, y: 0 } });
    expect(Math.hypot(s.player.x, s.player.y)).toBeLessThan(3000);
  });
});

describe("tactical orders", () => {
  it("orbits the ordered foe near the orbit range", () => {
    const s = createState();
    s.rocks = [];
    const f = makeFoe(s, "drone", 600, 300, 1, false);
    f.hp = f.max = 1e9;
    f.aggro = false;
    s.foes.push(f);
    run(s, 2, { order: { type: "orbit", target: f.id } });
    // Freeze the foe to measure the orbit itself.
    const freeze = () => {
      f.vx = f.vy = 0;
      f.x = 600;
      f.y = 300;
      f.aggro = false;
    };
    const ds: number[] = [];
    for (let i = 0; i < 900; i++) {
      freeze();
      step(s, {});
      if (i > 420) ds.push(Math.hypot(s.player.x - 600, s.player.y - 300));
    }
    const avg = ds.reduce((a, b) => a + b, 0) / ds.length;
    expect(avg).toBeGreaterThan(PLAYER.orbitRange * 0.7);
    expect(avg).toBeLessThan(PLAYER.orbitRange * 1.4);
    expect(s.order?.type).toBe("orbit");
  });

  it("drops the order on a manual move", () => {
    const s = createState();
    const f = makeFoe(s, "drone", 600, 300, 1, false);
    s.foes.push(f);
    step(s, { order: { type: "keep", target: f.id } });
    step(s, { dest: { x: 0, y: 0 } });
    expect(s.order).toBeNull();
  });
});

describe("quantum jump", () => {
  it("refuses an unknown destination and a nearby aggressive foe", () => {
    const s = createState();
    step(s, { jump: "sigma" });
    expect(s.jump).toBeNull();
    s.progress.known.sigma = true;
    const f = makeFoe(s, "raider", s.player.x + 200, s.player.y, 1, false);
    f.aggro = true;
    s.foes.push(f);
    step(s, { jump: "sigma" });
    expect(s.jump).toBeNull();
  });

  it("stays locked for a while after shots are exchanged, even with no foe left", () => {
    const s = createState();
    s.progress.known.sigma = true;
    const f = makeFoe(s, "raider", s.player.x + 1100, s.player.y, 1, false);
    f.aggro = true;
    s.foes.push(f);
    step(s, { jump: "sigma" });
    expect(s.jump).toBeNull();
    s.foes = [];
    s.player.sinceFight = 0;
    step(s, { jump: "sigma" });
    expect(s.jump).toBeNull();
    run(s, COMBAT.calm + 0.1, {});
    step(s, { jump: "sigma" });
    expect(s.jump?.phase).toBe("charge");
  });

  it("charges, jumps and arrives at the relay", () => {
    const s = createState();
    s.progress.known.sigma = true;
    step(s, { jump: "sigma" });
    expect(s.jump?.phase).toBe("charge");
    let arrived = false;
    for (let i = 0; i < 60 * 12 && !arrived; i++) {
      step(s, {});
      arrived = s.events.some((e) => e.type === "jumpEnd");
    }
    expect(arrived).toBe(true);
    expect(Math.hypot(s.player.x - RELAY.x, s.player.y - (RELAY.y + 140))).toBeLessThan(5);
  });

  it("is interrupted by damage while charging", () => {
    const s = createState();
    s.progress.known.sigma = true;
    step(s, { jump: "sigma" });
    s.bolts.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, life: 1, dmg: 5, hostile: true });
    step(s, {});
    expect(s.jump).toBeNull();
    expect(JUMP.charge).toBeGreaterThan(0);
  });
});

describe("progression", () => {
  it("locks a mission until its level and completes the first one with three drones", () => {
    const s = createState();
    expect(activeMission(s.progress)?.id).toBe("1.1");
    s.progress.questIndex = 1;
    expect(lockedMission(s.progress)?.id).toBe("1.2");
    s.progress.questIndex = 0;
    for (let i = 0; i < 3; i++) {
      const f = makeFoe(s, "drone", s.player.x + 60, s.player.y, 1, false);
      f.hp = 1;
      s.foes.push(f);
      s.bolts.push({ x: f.x, y: f.y, vx: 0, vy: 0, life: 1, dmg: 50, hostile: false });
      step(s, {});
    }
    expect(s.progress.questIndex).toBe(1);
    expect(s.events.some((e) => e.type === "questDone")).toBe(true);
  });

  it("promotes to Enseigne at level 3", () => {
    const s = createState();
    s.loot.push({ id: 999, kind: "xp", x: s.player.x, y: s.player.y, vx: 0, vy: 0, value: 400 });
    step(s, {});
    expect(s.progress.level).toBeGreaterThanOrEqual(3);
    expect(s.events.some((e) => e.type === "promotion" && e.grade === 1)).toBe(true);
  });
});

describe("death and station", () => {
  it("tows the ship to the station with its cargo and a hull to repair", () => {
    const s = createState({ ...newProgress(), scrap: 12 });
    s.player.shield = 0;
    s.player.hull = 1;
    s.bolts.push({ x: s.player.x, y: s.player.y, vx: 0, vy: 0, life: 1, dmg: 50, hostile: true });
    run(s, 3);
    expect(s.player.docked).toBe(true);
    expect(s.progress.scrap).toBe(12);
    expect(s.player.hull).toBeLessThan(maxHull(newProgress()));
    expect(repairCost(s)).toBeGreaterThan(0);
  });

  it("repairs for credits, sells scrap and offers a free emergency repair when broke", () => {
    const s = createState({ ...newProgress(), credits: 0, scrap: 10 });
    s.player.hull = 10;
    expect(canEmergencyRepair(s)).toBe(true);
    emergencyRepair(s);
    expect(s.player.hull).toBe(maxHull(newProgress()) / 2);
    expect(sellScrap(s)).toBe(20);
    repair(s);
    expect(s.progress.credits).toBe(0);
    expect(s.player.hull).toBeGreaterThan(maxHull(newProgress()) / 2);
  });
});

describe("main quest", () => {
  it("completes the relay mission on arrival and discovers the jump destination", () => {
    const s = createState({ ...newProgress(), level: 3, questIndex: 2 });
    s.player.x = RELAY.x;
    s.player.y = RELAY.y + 100;
    step(s, {});
    expect(s.progress.questIndex).toBe(3);
    expect(s.progress.known.sigma).toBe(true);
    expect(s.progress.insignes).toBe(1);
  });

  it("spawns the boss « Croc » near the relay only when its mission is active", () => {
    const s = createState({ ...newProgress(), level: 3, questIndex: 3 });
    s.player.x = RELAY.x;
    s.player.y = RELAY.y + 300;
    step(s, {});
    expect(s.foes.some((f) => f.boss)).toBe(false);
    s.progress.level = 4;
    step(s, {});
    expect(s.foes.find((f) => f.boss)?.name).toBe("Croc");
  });

  it("ends chapter 1 when a lieutenant crosses into the debris field", () => {
    const s = createState({ ...newProgress(), level: 5, questIndex: 4 });
    s.rocks = [];
    s.player.x = 0;
    s.player.y = 2990;
    s.player.vy = 150;
    run(s, 1, { dest: { x: 0, y: 3400 } });
    expect(s.progress.questIndex).toBe(5);
  });

  it("counts collected scrap for the scrap mission", () => {
    const s = createState({ ...newProgress(), level: 2, questIndex: 1 });
    s.loot.push({ id: 900, kind: "scrap", x: s.player.x, y: s.player.y, vx: 0, vy: 0, value: 15 });
    step(s, {});
    expect(s.progress.questIndex).toBe(2);
    expect(s.progress.scrap).toBe(15);
  });
});
