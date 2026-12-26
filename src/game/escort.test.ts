import { describe, expect, it } from "vite-plus/test";
import { GRADES } from "../data/grades.ts";
import { QUEST } from "../data/quest.ts";
import { ESCORT } from "../data/tuning.ts";
import { makeFoe } from "./combat.ts";
import { escortCount } from "./escort.ts";
import { dps, shipStats } from "./ship.ts";
import { step, STEP } from "./sim.ts";
import { createState, newProgress, type GameState } from "./state.ts";

const FRIGATE = GRADES[ESCORT.grades[0]].level;
const COMMODORE = GRADES[ESCORT.grades[1]].level;

/** A pilot holding still in the debris field, a tough raider within reach. */
function duel(level: number): GameState {
  const s = createState({ ...newProgress(), level, questIndex: QUEST.length });
  s.player.x = 5500;
  s.player.y = 1500;
  s.player.vx = s.player.vy = 0;
  s.dest = null;
  s.foes = [];
  const f = makeFoe(s, "raider", 5650, 1500, level, false);
  f.hp = f.max = 1e7;
  s.foes.push(f);
  return s;
}

const run = (s: GameState, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) step(s, {});
};

const escortShots = (s: GameState) => s.events.filter((e) => e.type === "fire" && e.escort).length;

describe("escort drones", () => {
  it("come with the grades: none before Capitaine de frégate, one, then two from Commodore", () => {
    expect(escortCount(FRIGATE - 1)).toBe(0);
    expect(escortCount(FRIGATE)).toBe(1);
    expect(escortCount(COMMODORE)).toBe(2);
  });

  it("fly nowhere and fire nothing below the grade", () => {
    const s = duel(FRIGATE - 1);
    run(s, 3);
    expect(s.escorts).toEqual([]);
    expect(escortShots(s)).toBe(0);
  });

  it("orbit the ship and fire on its target, each adding a share of the ship's damage", () => {
    const s = duel(FRIGATE);
    run(s, 3);
    expect(s.escorts).toHaveLength(1);
    const st = shipStats(s.progress);
    const e = s.escorts[0];
    expect(Math.hypot(e.x - s.player.x, e.y - s.player.y)).toBeCloseTo(st.radius + ESCORT.gap, 0);
    expect(escortShots(s)).toBeGreaterThanOrEqual(2);
    s.bolts = [];
    s.events = [];
    for (let t = 0; t < ESCORT.cooldown + STEP && !escortShots(s); t += STEP) step(s, {});
    const shot = s.bolts.find((b) => !b.hostile && Math.abs(b.dmg - dps(st) * ESCORT.share * ESCORT.cooldown) < 1e-6);
    expect(shot).toBeDefined();
  });

  it("spread two drones on opposite sides from Commodore", () => {
    const s = duel(COMMODORE);
    run(s, 1);
    const [a, b] = s.escorts;
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(2 * (shipStats(s.progress).radius + ESCORT.gap), 0);
  });

  it("hold fire with no target in range", () => {
    const s = duel(COMMODORE);
    s.foes[0].x = 5500 + 5000;
    s.foes[0].aggro = false;
    run(s, 2);
    expect(escortShots(s)).toBe(0);
  });
});
