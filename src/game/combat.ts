import { TAU } from "../core/math.ts";
import { FOES, foeScale, WORLD } from "../data/tuning.ts";
import { gainXp, questEvent } from "./progress.ts";
import type { Foe, GameState } from "./state.ts";
import { rockRadius } from "./world.ts";

export const foeRadius = (f: Foe): number => FOES[f.type].radius * (f.elite ? 1.3 : 1) * (f.boss ? 1.25 : 1);

export function makeFoe(s: GameState, type: Foe["type"], x: number, y: number, lv: number, elite: boolean): Foe {
  const hp = FOES[type].hp * foeScale(lv) * (elite ? 3 : 1);
  const p = s.player;
  return {
    id: s.nextId++,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    a: Math.atan2(p.y - y, p.x - x),
    hp,
    max: hp,
    lv,
    elite,
    boss: false,
    name: "",
    aggro: false,
    cd: 2,
    orbit: s.rng() < 0.5 ? 1 : -1,
    wander: s.rng() * TAU,
    hitT: 0,
  };
}

export function killFoe(s: GameState, f: Foe): void {
  const p = s.progress;
  p.kills++;
  if (f.type === "drone") {
    p.droneKills++;
    questEvent(s, "drone", 1);
  }
  if (f.boss) questEvent(s, "boss", 1);
  s.events.push({ type: "explode", x: f.x, y: f.y, size: f.boss ? 3 : f.elite ? 2 : 1, kind: "foe" });
  const xp = FOES[f.type].xp * f.lv * (f.elite ? 4 : 1) * (f.boss ? 2 : 1);
  const scrap = Math.ceil(f.lv * (f.elite ? 6 : 1.5) * (f.boss ? 2 : 1));
  for (const [kind, value, spread] of [
    ["xp", xp, 90],
    ["scrap", scrap, 110],
  ] as const) {
    s.loot.push({
      id: s.nextId++,
      kind,
      x: f.x,
      y: f.y,
      vx: (s.rng() - 0.5) * spread,
      vy: (s.rng() - 0.5) * spread,
      value,
    });
  }
  if (s.order?.target === f.id) {
    s.order = null;
    s.dest = null;
  }
}

/** Damage to the player: shield first, then hull. Interrupts a charging jump. */
export function hurtPlayer(s: GameState, dmg: number): void {
  const pl = s.player;
  if (pl.dead > 0 || pl.docked) return;
  if (s.jump) {
    if (s.jump.phase !== "charge") return;
    s.jump = null;
    s.events.push({ type: "jumpCancel", reason: "Saut interrompu par des tirs" });
  }
  pl.sinceHit = 0;
  const absorbed = Math.min(pl.shield, dmg);
  pl.shield -= absorbed;
  pl.hull -= dmg - absorbed;
  s.events.push({ type: "hit", x: pl.x, y: pl.y, amount: dmg, crit: false, onPlayer: true, shield: absorbed >= dmg });
  if (pl.hull <= 0) {
    pl.hull = 0;
    pl.dead = 2.4;
    s.dest = null;
    s.order = null;
    s.progress.deaths++;
    s.events.push({ type: "explode", x: pl.x, y: pl.y, size: 2, kind: "player" });
    s.events.push({ type: "death", x: pl.x, y: pl.y });
  }
}

export function stepBolts(s: GameState, dt: number): void {
  const pl = s.player;
  for (let i = s.bolts.length - 1; i >= 0; i--) {
    const b = s.bolts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let gone = b.life <= 0;
    if (!gone) {
      for (const r of s.rocks) {
        const rr = rockRadius(r);
        if (Math.abs(b.x - r.x) < rr && Math.abs(b.y - r.y) < rr && Math.hypot(b.x - r.x, b.y - r.y) < rr) {
          gone = true;
          s.events.push({ type: "rockHit", x: b.x, y: b.y });
          break;
        }
      }
    }
    if (!gone && !b.hostile) {
      for (let j = s.foes.length - 1; j >= 0; j--) {
        const f = s.foes[j];
        if (Math.hypot(b.x - f.x, b.y - f.y) >= foeRadius(f)) continue;
        const crit = s.rng() < 0.1;
        const dmg = b.dmg * (crit ? 2 : 1);
        f.hp -= dmg;
        f.aggro = true;
        f.hitT = 0.12;
        gone = true;
        s.events.push({ type: "hit", x: b.x, y: b.y, amount: dmg, crit, onPlayer: false, shield: false });
        if (f.hp <= 0) {
          killFoe(s, f);
          s.foes.splice(j, 1);
        }
        break;
      }
    } else if (!gone && b.hostile && pl.dead <= 0 && Math.hypot(b.x - pl.x, b.y - pl.y) < 16) {
      hurtPlayer(s, b.dmg);
      gone = true;
    }
    if (gone) s.bolts.splice(i, 1);
  }
}

export function stepLoot(s: GameState, dt: number): void {
  const pl = s.player;
  const alive = pl.dead <= 0 && !pl.docked;
  for (let i = s.loot.length - 1; i >= 0; i--) {
    const o = s.loot[i];
    const dx = pl.x - o.x;
    const dy = pl.y - o.y;
    const d = Math.hypot(dx, dy) || 1;
    o.vx *= Math.exp(-2.5 * dt);
    o.vy *= Math.exp(-2.5 * dt);
    if (alive && d < WORLD.magnet) {
      o.vx += (dx / d) * 900 * dt;
      o.vy += (dy / d) * 900 * dt;
    }
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    if (alive && d < WORLD.pickup) {
      s.loot.splice(i, 1);
      s.events.push({ type: "pickup", kind: o.kind, value: o.value });
      if (o.kind === "xp") gainXp(s, o.value);
      else {
        s.progress.scrap += o.value;
        questEvent(s, "scrap", o.value);
      }
    }
  }
}
