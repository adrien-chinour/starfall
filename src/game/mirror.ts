import { angDiff, clamp, TAU, type Vec } from "../core/math.ts";
import { ENVERS, GHOST, MIROIR, MIRROR_SENTINELS } from "../data/quest.ts";
import { shipClass } from "../data/ships.ts";
import { FOES, foeDamage, MIRROR, MIRROR_WAVES } from "../data/tuning.ts";
import { levelAt, ZONES } from "../data/zones.ts";
import { spawnShards } from "./abyss.ts";
import { makeFoe } from "./combat.ts";
import { spawnSquadron } from "./foes.ts";
import { mirrorOpen, questEvent } from "./progress.ts";
import type { Foe, FoeType, GameState, Progress } from "./state.ts";

/**
 * The Mirror (chapter 6): the west of the Abyss, the east turned about Origine. Reflections of the pilot's ship,
 * prisms that send bolts back, and « L'Autre ».
 */

const fromHeart = (x: number, y: number): number => Math.hypot(x - MIROIR.x, y - MIROIR.y);

export const inMirror = (p: Progress, x: number, y: number): boolean =>
  mirrorOpen(p) && fromHeart(x, y) < MIRROR.radius && Math.hypot(x, y) > ZONES[4].inner;

/** Level of the foes at a point: the zone's, or the Mirror's once it is open. */
export const foeLevelAt = (p: Progress, x: number, y: number): number =>
  inMirror(p, x, y)
    ? Math.floor(MIRROR.edge + (MIRROR.heart - MIRROR.edge) * (1 - fromHeart(x, y) / MIRROR.radius))
    : levelAt(Math.hypot(x, y));

/** Mirror table: reflections first, then what the Abyss already has. */
export function spawnMirror(s: GameState, x: number, y: number, lv: number, elite: boolean, roll: number): void {
  if (roll < 0.45) s.foes.push(makeFoe(s, "double", x, y, lv, elite));
  else if (roll < 0.7) s.foes.push(makeFoe(s, "wraith", x, y, lv, elite));
  else if (roll < 0.87) spawnShards(s, x, y, lv, 2, elite);
  else spawnSquadron(s, x, y, lv, 3, elite);
}

/** Foes of a wave, already after the ship, on an arc `distance` away from `at`. Returns their ids. */
function raid(s: GameState, at: Vec, types: readonly FoeType[], distance: number, a: number): number[] {
  const lv = foeLevelAt(s.progress, at.x, at.y);
  return types.map((type, i) => {
    const b = a + (i - (types.length - 1) / 2) * 0.3;
    const f = makeFoe(s, type, at.x + Math.cos(b) * distance, at.y + Math.sin(b) * distance, lv, false);
    f.aggro = true;
    f.cd = 1.5 + i * 0.4;
    f.t2 = 1 + i * 0.6;
    s.foes.push(f);
    return f.id;
  });
}

/** Mission 6.4: the log copies while the ship stays by the Vigilant's double; what haunts it wakes on arrival. */
export function readLog(s: GameState, dt: number): void {
  if (Math.hypot(s.player.x - GHOST.x, s.player.y - GHOST.y) > MIRROR.log.radius) return;
  if (s.holdWave === 0) {
    s.holdWave = 1;
    raid(s, GHOST, ["wraith", "double", "wraith"], 560, s.rng() * TAU);
    s.events.push({ type: "toast", text: "L'équipage vous répond. Il n'a pas de voix : des reflets approchent !" });
  }
  s.hold += dt;
  if (s.hold < MIRROR.log.time) return;
  s.hold = 0;
  s.holdWave = 0;
  s.events.push({ type: "mirror", step: "log", index: 0, x: GHOST.x, y: GHOST.y });
  questEvent(s, "log", 1);
  s.events.push({
    type: "toast",
    text: "Journal du Vigilant : « Le Veilleur ne nous chasse pas. Il monte la garde. »",
  });
}

/** Mission 6.5: three waves at the Envers, whose guns still sleep. Flying away calls the current wave off. */
export function defendEnvers(s: GameState, dt: number): void {
  const D = MIRROR.defend;
  const d = Math.hypot(s.player.x - ENVERS.x, s.player.y - ENVERS.y);
  const index = s.progress.questProgress;
  const { wave } = s;
  if (!wave) {
    if (d > D.near || s.jump) return;
    s.hold += dt;
    if (s.hold < D.pause) return;
    s.hold = 0;
    const a = Math.atan2(ENVERS.y, ENVERS.x) + (index - 1) * 0.9;
    s.wave = { left: raid(s, ENVERS, MIRROR_WAVES[index], D.distance, a) };
    s.events.push({
      type: "toast",
      text: `Vague ${index + 1} sur ${MIRROR_WAVES.length} : les canons de l'Envers dorment encore !`,
    });
    return;
  }
  if (d > D.leave || wave.left.some((id) => !s.foes.some((f) => f.id === id))) {
    s.foes = s.foes.filter((f) => !wave.left.includes(f.id));
    s.wave = null;
    s.events.push({ type: "toast", text: "Vous quittez l'Envers : la vague reviendra" });
    return;
  }
  if (wave.left.length) return;
  s.wave = null;
  s.events.push({ type: "mirror", step: "wave", index, x: ENVERS.x, y: ENVERS.y });
  questEvent(s, "defend", 1);
}

/** Mission 6.6: a foe this close to the current sentinel stops it from waking. */
export function sentinelContested(s: GameState): boolean {
  const p = MIRROR_SENTINELS[s.progress.questProgress];
  return !!p && s.foes.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < MIRROR.relight.clear);
}

/** Mission 6.6: the current sentinel wakes while the ship stays near and nothing else does. */
export function relight(s: GameState, dt: number): void {
  const R = MIRROR.relight;
  const index = s.progress.questProgress;
  const p = MIRROR_SENTINELS[index];
  if (!p || Math.hypot(s.player.x - p.x, s.player.y - p.y) > R.radius) return;
  if (s.holdWave === 0) {
    s.holdWave = 1;
    const types: FoeType[] = ["double", "wraith", "double", "wraith", "double"];
    raid(s, p, types.slice(0, 3 + index), R.distance, s.rng() * TAU);
    s.events.push({ type: "toast", text: "Le Miroir veut l'éteindre : écartez-les de la sentinelle !" });
  }
  if (sentinelContested(s)) return;
  s.hold += dt;
  if (s.hold < R.time) return;
  s.hold = 0;
  s.holdWave = 0;
  s.events.push({ type: "mirror", step: "sentinel", index, x: p.x, y: p.y });
  questEvent(s, "relight", 1);
}

/** Fires every gun of the copied ship once: the volley deals `dmg` in all. */
function volley(s: GameState, f: Foe, aim: number, speed: number, dmg: number): void {
  const { guns } = shipClass(f.ship ?? "moucheron");
  const cos = Math.cos(f.a);
  const sin = Math.sin(f.a);
  for (const g of guns)
    s.bolts.push({
      x: f.x + cos * g.x - sin * g.y,
      y: f.y + sin * g.x + cos * g.y,
      vx: Math.cos(aim) * speed,
      vy: Math.sin(aim) * speed,
      life: 2.2,
      dmg: dmg / guns.length,
      hostile: true,
      src: f.type,
    });
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
}

/** Reflection: circles the ship at range, nose on it, and answers with the ship's own guns. */
export function doubleAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const D = FOES.double;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -2.4 * dt, 2.4 * dt);
  const boss = f.decoy ? s.foes.find((o) => o.id === f.pack) : undefined;
  if (boss) opposite(s, f, boss.hx, boss.hy, -0.8 * boss.orbit, dt);
  else {
    const rad = (d - D.keep) / d;
    const tx = dx * rad * 1.2 - (dy / d) * f.orbit * D.around;
    const ty = dy * rad * 1.2 + (dx / d) * f.orbit * D.around;
    const k = Math.min(1, D.speed / (Math.hypot(tx, ty) || 1));
    f.vx += (tx * k - f.vx) * 1.8 * dt;
    f.vy += (ty * k - f.vy) * 1.8 * dt;
  }
  f.cd -= dt;
  if (f.cd > 0 || d > 440 || s.player.dead > 0) return;
  f.cd = D.cooldown * (0.85 + s.rng() * 0.3);
  volley(s, f, aim, D.boltSpeed, D.bolt * foeDamage(f.lv) * (f.decoy ? 0.3 : 1));
}

/** Prism: turns its mirror toward the ship, too slowly for one that circles it, and fires three bolts now and then. */
export function prismAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const P = FOES.prism;
  f.vx = f.vy = 0;
  f.a += clamp(angDiff(Math.atan2(dy, dx), f.a), -P.turn * dt, P.turn * dt);
  f.cd -= dt;
  if (f.cd > 0 || d > 520 || s.player.dead > 0) return;
  f.cd = P.cooldown;
  for (const o of [-0.22, 0, 0.22]) {
    const a = f.a + o;
    s.bolts.push({
      x: f.x + Math.cos(a) * 36,
      y: f.y + Math.sin(a) * 36,
      vx: Math.cos(a) * P.boltSpeed,
      vy: Math.sin(a) * P.boltSpeed,
      life: 2.4,
      dmg: P.bolt * foeDamage(f.lv),
      hostile: true,
      src: "prism",
    });
  }
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
}

/** Where « L'Autre » wants to be: opposite the ship about (hx, hy), turned by `off`, neither on top of it nor out of reach. */
function oppositeOf(s: GameState, hx: number, hy: number, off: number): Vec {
  const O = FOES.other;
  const pl = s.player;
  const a = Math.atan2(hy - pl.y, hx - pl.x) + off;
  const r = Math.max(Math.hypot(pl.x - hx, pl.y - hy), O.apart);
  const dx = hx + Math.cos(a) * r - pl.x;
  const dy = hy + Math.sin(a) * r - pl.y;
  const k = Math.min(1, O.reach / Math.hypot(dx, dy));
  return { x: pl.x + dx * k, y: pl.y + dy * k };
}

function opposite(s: GameState, f: Foe, hx: number, hy: number, off: number, dt: number): void {
  const O = FOES.other;
  let to = f.dash;
  if (!to || (to.t -= dt) <= 0) to = f.dash = { ...oppositeOf(s, hx, hy, off), t: O.beat };
  const tx = (to.x - f.x) * 1.8;
  const ty = (to.y - f.y) * 1.8;
  const k = Math.min(1, O.speed / (Math.hypot(tx, ty) || 1));
  f.vx += (tx * k - f.vx) * 5 * dt;
  f.vy += (ty * k - f.vy) * 5 * dt;
}

/** Jumps to a point, with the flash of a wraith's blink. */
function blinkTo(s: GameState, f: Foe, to: Vec): void {
  s.events.push({ type: "blink", id: f.id, x0: f.x, y0: f.y, x1: to.x, y1: to.y });
  f.x = to.x;
  f.y = to.y;
  f.vx = f.vy = 0;
  f.dash = undefined;
}

/**
 * « L'Autre ». Phase 0: dashes opposite to the ship about the heart, a beat late, and answers its fire. Phase 1 (under 65 %): the
 * pilot's consumables in turn, shield cell, overcharge, pulse with two drones. Phase 2 (under 30 %): a decoy at its
 * side, the two trading places; another one comes FOES.other.split seconds after the last fell.
 */
export function otherAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const O = FOES.other;
  const pl = s.player;
  const ratio = f.hp / f.max;
  const phase = ratio > 0.65 ? 0 : ratio > 0.3 ? 1 : 2;
  if (phase > f.mode) {
    f.mode = phase;
    f.t2 = 1;
    f.shots = 0;
    s.events.push({ type: "bossPhase", id: f.id, phase });
    s.events.push({
      type: "toast",
      text: phase === 1 ? "L'Autre puise dans vos consommables !" : "L'Autre se dédouble : un seul est réel !",
    });
  }
  f.ward = Math.max(0, (f.ward ?? 0) - dt);
  f.rush = Math.max(0, (f.rush ?? 0) - dt);
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -2.6 * dt, 2.6 * dt);
  const decoy = s.foes.find((o) => o.decoy && o.pack === f.id);
  opposite(s, f, f.hx, f.hy, decoy ? 0.8 * f.orbit : 0, dt);
  if (pl.dead > 0) return;
  if (phase === 2 && decoy) f.shots = 1;
  else if (phase === 2 && f.shots === 1) {
    // The decoy just fell: a respite before the next one.
    f.shots = 0;
    f.t2 = O.split;
  }
  f.cd -= dt;
  f.t2 -= dt;
  if (f.cd <= 0 && d < O.range) {
    f.cd = O.cooldown * (f.rush > 0 ? 0.5 : 1);
    volley(s, f, aim, O.boltSpeed, O.bolt * foeDamage(f.lv));
  }
  if (f.t2 > 0) return;
  if (phase === 1) {
    f.t2 = O.items;
    const item = f.shots++ % 3;
    if (item === 0) f.ward = O.wardTime;
    else if (item === 1) f.rush = O.rushTime;
    else {
      s.events.push({ type: "pulse", x: f.x, y: f.y, r: O.pulse });
      if (d < O.pulse) {
        pl.energy = 0;
        pl.shield *= 0.5;
        pl.sinceBoost = 0;
      }
      raid(s, f, ["drone", "drone"], 60, f.a + Math.PI);
    }
    if (item < 2) s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
  } else if (phase === 2) {
    if (decoy) {
      // They trade places: the eye loses track of which is which.
      f.t2 = 4;
      if (s.rng() < 0.5) {
        f.orbit = f.orbit === 1 ? -1 : 1;
        const { x, y } = f;
        blinkTo(s, f, decoy);
        blinkTo(s, decoy, { x, y });
      }
      return;
    }
    f.t2 = 4;
    const o = makeFoe(s, "double", f.x, f.y, f.lv, false);
    o.decoy = true;
    o.pack = f.id;
    o.ship = f.ship;
    o.hp = o.max = f.max * O.decoy;
    o.aggro = true;
    o.a = f.a;
    s.foes.push(o);
    f.orbit = s.rng() < 0.5 ? 1 : -1;
    blinkTo(s, f, oppositeOf(s, f.hx, f.hy, 0.8 * f.orbit));
    blinkTo(s, o, oppositeOf(s, f.hx, f.hy, -0.8 * f.orbit));
  }
}
