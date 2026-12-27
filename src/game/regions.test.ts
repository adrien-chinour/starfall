import { describe, expect, it } from "vite-plus/test";
import { CARRIERES, CARRIERES_RELAY, CIMETIERE, CIMETIERE_RELAY, QUEST } from "../data/quest.ts";
import { CRUISERS, QUARRY, WEEKLY, weeklyCruiser, WEST_RELAY, weekOf } from "../data/regions.ts";
import { ZONES } from "../data/zones.ts";
import { contractTarget, offers } from "./contracts.ts";
import { finishMining, oreValue, rockYield, sellOre } from "./industry.ts";
import { dockNow } from "./player.ts";
import { mineNoise, weeklyWreck } from "./regions.ts";
import { startSalvage } from "./salvage.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, newProgress, type GameState, type Progress } from "./state.ts";
import { generateField, rockRadius } from "./world.ts";

const run = (s: GameState, seconds: number, cmd: Command = {}) => {
  for (let t = 0; t < seconds; t += STEP) step(s, cmd);
};
const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};
const field = generateField();
/** A sturdy pilot; no roaming foe comes in the short time of a test, as the stations' safe zones are not needed. */
const ship = (extra: Partial<Progress> = {}): GameState => {
  const s = createState({ ...newProgress(), level: 10, ...extra });
  s.player.hull = s.player.shield = 1e6;
  return s;
};

describe("regions of the west", () => {
  it("lays the same regions every time, clear around relays and trading post", () => {
    expect(generateField().rocks).toEqual(field.rocks);
    for (const p of [CARRIERES_RELAY, CIMETIERE_RELAY])
      for (const r of field.rocks) expect(Math.hypot(r.x - p.x, r.y - p.y) - r.r).toBeGreaterThan(200);
    for (const r of field.rocks) expect(Math.hypot(r.x - CARRIERES.x, r.y - CARRIERES.y) - r.r).toBeGreaterThan(700);
    const veins = field.rocks.filter((r) => r.kind === "vein");
    expect(veins).toHaveLength(QUARRY.veins);
    for (const r of veins) expect(Math.hypot(r.x, r.y)).toBeLessThan(ZONES[1].outer);
  });

  it("leaves a passage between the halves of every cruiser", () => {
    for (const c of CRUISERS) {
      const px = -Math.sin(c.a);
      const py = Math.cos(c.a);
      const room = (d: number) =>
        Math.min(...field.rocks.map((r) => Math.hypot(r.x - c.at.x - px * d, r.y - c.at.y - py * d) - rockRadius(r)));
      for (let d = -240; d <= 240; d += 20) expect(room(d)).toBeGreaterThan(60);
    }
  });

  it("reactivates a dead relay by staying close, and raiders answer", () => {
    const s = ship();
    at(s, CARRIERES_RELAY.x, CARRIERES_RELAY.y + 60);
    run(s, WEST_RELAY.time / 2);
    expect(s.progress.known.carrieres).toBe(false);
    expect(s.relay?.dest).toBe("carrieres");
    // Leaving starts it over.
    at(s, 0, 2000);
    step(s, {});
    expect(s.relay).toBeNull();
    at(s, CARRIERES_RELAY.x, CARRIERES_RELAY.y + 60);
    run(s, WEST_RELAY.time + 0.1);
    expect(s.progress.known.carrieres).toBe(true);
    expect(s.foes.filter((f) => f.type === "raider" && f.aggro).length).toBeGreaterThanOrEqual(WEST_RELAY.foes);
  });

  it("serves the trading post once its relay is on, and pays more for ore there", () => {
    const s = ship();
    at(s, CARRIERES.x, CARRIERES.y + 200);
    step(s, { dock: true });
    expect(s.player.docked).toBe(false);
    s.progress.known.carrieres = true;
    s.dockOnArrival = null;
    at(s, CARRIERES.x, CARRIERES.y + 200);
    step(s, { dock: true });
    expect(s.player.docked).toBe(true);
    expect(s.port).toBe("comptoir");
    s.progress.ore.ferrite = 20;
    expect(oreValue(s.progress)).toBe(80);
    expect(sellOre(s)).toBe(100);
  });

  it("gives three times the ore on a vein", () => {
    const s = ship();
    s.progress.ship = "leviathan";
    const i = s.rocks.findIndex((r) => r.kind === "vein");
    const plain = rockYield({ ...s.rocks[i], kind: "rock" });
    finishMining(s, i);
    expect(s.progress.ore.ferrite).toBe(plain * 3);
  });

  it("draws raiders when veins are mined in a row, not when the noise has time to fade", () => {
    const vein = field.rocks.find((r) => r.kind === "vein");
    if (!vein) throw new Error("no vein");
    const s = ship();
    at(s, vein.x, vein.y + 200);
    mineNoise(s, vein);
    expect(s.foes).toHaveLength(0);
    s.noise = 0;
    mineNoise(s, vein);
    mineNoise(s, vein);
    expect(s.foes.filter((f) => f.type === "raider" && f.aggro).length).toBeGreaterThanOrEqual(3);
    // Elsewhere the laser draws nobody.
    const t = ship();
    for (let i = 0; i < 9; i++) mineNoise(t, { ...vein, x: 4000, y: 0 });
    expect(t.foes).toHaveLength(0);
  });

  it("hides something in a different cruiser each week, once", () => {
    expect(weekOf(0)).toBe(0);
    // Monday 4 and Sunday 10 January 2027 share a week.
    const monday = Date.UTC(2027, 0, 4) / 86_400_000;
    expect(weekOf(monday + 6)).toBe(weekOf(monday));
    expect(weekOf(monday + 7)).toBe(weekOf(monday) + 1);
    expect(weeklyCruiser(monday + 7)).not.toBe(weeklyCruiser(monday));

    const s = ship({ questIndex: QUEST.findIndex((m) => m.id === "3.6"), level: 16, beam: true });
    s.sites = [];
    s.today = monday;
    const week = weeklyWreck(s);
    const i = s.rocks.findIndex((r) => r.kind === "cargo" && r.cruiser === week);
    const r = s.rocks[i];
    const c = CRUISERS[week ?? 0];
    // From the side of the passage.
    const d = Math.hypot(c.at.x - r.x, c.at.y - r.y);
    at(s, r.x + ((c.at.x - r.x) / d) * 200, r.y + ((c.at.y - r.y) / d) * 200);
    startSalvage(s, i);
    run(s, 1);
    expect(s.foes.filter((f) => f.type === "stalker")).toHaveLength(WEEKLY.guards);
    const before = s.progress.insignes;
    for (let t = 0; t < 8; t += STEP) {
      s.foes = [];
      step(s, {});
    }
    expect(s.progress.insignes).toBe(before + WEEKLY.insignes);
    expect(weeklyWreck(s)).toBeNull();
    s.today += 7;
    expect(weeklyWreck(s)).not.toBeNull();
  });
});

describe("contracts around the ring", () => {
  it("sends the pilot to the west as often as to the east", () => {
    const p = ship({ level: 15, questIndex: QUEST.findIndex((m) => m.id === "3.2"), beam: true }).progress;
    let west = 0;
    let all = 0;
    for (let seed = 0; seed < 300; seed++)
      for (const c of offers({ ...p, boardSeed: seed }, "lumen"))
        for (const q of c.points?.slice(0, 1) ?? []) {
          all++;
          if (q.x < 0) west++;
        }
    expect(all).toBeGreaterThan(200);
    expect(west / all).toBeGreaterThan(0.4);
    expect(west / all).toBeLessThan(0.6);
  });

  it("spreads over the Frontier too, now that relays serve its west and south", () => {
    const p = ship({ level: 21, questIndex: QUEST.findIndex((m) => m.id === "4.4"), beam: true }).progress;
    const points = Array.from({ length: 300 }, (_, seed) => offers({ ...p, boardSeed: seed }, "citadel")).flatMap(
      (list) => list.filter((c) => c.zone === 3).flatMap((c) => c.points?.slice(0, 1) ?? []),
    );
    expect(points.length).toBeGreaterThan(100);
    expect(points.filter((q) => q.x < 0).length / points.length).toBeGreaterThan(0.4);
  });

  it("points the nebula's salvage contracts to the Graveyard", () => {
    const s = ship({ level: 15 });
    dockNow(s, "origin");
    s.progress.contract = {
      kind: "salvage",
      goal: 3,
      progress: 0,
      from: "lumen",
      level: 15,
      zone: 2,
      xp: 1,
      credits: 1,
      insignes: 0,
      parts: 0,
    };
    expect(contractTarget(s)).toEqual(CIMETIERE);
    expect(field.rocks.filter((r) => r.kind === "cargo")).toHaveLength(CRUISERS.length * 2);
  });
});
