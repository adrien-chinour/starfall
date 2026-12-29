import { angDiff, clamp, TAU } from "../core/math.ts";
import { FRAGMENTS, RIFTS } from "../data/quest.ts";
import { BURN_TICK, FOES, foeDamage, RIFT } from "../data/tuning.ts";
import { levelAt } from "../data/zones.ts";
import { hurtPlayer, makeFoe } from "./combat.ts";
import { questEvent } from "./progress.ts";
import { shipStats } from "./ship.ts";
import type { Foe, FoeType, GameState } from "./state.ts";

/**
 * The Abyss (chapter 5): gravity rifts, damage over time, and the entities of what fell — shards that split,
 * wraiths that blink, sentinels and the Watcher that sweep beams.
 */

/** Gathers damage over time; flushBurn deals it in ticks. */
export function addBurn(s: GameState, dmg: number, by: FoeType | null): void {
  s.burn += dmg;
  if (by) s.burnBy = by;
}

export function flushBurn(s: GameState, dt: number): void {
  s.burnT += dt;
  if (s.burnT < BURN_TICK) return;
  s.burnT = 0;
  if (s.burn > 0) hurtPlayer(s, s.burn, s.burnBy);
  s.burn = 0;
  s.burnBy = null;
}

/** Rifts draw the ship toward their core and burn it there. */
export function stepRifts(s: GameState, dt: number): void {
  const pl = s.player;
  s.inRift = false;
  if (pl.dead > 0 || pl.docked || s.jump) return;
  for (const r of RIFTS) {
    const dx = r.x - pl.x;
    const dy = r.y - pl.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > RIFT.pull) continue;
    s.inRift = true;
    const k = RIFT.accel * (1 - d / RIFT.pull) * dt;
    pl.vx += (dx / d) * k;
    pl.vy += (dy / d) * k;
    if (d < RIFT.core) addBurn(s, RIFT.burn * foeDamage(levelAt(Math.hypot(r.x, r.y))) * dt, null);
  }
}

function wraithsAround(s: GameState, x: number, y: number, n: number, r: number): void {
  const lv = levelAt(Math.hypot(x, y));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + s.rng();
    const f = makeFoe(s, "wraith", x + Math.cos(a) * r, y + Math.sin(a) * r, lv, false);
    f.aggro = true;
    f.t2 = 1 + i * 0.7;
    s.foes.push(f);
  }
}

/** Mission 5.3: the probe of the current rift runs while the ship stays near its core; wraiths come out of it. */
export function probeRift(s: GameState, dt: number): void {
  const pl = s.player;
  const index = s.progress.questProgress;
  const r = RIFTS[index];
  if (!r || Math.hypot(pl.x - r.x, pl.y - r.y) > RIFT.probe) return;
  if (s.holdWave === 0) {
    s.holdWave = 1;
    wraithsAround(s, r.x, r.y, 2 + index, 560);
    s.events.push({ type: "toast", text: "La faille réagit : des spectres en sortent !" });
  }
  s.hold += dt;
  if (s.hold < RIFT.time) return;
  s.hold = 0;
  s.holdWave = 0;
  s.events.push({ type: "riftProbe", index, x: r.x, y: r.y });
  questEvent(s, "probe", 1);
}

/** Mission 5.6: flying over the current fragment takes it, and the Abyss sends what it has to take it back. */
export function takeFragment(s: GameState): void {
  const pl = s.player;
  const index = s.progress.questProgress;
  const f = FRAGMENTS[index];
  if (!f || Math.hypot(pl.x - f.x, pl.y - f.y) > 80) return;
  s.events.push({ type: "fragment", index, x: f.x, y: f.y });
  wraithsAround(s, f.x, f.y, 2 + index, 440);
  if (index > 0) spawnShards(s, f.x + 380, f.y - 200, levelAt(Math.hypot(f.x, f.y)), 2, false);
  s.events.push({
    type: "toast",
    text: index < 2 ? "Fragment récupéré : l'Abysse vient le reprendre !" : "Dernier fragment : le Puits s'éveille.",
  });
  questEvent(s, "fragment", 1);
}

/** A cluster of shards sharing their aggro. */
export function spawnShards(s: GameState, x: number, y: number, lv: number, n: number, elite: boolean): void {
  const pack = s.nextId;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const f = makeFoe(s, "shard", x + Math.cos(a) * 50, y + Math.sin(a) * 50, lv, elite && i === 0);
    f.pack = pack;
    f.cd = 1 + i * 0.4;
    s.foes.push(f);
  }
}

/** Abyss table: shard clusters, wraiths, and what is left of the Black Fleet. */
export function spawnAbyss(
  s: GameState,
  x: number,
  y: number,
  lv: number,
  elite: boolean,
  roll: number,
  squadron: (s: GameState, x: number, y: number, lv: number, n: number, elite?: boolean) => Foe[],
): void {
  if (roll < 0.4) spawnShards(s, x, y, lv, 2 + (lv >= 30 ? 1 : 0), elite);
  else if (roll < 0.7) {
    s.foes.push(makeFoe(s, "wraith", x, y, lv, elite));
    if (lv >= 31) s.foes.push(makeFoe(s, "wraith", x + 80, y - 60, lv, false));
  } else if (roll < 0.85) squadron(s, x, y, lv, 3, elite);
  else {
    s.foes.push(makeFoe(s, "jammer", x, y, lv, elite));
    spawnShards(s, x + 70, y + 70, lv, 2, false);
  }
}

/** A broken shard splits into splinters: smaller, quicker, weaker, already angry. */
export function splitShard(s: GameState, f: Foe): void {
  const S = FOES.shard;
  for (let i = 0; i < S.split; i++) {
    const a = s.rng() * TAU;
    const o = makeFoe(s, "shard", f.x + Math.cos(a) * 14, f.y + Math.sin(a) * 14, f.lv, false);
    o.mode = 1;
    o.hp = o.max = o.max * S.splinter;
    o.aggro = true;
    o.pack = f.pack;
    o.vx = Math.cos(a) * 140;
    o.vy = Math.sin(a) * 140;
    o.cd = 0.8 + i * 0.3;
    s.foes.push(o);
  }
}

function fire(s: GameState, f: Foe, a: number, speed: number, dmg: number, life = 2.6, from = 20): void {
  s.bolts.push({
    x: f.x + Math.cos(a) * from,
    y: f.y + Math.sin(a) * from,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    life,
    dmg,
    hostile: true,
    src: f.type,
  });
}

/** Shard: keeps its distance, circling, and fires twin bolts; splinters fire single ones, faster. */
export function shardAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const S = FOES.shard;
  const small = f.mode === 1;
  const sp = S.speed * (small ? 1.3 : 1);
  const rad = (d - S.keep * (small ? 0.8 : 1)) / d;
  const tx = (dx * rad + (-dy / d) * f.orbit * 90) * 1.2;
  const ty = (dy * rad + (dx / d) * f.orbit * 90) * 1.2;
  const tl = Math.hypot(tx, ty) || 1;
  const k = Math.min(sp, tl) / tl;
  f.vx += (tx * k - f.vx) * 1.6 * dt;
  f.vy += (ty * k - f.vy) * 1.6 * dt;
  f.a += dt * (small ? 3 : 1.4);
  if (s.player.dead > 0) return;
  f.cd -= dt;
  if (f.cd > 0 || d > 400) return;
  f.cd = S.cooldown * (small ? 0.8 : 1) * (0.85 + s.rng() * 0.3);
  const aim = Math.atan2(dy, dx);
  const dmg = S.bolt * foeDamage(f.lv) * (small ? 0.6 : 1);
  if (small) fire(s, f, aim, S.boltSpeed * 1.1, dmg, 2.2, 10);
  else for (const o of [-0.1, 0.1]) fire(s, f, aim + o, S.boltSpeed, dmg);
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
}

/** Wraith: drifts out at range, then blinks to a point near the player and fires a burst after a short windup. */
export function wraithAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const W = FOES.wraith;
  const pl = s.player;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -4 * dt, 4 * dt);
  f.t2 -= dt;
  f.cd -= dt;
  if (f.shots > 0) {
    f.vx *= 1 - 3 * dt;
    f.vy *= 1 - 3 * dt;
    if (f.cd <= 0 && pl.dead <= 0) {
      fire(s, f, aim + (s.rng() - 0.5) * 0.08, W.boltSpeed, W.bolt * foeDamage(f.lv), 2, 22);
      s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
      f.shots--;
      f.cd = 0.13;
    }
    return;
  }
  // Drift around at a distance between blinks.
  const rad = (d - 380) / d;
  const tx = dx * rad * 0.8 + (-dy / d) * f.orbit * 60;
  const ty = dy * rad * 0.8 + (dx / d) * f.orbit * 60;
  f.vx += (clamp(tx, -W.speed, W.speed) - f.vx) * dt;
  f.vy += (clamp(ty, -W.speed, W.speed) - f.vy) * dt;
  if (f.t2 > 0 || d > 760 || pl.dead > 0) return;
  const a = s.rng() * TAU;
  const r = W.near + s.rng() * (W.far - W.near);
  const x1 = pl.x + Math.cos(a) * r;
  const y1 = pl.y + Math.sin(a) * r;
  s.events.push({ type: "blink", id: f.id, x0: f.x, y0: f.y, x1, y1 });
  f.x = x1;
  f.y = y1;
  f.vx = f.vy = 0;
  f.a = Math.atan2(pl.y - y1, pl.x - x1);
  f.shots = W.burst + (f.elite ? 1 : 0);
  f.cd = W.windup;
  f.t2 = W.blink * (f.elite ? 0.75 : 1) * (0.9 + s.rng() * 0.2);
}

/** Beams swept by a sentinel or the Watcher, for the simulation and the view. */
export function beamsOf(f: Foe): { a: number; len: number; width: number }[] {
  if (f.type === "sentinel") {
    if (!f.aggro || f.t2 <= 0) return [];
    const S = FOES.sentinel;
    return [0, Math.PI].map((o) => ({ a: f.wander + o, len: S.beam * f.t2, width: S.width }));
  }
  if (f.type === "watcher") {
    if (!f.aggro) return [];
    const W = FOES.watcher;
    const n = 2 + f.mode;
    return Array.from({ length: n }, (_, i) => ({ a: f.wander + (i / n) * TAU, len: W.beam, width: W.width }));
  }
  return [];
}

/** Burns the player where a beam crosses the ship. */
function sweep(s: GameState, f: Foe, dps: number, dt: number): void {
  const pl = s.player;
  if (pl.dead > 0 || pl.docked) return;
  const reach = shipStats(s.progress).radius * 0.7;
  for (const b of beamsOf(f)) {
    const ux = Math.cos(b.a);
    const uy = Math.sin(b.a);
    const px = pl.x - f.x;
    const py = pl.y - f.y;
    const along = px * ux + py * uy;
    if (along < 0 || along > b.len) continue;
    if (Math.abs(px * uy - py * ux) < b.width / 2 + reach) {
      addBurn(s, dps * foeDamage(f.lv) * dt, f.type);
      return;
    }
  }
}

/** Sentinel: static; once awake its beams grow to full length, sweep around it, and it rings bolts now and then. */
export function sentinelAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const S = FOES.sentinel;
  f.vx = f.vy = 0;
  f.t2 = Math.min(1, f.t2 + dt / 1.5);
  f.wander += S.spin * f.orbit * dt;
  f.a = Math.atan2(dy, dx);
  sweep(s, f, S.dps, dt);
  f.cd -= dt;
  if (f.cd > 0 || d > 650 || s.player.dead > 0) return;
  f.cd = S.ring;
  const n = 10;
  for (let i = 0; i < n; i++) fire(s, f, (i / n) * TAU + f.wander, S.boltSpeed, S.bolt * foeDamage(f.lv), 3.4, 36);
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
}

/**
 * The Watcher. Phase 0: two beams and rings of bolts. Phase 1 (under 60 %): three beams, a pull toward the eye,
 * shards called every 10 s. Phase 2 (under 25 %): four beams, it blinks around the Well and fires spirals.
 */
export function watcherAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const W = FOES.watcher;
  const pl = s.player;
  const ratio = f.hp / f.max;
  const phase = ratio > 0.6 ? 0 : ratio > 0.25 ? 1 : 2;
  if (phase > f.mode) {
    f.mode = phase;
    f.t2 = phase === 1 ? 2 : 3;
    f.cd = 1;
    s.events.push({ type: "bossPhase", id: f.id, phase });
    s.events.push({
      type: "toast",
      text: phase === 1 ? "Le Veilleur attire tout à lui !" : "L'œil s'ouvre : le Veilleur se déplace dans le Puits !",
    });
  }
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -0.8 * dt, 0.8 * dt);
  f.wander += [0.32, 0.45, 0.6][phase] * f.orbit * dt;
  // Slow drift on a circle around the Well.
  const t = s.time * 0.12 * f.orbit;
  const tx = f.hx + Math.cos(t) * 180 - f.x;
  const ty = f.hy + Math.sin(t) * 180 - f.y;
  f.vx += (clamp(tx * 0.4, -60, 60) - f.vx) * dt;
  f.vy += (clamp(ty * 0.4, -60, 60) - f.vy) * dt;
  sweep(s, f, W.dps, dt);
  if (pl.dead > 0) return;
  const dmg = W.bolt * foeDamage(f.lv);
  if (phase >= 1 && d < W.pull) {
    const k = W.accel * (1 - d / W.pull) * dt;
    pl.vx -= (dx / d) * k;
    pl.vy -= (dy / d) * k;
  }
  f.cd -= dt;
  f.t2 -= dt;
  if (phase < 2) {
    if (f.cd <= 0 && d < 900) {
      f.cd = phase === 0 ? 4 : 5;
      const n = phase === 0 ? 12 : 14;
      for (let i = 0; i < n; i++) fire(s, f, aim + (i / n) * TAU, W.boltSpeed, dmg, 4, 80);
      s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
    }
    if (phase === 1 && f.t2 <= 0) {
      f.t2 = 10;
      const shards = s.foes.filter((o) => o.type === "shard" && o.pack === f.id).length;
      if (shards < 4) {
        for (const o of [-1, 1]) {
          const a = aim + o * 1.2;
          const sh = makeFoe(s, "shard", f.x + Math.cos(a) * 160, f.y + Math.sin(a) * 160, f.lv - 2, false);
          sh.pack = f.id;
          sh.aggro = true;
          s.foes.push(sh);
        }
        s.events.push({ type: "brood", x: f.x, y: f.y });
      }
    }
    return;
  }
  // Phase 2: spirals, and a blink every 5 s, never out of the Well.
  if (f.cd <= 0) {
    f.cd = 0.12;
    f.shots++;
    const a = f.shots * 0.37;
    for (const o of [0, Math.PI]) fire(s, f, a + o, W.boltSpeed * 0.9, dmg * 0.7, 4, 80);
    if (f.shots % 8 === 0) s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
  }
  if (f.t2 <= 0) {
    f.t2 = 5;
    const a = s.rng() * TAU;
    let x1 = pl.x + Math.cos(a) * 420;
    let y1 = pl.y + Math.sin(a) * 420;
    const hd = Math.hypot(x1 - f.hx, y1 - f.hy);
    if (hd > W.leash) {
      x1 = f.hx + ((x1 - f.hx) / hd) * W.leash;
      y1 = f.hy + ((y1 - f.hy) / hd) * W.leash;
    }
    s.events.push({ type: "blink", id: f.id, x0: f.x, y0: f.y, x1, y1 });
    f.x = x1;
    f.y = y1;
    f.vx = f.vy = 0;
  }
}
