import { describe, expect, it } from "vite-plus/test";
import { FIEFS_RELAY, QUEST } from "../data/quest.ts";
import { ASSAULT_WAVES, FIEF, FIEFS } from "../data/regions.ts";
import { damageFoe } from "./combat.ts";
import { offers } from "./contracts.ts";
import { collectTribute, heldCount, tribute, tributeRate } from "./fiefs.ts";
import { dockNow, startJump } from "./player.ts";
import { step, STEP, type Command } from "./sim.ts";
import { createState, newProgress, type GameState } from "./state.ts";
import { openStations } from "./station.ts";
import { generateField } from "./world.ts";

const run = (s: GameState, seconds: number, cmd: Command = {}) => {
  for (let t = 0; t < seconds; t += STEP) step(s, cmd);
};
const at = (s: GameState, x: number, y: number) => {
  s.player.x = x;
  s.player.y = y;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
};
const near = (s: GameState, i: number, dy = 0) => at(s, FIEFS[i].at.x, FIEFS[i].at.y + dy);
const ship = (held: number[] = []): GameState => {
  const s = createState({ ...newProgress(), level: 22, questIndex: QUEST.findIndex((m) => m.id === "4.5") });
  for (const i of held) s.progress.known[FIEFS[i].id] = true;
  s.player.hull = s.player.shield = 1e9;
  return s;
};
/** Shoots down every foe of a list, the way bolts do. */
const shootDown = (s: GameState, ids: readonly number[]) => {
  for (const id of ids) {
    const f = s.foes.find((o) => o.id === id);
    if (f && damageFoe(s, f, 1e12)) s.foes = s.foes.filter((o) => o !== f);
  }
};

describe("fiefs of the Rust", () => {
  it("raises a garrison, and gives the post once it is down and the ship stays", () => {
    const s = ship();
    near(s, 0, 900);
    step(s, {});
    const { insignes } = s.progress;
    expect(s.siege?.left).toHaveLength(FIEFS[0].turrets + FIEFS[0].guards.length + 1);
    expect(s.foes.some((f) => f.name === FIEFS[0].chief.name && f.elite)).toBe(true);
    // Standing guards: staying close takes nothing.
    near(s, 0);
    run(s, FIEF.time + 1);
    expect(heldCount(s.progress)).toBe(0);
    shootDown(s, s.siege?.left ?? []);
    expect(s.siege?.left).toHaveLength(0);
    near(s, 0);
    run(s, FIEF.time + 0.1);
    expect(s.progress.known.ecluse).toBe(true);
    // The chief itself drops nothing: it would come back for more.
    expect(s.progress.insignes).toBe(insignes + FIEF.take.insignes);
    expect(s.siege).toBeNull();
  });

  it("puts the whole garrison back when the pilot leaves before the end", () => {
    const s = ship();
    near(s, 2, 900);
    step(s, {});
    const all = s.siege?.left ?? [];
    shootDown(s, all.slice(0, 3));
    at(s, FIEFS_RELAY.x, FIEFS_RELAY.y);
    run(s, 0.1);
    expect(s.siege).toBeNull();
    expect(s.foes.some((f) => all.includes(f.id))).toBe(false);
    near(s, 2, 900);
    step(s, {});
    expect(s.siege?.left).toHaveLength(all.length);
  });

  it("opens a dock and a jump point on a post held, and only then", () => {
    const s = ship();
    near(s, 1, 200);
    expect(openStations(s).some((st) => st.id === "grandclou")).toBe(false);
    s.progress.known.grandclou = true;
    step(s, { dock: true });
    expect(s.port).toBe("grandclou");
    const t = ship([1]);
    startJump(t, "grandclou");
    expect(t.jump?.dest).toBe("grandclou");
    startJump(ship(), "grandclou");
    // Freight never goes to a post that may fall.
    for (let seed = 0; seed < 200; seed++)
      for (const c of offers({ ...t.progress, boardSeed: seed }, "origin")) expect(c.to).not.toBe("grandclou");
  });

  it("pays a tribute in real time, capped, better with the four posts", () => {
    const s = ship([0, 1]);
    const H = 3_600_000;
    s.clock = 1000 * H;
    s.progress.fiefs.since = s.clock;
    const hour = 2 * FIEF.tribute.perLevel * 22;
    expect(tribute(s.progress, s.clock + H).credits).toBe(hour);
    expect(tribute(s.progress, s.clock + 100 * H)).toEqual({ credits: hour * FIEF.tribute.hours, full: true });
    expect(tribute(s.progress, 0).credits).toBe(0);
    s.clock += 2 * H;
    const { credits } = s.progress;
    dockNow(s, "origin");
    expect(collectTribute(s)).toBe(0);
    dockNow(s, "ecluse");
    expect(collectTribute(s)).toBe(2 * hour);
    expect(s.progress.credits).toBe(credits + 2 * hour);
    expect(collectTribute(s)).toBe(0);
    expect(tributeRate(ship([0, 1, 2, 3]).progress)).toBe(2 * hour * FIEF.tribute.all);
  });

  it("keeps the tribute of a post taken along the way: a new post does not pay for the past", () => {
    const s = ship([0]);
    const H = 3_600_000;
    s.clock = 1000 * H;
    s.progress.fiefs.since = s.clock - 2 * H;
    const before = tribute(s.progress, s.clock).credits;
    near(s, 1, 900);
    step(s, {});
    shootDown(s, s.siege?.left ?? []);
    near(s, 1);
    run(s, FIEF.time + 0.1);
    expect(heldCount(s.progress)).toBe(2);
    expect(tribute(s.progress, s.clock).credits).toBe(before);
  });

  const alarm = (held: number[]): GameState => {
    const s = ship(held);
    at(s, 0, 2000);
    s.progress.fiefs.calm = FIEF.assault.every - STEP / 2;
    step(s, {});
    return s;
  };

  it("sends the Rust back now and then: two waves to beat", () => {
    expect(alarm([]).assault).toBeNull();
    const s = alarm([2]);
    expect(s.assault?.post).toBe(2);
    expect(openStations(s).some((st) => st.id === "scorie")).toBe(false);
    near(s, 2, 300);
    const { insignes } = s.progress;
    for (const wave of ASSAULT_WAVES) {
      step(s, {});
      expect(s.assault?.left).toHaveLength(wave.length);
      // The post's guns are silenced: the fight is the pilot's.
      run(s, 2);
      expect(s.assault?.left).toHaveLength(wave.length);
      near(s, 2, 300);
      shootDown(s, s.assault?.left ?? []);
    }
    step(s, {});
    expect(s.assault).toBeNull();
    expect(s.progress.known.scorie).toBe(true);
    expect(s.progress.insignes).toBe(insignes + FIEF.assault.insignes);
  });

  it("loses a post nobody defends, and moves the home port", () => {
    const s = alarm([3]);
    s.progress.home = "briselame";
    s.progress.known.lumen = true;
    if (s.assault) s.assault.t = 0.05;
    run(s, 0.1);
    expect(s.assault).toBeNull();
    expect(s.progress.known.briselame).toBe(false);
    expect(s.progress.home).toBe("lumen");
  });

  it("keeps rocks off the posts and the relay", () => {
    const { rocks } = generateField();
    for (const p of [FIEFS_RELAY, ...FIEFS.map((f) => f.at)])
      for (const d of [0, 200])
        expect(Math.min(...rocks.map((r) => Math.hypot(r.x - p.x, r.y - p.y - d) - r.r))).toBeGreaterThan(90);
    for (const f of FIEFS)
      expect(Math.min(...rocks.map((r) => Math.hypot(r.x - f.at.x, r.y - f.at.y) - r.r))).toBeGreaterThan(FIEF.turrets);
  });
});
