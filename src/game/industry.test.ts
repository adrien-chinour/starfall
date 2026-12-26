import { describe, expect, it } from "vite-plus/test";
import { EFFECTS, ITEMS, MINING, MK5, PLAN_LEVEL } from "../data/industry.ts";
import { QUEST, stationDef } from "../data/quest.ts";
import { zoneIndexAt } from "../data/zones.ts";
import { nearAction } from "./actions.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import {
  canCraftGear,
  canCraftItem,
  craftGear,
  craftItem,
  holdMax,
  holdUsed,
  isMineable,
  rockOre,
  rockYield,
  sellOre,
} from "./industry.ts";
import { canBuyGear, maxHull, maxShield, shipStats } from "./ship.ts";
import { step, STEP } from "./sim.ts";
import { spawnRover } from "./rovers.ts";
import { dockNow } from "./player.ts";
import { createState, newProgress, type GameState, type Progress } from "./state.ts";
import { rockRadius } from "./world.ts";

const DAY = 20_813;

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({ ...newProgress(), level: 30, questIndex: QUEST.length, ...extra });
  s.today = DAY;
  s.clock = 1_000_000;
  return s;
};

const run = (s: GameState, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) step(s, {});
};

/** A rock to mine in a zone, the ship parked next to it, nothing else around. */
function atRock(s: GameState, zone: number): number {
  const i = s.rocks.findIndex(
    (r, j) =>
      isMineable(r) &&
      zoneIndexAt(Math.hypot(r.x, r.y)) === zone &&
      s.rocks.every((o, k) => k === j || Math.hypot(o.x - r.x, o.y - r.y) > rockRadius(o) + rockRadius(r) + 140),
  );
  const r = s.rocks[i];
  s.foes = [];
  s.player.x = r.x + rockRadius(r) + 40;
  s.player.y = r.y;
  s.player.vx = s.player.vy = 0;
  return i;
}

describe("mining", () => {
  it("the shortcut mines the nearest rock: ore of the zone in the hold, rock spent, XP, daily", () => {
    const s = pilot();
    s.progress.dailies = {
      day: DAY,
      streak: 0,
      lastFull: 0,
      list: [{ kind: "mine", goal: 3, progress: 0, done: false }],
    };
    const i = atRock(s, 2);
    const r = s.rocks[i];
    expect(rockOre(r)).toBe("cendrite");
    expect(nearAction(s)).toMatchObject({ kind: "mine", rock: i });
    const xp = s.progress.xp;
    step(s, { act: true });
    expect(s.salvage?.mine).toBe(true);
    run(s, 10);
    expect(s.salvage).toBeNull();
    expect(s.progress.ore.cendrite).toBe(rockYield(r));
    expect(s.progress.mined).toBe(1);
    expect(s.progress.xp).toBeGreaterThan(xp);
    expect(s.progress.dailies.list[0].done).toBe(true);
    const after = nearAction(s);
    expect(after?.kind === "mine" && after.rock === i).toBe(false);
  });

  it("needs level 3 and room in the hold", () => {
    const low = pilot({ level: MINING.level - 1 });
    atRock(low, 0);
    expect(nearAction(low)).toBeNull();
    const s = pilot();
    atRock(s, 1);
    s.progress.ore.ferrite = holdMax(s.progress);
    expect(nearAction(s)).toBeNull();
    step(s, { act: true });
    expect(s.salvage).toBeNull();
  });

  it("the hold sells at the station", () => {
    const s = pilot();
    s.progress.ore = { ferrite: 10, cendrite: 2, iridium: 1, abyssite: 1 };
    const credits = s.progress.credits;
    expect(sellOre(s)).toBe(10 * 4 + 2 * 7 + 11 + 16);
    expect(s.progress.credits).toBe(credits + 81);
    expect(holdUsed(s.progress)).toBe(0);
  });

  it("the shortcut docks near a station first", () => {
    const s = pilot();
    const st = stationDef("origin");
    s.player.x = st.at.x + st.dock + 100;
    s.player.y = st.at.y;
    expect(nearAction(s)?.kind).toBe("dock");
  });
});

describe("workshop", () => {
  it("takes an order docked, pays up front, delivers when the wall clock passes", () => {
    const s = pilot();
    dockNow(s, "origin");
    s.progress.scrap = 100;
    s.progress.ore.ferrite = 30;
    s.progress.dailies = {
      day: DAY,
      streak: 0,
      lastFull: 0,
      list: [{ kind: "craft", goal: 1, progress: 0, done: false }],
    };
    expect(craftItem(s, "nanites", 3, s.clock)).toBe(true);
    expect(s.progress.scrap).toBe(100 - 60);
    expect(s.progress.ore.ferrite).toBe(30 - 24);
    expect(s.progress.dailies.list[0].done).toBe(true);
    expect(canCraftItem(s, "nanites", 1)).toEqual({ ok: false, why: "Atelier occupé" });
    step(s, {});
    expect(s.progress.items.nanites).toBe(0);
    s.clock += ITEMS[0].time * 3 * 1000;
    step(s, {});
    expect(s.progress.items.nanites).toBe(3);
    expect(s.progress.craft).toBeNull();
    expect(s.events.some((e) => e.type === "craftDone")).toBe(true);
  });

  it("refuses an order beyond the stock, the level, or the purse", () => {
    const s = pilot({ level: 10 });
    dockNow(s, "origin");
    s.progress.items.nanites = 4;
    s.progress.scrap = 1000;
    s.progress.ore.ferrite = 100;
    expect(canCraftItem(s, "nanites", 3).ok).toBe(false);
    expect(canCraftItem(s, "overcharge", 1)).toEqual({ ok: false, why: "Niveau 16 requis" });
    expect(canCraftItem(s, "cell", 1)).toEqual({ ok: false, why: "Pièces insuffisantes" });
  });

  it("makes Mk V gear from a plan, on top of Mk IV; the outfitter does not sell it", () => {
    const s = pilot();
    dockNow(s, "origin");
    s.progress.gear = { weapon: 3, shield: 0, engine: 0, armor: 0 };
    s.progress.credits = 1e6;
    s.progress.parts = 100;
    s.progress.ore = { ferrite: 0, cendrite: 0, iridium: 100, abyssite: 100 };
    expect(canCraftGear(s, "weapon")).toEqual({ ok: false, why: "Plan manquant" });
    expect(canBuyGear(s.progress, "weapon").ok).toBe(false);
    s.progress.plans = ["weapon", "shield"];
    expect(canCraftGear(s, "shield")).toEqual({ ok: false, why: "Mk IV requis" });
    const dmg = shipStats(s.progress).damage;
    expect(craftGear(s, "weapon", s.clock)).toBe(true);
    expect(s.progress.credits).toBe(1e6 - MK5.cost.credits);
    s.clock += MK5.time * 1000;
    step(s, {});
    expect(s.progress.gear.weapon).toBe(4);
    expect(shipStats(s.progress).damage).toBeGreaterThan(dmg);
  });

  it("plans drop from roaming bosses, from level 20", () => {
    const low = pilot({ level: PLAN_LEVEL - 1 });
    const f = spawnRover(low, 1, 9000, 0);
    if (damageFoe(low, f, 1e15)) low.foes.splice(low.foes.indexOf(f), 1);
    expect(low.progress.plans).toEqual([]);
    const s = pilot();
    const g = spawnRover(s, 1, 9000, 0);
    if (damageFoe(s, g, 1e15)) s.foes.splice(s.foes.indexOf(g), 1);
    expect(s.progress.plans).toHaveLength(1);
    expect(s.events.some((e) => e.type === "plan")).toBe(true);
  });
});

describe("consumables", () => {
  const inFlight = () => {
    const s = pilot();
    s.player.x = 9000;
    s.player.y = 0;
    s.rocks = [];
    s.grid = { cell: 256, maxR: 0, cells: new Map() };
    s.foes = [];
    s.progress.items = { nanites: 2, cell: 1, overcharge: 1, emp: 1 };
    return s;
  };

  it("nanites mend 40 % of the hull over 5 s; a cooldown follows", () => {
    const s = inFlight();
    const mh = maxHull(s.progress);
    s.player.hull = mh * 0.3;
    step(s, { item: "nanites" });
    expect(s.progress.items.nanites).toBe(1);
    run(s, EFFECTS.nanites.time + 0.5);
    expect(s.player.hull).toBeCloseTo(mh * 0.7, 0);
    s.itemCd.nanites = 5;
    step(s, { item: "nanites" });
    expect(s.progress.items.nanites).toBe(1);
  });

  it("a shield cell refills the shield; an overcharge raises the bolts' damage", () => {
    const s = inFlight();
    s.player.shield = 0;
    step(s, { item: "cell" });
    expect(s.player.shield).toBe(maxShield(s.progress));
    run(s, 1.1);
    step(s, { item: "overcharge" });
    const f = makeFoe(s, "raider", s.player.x + 150, s.player.y, 30, false);
    f.hp = f.max = 1e9;
    s.foes.push(f);
    // The turret's bolts, not the escort drones' (a level 30 pilot flies two).
    const want = shipStats(s.progress).damage * EFFECTS.overcharge.damage;
    const turret = () => s.bolts.find((b) => !b.hostile && Math.abs(b.dmg - want) < 1e-5);
    for (let t = 0; t < 3 && !turret(); t += STEP) step(s, {});
    expect(turret()).toBeDefined();
  });

  it("an EMP takes a quarter of the hull of foes around, a sliver of a boss's", () => {
    const s = inFlight();
    const a = makeFoe(s, "raider", s.player.x + 200, s.player.y, 30, false);
    const far = makeFoe(s, "raider", s.player.x + 600, s.player.y, 30, false);
    const boss = spawnRover(s, 1, s.player.x - 150, s.player.y);
    for (const f of [a, far, boss]) f.affixes = [];
    s.foes = [a, far, boss];
    const hp = { a: a.hp, boss: boss.hp };
    step(s, { item: "emp" });
    expect(a.hp).toBeCloseTo(hp.a - a.max * EFFECTS.emp.share, 3);
    expect(far.hp).toBe(far.max);
    expect(boss.hp).toBeCloseTo(hp.boss - boss.max * EFFECTS.emp.boss, 0);
  });

  it("cannot be used docked", () => {
    const s = inFlight();
    dockNow(s, "origin");
    step(s, { item: "cell" });
    expect(s.progress.items.cell).toBe(1);
  });
});
