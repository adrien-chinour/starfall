import { describe, expect, it } from "vite-plus/test";
import { ENVERS, GHOST, MIROIR, MIRROR_SENTINELS, PHARE, PRISMS, QUEST, stationDef } from "../data/quest.ts";
import { FOES, MIRROR, MIRROR_WAVES } from "../data/tuning.ts";
import { MOORED } from "../data/showcase.ts";
import { levelAt } from "../data/zones.ts";
import { damageFoe, makeFoe } from "./combat.ts";
import { foeLevelAt } from "./mirror.ts";
import { enversAwake, questOver, sentinelsLit } from "./progress.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, newProgress, type Foe, type GameState, type Progress } from "./state.ts";
import { openStations, requestDock } from "./station.ts";
import { generateField } from "./world.ts";

const run = (s: GameState, seconds: number, cmd: Command = {}, each?: () => void) => {
  step(s, cmd);
  for (let t = STEP; t < seconds; t += STEP) {
    each?.();
    step(s, {});
  }
};

const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};

const ch6 = (id: string, extra: Partial<Progress> = {}) => {
  const questIndex = QUEST.findIndex((m) => m.id === id);
  const s = createState({
    ...newProgress(),
    level: QUEST[questIndex].level,
    questIndex,
    beam: true,
    known: { ...newProgress().known, citadel: true, phare: true, envers: id !== "6.1" },
    ...extra,
  });
  s.rocks = [];
  s.grid = { cell: 256, maxR: 0, cells: new Map() };
  return s;
};

const tough = (s: GameState) => {
  s.player.hull = s.player.shield = 1e6;
};

const kill = (s: GameState, f: Foe) => {
  if (damageFoe(s, f, 1e12)) s.foes.splice(s.foes.indexOf(f), 1);
};

describe("the Mirror", () => {
  it("raises the level of its foes only once the Watcher is down", () => {
    const before = ch6("5.7").progress;
    const after = ch6("6.1").progress;
    expect(foeLevelAt(before, MIROIR.x, MIROIR.y)).toBe(levelAt(Math.hypot(MIROIR.x, MIROIR.y)));
    expect(foeLevelAt(after, MIROIR.x, MIROIR.y)).toBe(MIRROR.heart);
    expect(foeLevelAt(after, PHARE.x, PHARE.y)).toBe(levelAt(Math.hypot(PHARE.x, PHARE.y)));
  });

  it("leaves no rock on its landmarks", () => {
    const { rocks } = generateField();
    for (const [p, r] of [
      [ENVERS, 900],
      [MIROIR, 1000],
      [GHOST, 400],
      ...PRISMS.map((q) => [q, 300] as const),
    ] as const)
      expect(rocks.some((k) => Math.hypot(k.x - p.x, k.y - p.y) < r)).toBe(false);
  });

  it("gathers the chapter around the city, but for its heart", () => {
    for (const p of [GHOST, ...PRISMS, ...MIRROR_SENTINELS])
      expect(Math.hypot(p.x - ENVERS.x, p.y - ENVERS.y)).toBeLessThan(3000);
    // Out of reach of the guns: nothing there falls by itself.
    for (const p of PRISMS)
      expect(Math.hypot(p.x - ENVERS.x, p.y - ENVERS.y)).toBeGreaterThan(stationDef("envers").guard + 100);
  });

  it("keeps the city out of reach until it opens: neither found, nor docked at, nor bumped into", () => {
    const s = ch6("5.7");
    at(s, ENVERS.x, ENVERS.y + 200);
    s.progress.known.envers = false;
    run(s, 0.2);
    expect(s.progress.known.envers).toBe(false);
    s.progress.known.envers = true;
    expect(openStations(s).some((st) => st.id === "envers")).toBe(false);
    const m = MOORED.find((x) => x.station === "envers");
    expect(m).toBeTruthy();
    if (!m) return;
    at(s, m.x, m.y);
    run(s, 0.1);
    expect(Math.hypot(s.player.x - m.x, s.player.y - m.y)).toBeLessThan(1);
    s.progress.questIndex++;
    run(s, 0.1);
    expect(Math.hypot(s.player.x - m.x, s.player.y - m.y)).toBeGreaterThan(20);
  });

  it("wakes the city as the chapter goes: wings by mission, guns after 6.5", () => {
    expect(enversAwake(ch6("5.7").progress)).toBe(0);
    expect(enversAwake(ch6("6.4").progress)).toBe(3);
    expect(enversAwake({ ...newProgress(), questIndex: QUEST.length })).toBe(7);
    const hurt = (id: string) => {
      const s = ch6(id);
      at(s, ENVERS.x, ENVERS.y + 700);
      const f = makeFoe(s, "raider", ENVERS.x + 600, ENVERS.y, 35, false);
      s.foes.push(f);
      run(s, 0.3);
      return f.hp < f.max;
    };
    expect(hurt("6.4")).toBe(false);
    expect(hurt("6.6")).toBe(true);
  });

  it("6.1: docking at the Envers", () => {
    const s = ch6("6.1");
    at(s, ENVERS.x, ENVERS.y + 200);
    run(s, 0.1);
    run(s, 0.1, { dock: true });
    expect(s.player.docked).toBe(true);
    expect(s.progress.home).toBe("envers");
    expect(QUEST[s.progress.questIndex].id).toBe("6.2");
  });
});

describe("its foes", () => {
  it("6.2: a reflection copies the ship flown, and counts", () => {
    const s = ch6("6.2", { ship: "heron", ships: ["moucheron", "heron"] });
    at(s, -32000, 3000);
    tough(s);
    const f = makeFoe(s, "double", s.player.x + 260, s.player.y, 36, false);
    f.aggro = true;
    f.cd = 0;
    s.foes.push(f);
    expect(f.ship).toBe("heron");
    run(s, 0.1);
    expect(s.bolts.filter((b) => b.src === "double").length).toBe(3);
    kill(s, f);
    expect(s.progress.questProgress).toBe(1);
  });

  it("6.3: a prism sends back what hits its face, and is hurt from behind", () => {
    const shoot = (side: 1 | -1) => {
      const s = ch6("6.3");
      at(s, -32000, 3000);
      const f = makeFoe(s, "prism", s.player.x + 900, s.player.y, 36, false);
      f.a = side > 0 ? Math.PI : 0;
      s.foes.push(f);
      s.bolts.push({ x: f.x - 60, y: f.y, vx: 600, vy: 0, life: 1, dmg: 50, hostile: false });
      run(s, 0.1);
      return { f, b: s.bolts.find((o) => o.src === "prism") };
    };
    const face = shoot(1);
    expect(face.f.hp).toBe(face.f.max);
    expect(face.b?.hostile).toBe(true);
    expect(face.b?.vx).toBeLessThan(0);
    const back = shoot(-1);
    expect(back.f.hp).toBeLessThan(back.f.max);
    expect(back.b).toBeUndefined();
  });

  it("6.3: an orbiting ship gets behind the prism, even the slowest one", () => {
    const s = ch6("6.3", { ship: "leviathan", ships: ["moucheron", "leviathan"] });
    at(s, PRISMS[1].x + 300, PRISMS[1].y);
    tough(s);
    run(s, 0.1);
    const f = s.foes.find((o) => o.type === "prism");
    expect(f).toBeTruthy();
    if (!f) return;
    run(s, 40, { order: { type: "orbit", target: f.id } }, () => tough(s));
    expect(f.hp).toBeLessThan(f.max);
  });
});

describe("chapter 6", () => {
  it("6.4: copies the Vigilant's log, haunted", () => {
    const s = ch6("6.4");
    at(s, GHOST.x + 100, GHOST.y);
    run(s, MIRROR.log.time + 0.5, {}, () => {
      at(s, GHOST.x + 100, GHOST.y);
      tough(s);
    });
    expect(s.foes.some((f) => f.type === "double")).toBe(true);
    expect(s.progress.questIndex).toBe(QUEST.findIndex((m) => m.id === "6.5"));
  });

  it("6.5: three waves with the dock shut; leaving calls the wave off without losing the others", () => {
    const s = ch6("6.5");
    const stay = () => {
      at(s, ENVERS.x, ENVERS.y + 400);
      tough(s);
    };
    stay();
    run(s, MIRROR.defend.pause + 0.1, {}, stay);
    expect(s.wave?.left.length).toBe(MIRROR_WAVES[0].length);
    requestDock(s);
    expect(s.player.docked).toBe(false);
    while (s.foes.length) kill(s, s.foes[0]);
    run(s, 0.1);
    expect(s.progress.questProgress).toBe(1);
    stay();
    run(s, MIRROR.defend.pause + 0.1, {}, stay);
    expect(s.wave).toBeTruthy();
    at(s, ENVERS.x, ENVERS.y + MIRROR.defend.leave + 100);
    run(s, 0.1);
    expect(s.wave).toBeNull();
    expect(s.progress.questProgress).toBe(1);
    for (let i = 1; i < 3; i++) {
      stay();
      run(s, MIRROR.defend.pause + 0.1, {}, stay);
      const ids = s.wave?.left ?? [];
      for (const f of s.foes.filter((o) => ids.includes(o.id))) kill(s, f);
      run(s, 0.1);
    }
    expect(QUEST[s.progress.questIndex].id).toBe("6.6");
  });

  it("6.5: dying calls the wave off instead of winning it", () => {
    const s = ch6("6.5");
    at(s, ENVERS.x, ENVERS.y + 400);
    run(s, MIRROR.defend.pause + 0.1, {}, () => tough(s));
    expect(s.wave).toBeTruthy();
    s.player.dead = 0.05;
    run(s, 0.5);
    expect(s.player.docked).toBe(true);
    expect(s.wave).toBeNull();
    expect(s.progress.questProgress).toBe(0);
  });

  it("6.6: a sentinel wakes only while no foe is near it", () => {
    const s = ch6("6.6");
    for (let i = 0; i < 3; i++) {
      const p = MIRROR_SENTINELS[i];
      const stay = () => {
        at(s, p.x + 100, p.y);
        tough(s);
      };
      stay();
      run(s, 0.1);
      const f = s.foes[0];
      const pin = () => {
        stay();
        s.foes = [f];
        f.x = p.x + 50;
        f.y = p.y;
      };
      const held = s.hold;
      run(s, 3, {}, pin);
      expect(s.hold - held).toBeLessThan(0.2);
      run(s, MIRROR.relight.time + 0.5, {}, () => {
        stay();
        s.foes = [];
      });
      expect(sentinelsLit(s.progress)).toBe(i + 1);
    }
    expect(QUEST[s.progress.questIndex].id).toBe("6.7");
  });

  it("6.7: L'Autre mirrors the ship, uses its items, splits in two; its fall ends the chapter", () => {
    const s = ch6("6.7");
    const stay = () => {
      at(s, MIROIR.x - 120, MIROIR.y);
      tough(s);
    };
    stay();
    run(s, 4, {}, stay);
    const o = s.foes.find((f) => f.boss);
    expect(o?.type).toBe("other");
    if (!o) return;
    expect(o.x).toBeGreaterThan(MIROIR.x + 120);
    expect(Math.abs(o.y - MIROIR.y)).toBeLessThan(120);
    // Even from the rim, it stays within the shortest radar.
    run(s, 6, {}, () => {
      at(s, MIROIR.x - 600, MIROIR.y);
      tough(s);
    });
    expect(Math.hypot(o.x - s.player.x, o.y - s.player.y)).toBeLessThan(320);
    run(s, 3, {}, stay);

    o.hp = o.max * 0.5;
    run(s, 1.5, {}, stay);
    expect(o.ward).toBeGreaterThan(0);
    const hp = o.hp;
    damageFoe(s, o, 1000);
    expect(hp - o.hp).toBeCloseTo(1000 * FOES.other.ward);
    run(s, FOES.other.items * 2 + 1, {}, stay);
    expect(s.foes.some((f) => f.type === "drone")).toBe(true);

    o.hp = o.max * 0.2;
    run(s, 2, {}, stay);
    const decoy = s.foes.find((f) => f.decoy);
    expect(decoy).toBeTruthy();
    if (!decoy) return;
    expect(Math.hypot(decoy.x - o.x, decoy.y - o.y)).toBeGreaterThan(100);
    kill(s, decoy);
    o.hp = o.max * 0.2;
    run(s, FOES.other.split - 1, {}, stay);
    expect(s.foes.some((f) => f.decoy)).toBe(false);
    run(s, 2, {}, stay);
    expect(s.foes.some((f) => f.decoy)).toBe(true);

    kill(s, o);
    run(s, 0.1, {}, stay);
    expect(s.foes.some((f) => f.decoy)).toBe(false);
    expect(questOver(s.progress)).toBe(true);
  });
});
