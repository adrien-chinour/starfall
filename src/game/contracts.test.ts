import { describe, expect, it } from "vite-plus/test";
import { CONTRACTS, INCIDENTS, NAMED } from "../data/contracts.ts";
import { QUEST } from "../data/quest.ts";
import { ZONES, zoneIndexAt } from "../data/zones.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import {
  abandonContract,
  acceptContract,
  contractSalvage,
  contractTarget,
  freeName,
  offers,
  rerollBoard,
  rerollCost,
} from "./contracts.ts";
import { inSafeZone } from "./foes.ts";
import { startIncident } from "./incidents.ts";
import { dockNow } from "./player.ts";
import { step, STEP } from "./sim.ts";
import { createState, newProgress, type Contract, type GameState, type Progress } from "./state.ts";

const run = (s: GameState, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) step(s, {});
};

const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};

const pilot = (extra: Partial<Progress> = {}) => {
  const s = createState({
    ...newProgress(),
    beam: true,
    known: { ...newProgress().known, kappa: true, lumen: true },
    ...extra,
  });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  s.player.hull = 1e6;
  s.player.shield = 1e6;
  return s;
};

/** Open space in a zone, far from every station. */
const open = (zone: number) => {
  const r = (ZONES[zone].inner + ZONES[zone].outer) / 2;
  for (let a = 0; ; a += 0.1) {
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (!inSafeZone(x, y, 4)) return { x, y };
  }
};

const killAll = (s: GameState, pick: (f: GameState["foes"][number]) => boolean) => {
  for (const f of s.foes.filter(pick)) if (damageFoe(s, f, 1e12)) s.foes.splice(s.foes.indexOf(f), 1);
};

const contract = (c: Partial<Contract>): Contract => ({
  kind: "bounty",
  goal: 1,
  progress: 0,
  from: "origin",
  level: 10,
  zone: 1,
  xp: 100,
  credits: 500,
  insignes: 0,
  parts: 0,
  ...c,
});

describe("station contracts", () => {
  it("offers three contracts within reach, the same until the board moves", () => {
    const p = { ...newProgress(), level: 1 };
    const a = offers(p, "origin");
    expect(a).toHaveLength(CONTRACTS.offers);
    expect(offers(p, "origin")).toEqual(a);
    for (const c of a) expect(c.zone).toBe(0);
    const late = {
      ...newProgress(),
      level: 30,
      questIndex: QUEST.findIndex((m) => m.id === "5.1"),
      known: { ...newProgress().known, kappa: true, lumen: true, citadel: true },
    };
    for (let seed = 0; seed < 20; seed++)
      for (const c of offers({ ...late, boardSeed: seed }, "citadel")) {
        expect(c.zone).toBeLessThanOrEqual(4);
        expect(c.credits).toBeGreaterThan(0);
        if (c.points) for (const q of c.points) expect(Math.hypot(q.x, q.y)).toBeLessThan(ZONES[4].outer);
      }
    expect(offers({ ...p, boardSeed: 1 }, "origin")).not.toEqual(a);
  });

  it("takes one contract at a time, docked; abandoning or renewing the offers moves the board", () => {
    const s = pilot({ level: 6, credits: 1000 });
    expect(acceptContract(s, 0)).toBe(false);
    dockNow(s, "origin");
    const board = offers(s.progress, "origin");
    expect(acceptContract(s, 1)).toBe(true);
    expect(s.progress.contract).toEqual(board[1]);
    expect(acceptContract(s, 0)).toBe(false);
    expect(offers(s.progress, "origin")).not.toEqual(board);
    expect(abandonContract(s)).toBe(true);
    expect(s.progress.contract).toBeNull();
    const before = offers(s.progress, "origin");
    expect(rerollBoard(s)).toBe(true);
    expect(s.progress.credits).toBe(1000 - rerollCost(s.progress));
    expect(offers(s.progress, "origin")).not.toEqual(before);
  });

  it("pays a bounty once enough foes of its kind fall", () => {
    const s = pilot({ level: 10 });
    const o = open(1);
    at(s, o.x, o.y);
    s.progress.contract = contract({ kind: "bounty", foe: "drone", goal: 2, credits: 700, xp: 50 });
    s.foes.push(makeFoe(s, "raider", o.x + 200, o.y, 10, false));
    killAll(s, (f) => f.type === "raider");
    expect(s.progress.contract?.progress).toBe(0);
    for (let i = 0; i < 2; i++) s.foes.push(makeFoe(s, "drone", o.x + 200, o.y + i * 40, 10, false));
    const credits = s.progress.credits;
    killAll(s, (f) => f.type === "drone");
    expect(s.progress.contract).toBeNull();
    expect(s.progress.contractsDone).toBe(1);
    expect(s.progress.credits).toBeGreaterThanOrEqual(credits + 700);
    expect(s.events.some((e) => e.type === "contractDone")).toBe(true);
  });

  it("raises the named target at its lair: a tougher elite whose fall pays the contract and its loot", () => {
    const s = pilot({ level: 12 });
    const o = open(1);
    const lair = { x: o.x + 600, y: o.y };
    s.progress.contract = contract({ kind: "named", foe: "raider", name: "Grinche", points: [lair], insignes: 1 });
    at(s, o.x - 600, o.y);
    run(s, 0.1);
    expect(s.foes.some((f) => f.name === "Grinche")).toBe(false);
    expect(contractTarget(s)).toEqual(lair);
    at(s, o.x, o.y);
    run(s, 0.1);
    const f = s.foes.find((x) => x.name === "Grinche");
    expect(f?.elite).toBe(true);
    expect(f?.affixes).toHaveLength(2);
    if (!f) return;
    expect(contractTarget(s)).toEqual({ x: f.x, y: f.y });
    run(s, 0.1);
    expect(s.foes.filter((x) => x.name === "Grinche")).toHaveLength(1);
    const insignes = s.progress.insignes;
    killAll(s, (x) => x.name === "Grinche");
    expect(s.progress.contract).toBeNull();
    expect(s.progress.insignes).toBeGreaterThanOrEqual(insignes + 1);
    expect(s.events.some((e) => e.type === "namedKill" && e.name === "Grinche")).toBe(true);
    expect(s.loot.some((l) => l.kind === "part")).toBe(true);
  });

  it("logs survey points in order, delivers at the right station, counts wrecks in the right zone", () => {
    const s = pilot({ level: 8 });
    const o = open(1);
    const pts = [
      { x: o.x + 300, y: o.y },
      { x: o.x - 300, y: o.y },
    ];
    s.progress.contract = contract({ kind: "survey", goal: 2, points: pts });
    at(s, pts[1].x, pts[1].y);
    run(s, 0.1);
    expect(s.progress.contract?.progress).toBe(0);
    at(s, pts[0].x, pts[0].y);
    run(s, 0.1);
    expect(s.progress.contract?.progress).toBe(1);
    at(s, pts[1].x, pts[1].y);
    run(s, 0.1);
    expect(s.progress.contract).toBeNull();

    s.progress.contract = contract({ kind: "delivery", to: "lumen" });
    dockNow(s, "kappa");
    expect(s.progress.contract).not.toBeNull();
    dockNow(s, "lumen");
    expect(s.progress.contract).toBeNull();

    s.progress.contract = contract({ kind: "salvage", zone: 1, goal: 2 });
    at(s, 0, 0);
    contractSalvage(s);
    expect(s.progress.contract?.progress).toBe(0);
    at(s, o.x, o.y);
    contractSalvage(s);
    contractSalvage(s);
    expect(s.progress.contract).toBeNull();
    expect(s.progress.contractsDone).toBe(3);
  });
});

describe("named elites", () => {
  it("never share a name with another named elite or with the contract's target", () => {
    const s = pilot({ level: 20 });
    s.progress.contract = contract({ kind: "named", foe: "raider", name: NAMED.names[2][0], points: [{ x: 0, y: 0 }] });
    const seen = new Set<string>();
    for (let i = 0; i < NAMED.names[2].length - 1; i++) {
      const n = freeName(s, 2);
      expect(n).not.toBeNull();
      expect(n).not.toBe(NAMED.names[2][0]);
      expect(seen.has(n ?? "")).toBe(false);
      seen.add(n ?? "");
      const f = makeFoe(s, "raider", 0, 0, 20, true);
      f.name = n ?? "";
      s.foes.push(f);
    }
    expect(freeName(s, 2)).toBeNull();
  });

  it("some roaming elites carry a name from their zone", () => {
    const s = pilot({ level: 20 });
    const o = open(2);
    at(s, o.x, o.y);
    let named = 0;
    for (let i = 0; i < 4000 && named === 0; i++) {
      s.foes = [];
      step(s, {});
      run(s, 1);
      named = s.foes.filter((f) => f.name && !f.boss).length;
    }
    expect(named).toBeGreaterThan(0);
    const f = s.foes.find((x) => x.name && !x.boss);
    expect(f?.elite).toBe(true);
    expect(NAMED.names.flat()).toContain(f?.name);
  });
});

describe("in-flight incidents", () => {
  it("a ship in distress: its attackers wait, then turn on the pilot; saving it pays", () => {
    const s = pilot({ level: 10 });
    const o = open(1);
    at(s, o.x, o.y);
    expect(startIncident(s, "distress")).toBe(true);
    const inc = s.incident;
    if (!inc) return;
    const attackers = s.foes.filter((f) => f.incident);
    expect(attackers.length).toBeGreaterThanOrEqual(3);
    expect(attackers.every((f) => !f.aggro)).toBe(true);
    at(s, inc.x, inc.y);
    step(s, {});
    expect(s.incident?.armed).toBe(true);
    expect(attackers.every((f) => f.aggro)).toBe(true);
    const credits = s.progress.credits;
    const parts = s.progress.parts;
    killAll(s, (f) => !!f.incident);
    step(s, {});
    expect(s.incident).toBeNull();
    expect(s.progress.credits).toBeGreaterThan(credits);
    expect(s.progress.parts).toBeGreaterThan(parts);
  });

  it("flying away gives an incident up; attackers of an incident do not vanish while it runs", () => {
    const s = pilot({ level: 10 });
    const o = open(1);
    at(s, o.x, o.y);
    startIncident(s, "distress");
    const inc = s.incident;
    if (!inc) return;
    at(s, inc.x + INCIDENTS.leave + 100, inc.y);
    step(s, {});
    expect(s.incident).toBeNull();
    expect(s.events.some((e) => e.type === "incidentEnd" && !e.ok)).toBe(true);
  });

  it("a derelict cache opens when flown over; a trapped one turns into an ambush", () => {
    const s = pilot({ level: 10 });
    const o = open(1);
    at(s, o.x, o.y);
    startIncident(s, "cache");
    let inc = s.incident;
    if (!inc) return;
    inc.trapped = false;
    const credits = s.progress.credits;
    const parts = s.progress.parts;
    at(s, inc.x, inc.y);
    step(s, {});
    expect(s.incident).toBeNull();
    expect(s.progress.credits).toBeGreaterThan(credits);
    run(s, 1);
    expect(s.progress.parts).toBeGreaterThan(parts);

    at(s, o.x, o.y);
    startIncident(s, "cache");
    inc = s.incident;
    if (!inc) return;
    inc.trapped = true;
    at(s, inc.x, inc.y);
    step(s, {});
    expect(s.incident?.kind).toBe("ambush");
    expect(s.foes.filter((f) => f.incident)).toHaveLength(3);
    const before = s.progress.credits;
    killAll(s, (f) => !!f.incident);
    step(s, {});
    expect(s.incident).toBeNull();
    expect(s.progress.credits).toBeGreaterThan(before);
  });

  it("an ambush of elites rises around the pilot", () => {
    const s = pilot({ level: 18 });
    const o = open(2);
    at(s, o.x, o.y);
    startIncident(s, "ambush");
    const foes = s.foes.filter((f) => f.incident);
    expect(foes).toHaveLength(4);
    expect(foes.filter((f) => f.elite).length).toBeGreaterThanOrEqual(2);
    expect(foes.every((f) => f.aggro)).toBe(true);
    for (const f of foes) expect(zoneIndexAt(Math.hypot(f.x, f.y))).toBe(2);
  });

  it("rolls only out of safe zones, after enough flight time", () => {
    const s = pilot({ level: 10 });
    at(s, 0, 0);
    s.incidentT = INCIDENTS.every;
    step(s, {});
    expect(s.incident).toBeNull();
    expect(s.incidentT).toBe(INCIDENTS.every);
    const o = open(1);
    at(s, o.x, o.y);
    const rng = s.rng;
    s.rng = () => 0.1;
    step(s, {});
    s.rng = rng;
    expect(s.incident?.kind).toBe("distress");
    expect(s.incidentT).toBe(0);
  });
});
