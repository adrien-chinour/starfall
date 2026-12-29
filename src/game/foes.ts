import { angDiff, clamp, TAU } from "../core/math.ts";
import { STATIONS } from "../data/quest.ts";
import { AFFIXES, ASH, FOES, foeDamage, WORLD } from "../data/tuning.ts";
import { levelAt, zoneIndexAt } from "../data/zones.ts";
import { missionDone, activeMission } from "./progress.ts";
import { NAMED } from "../data/contracts.ts";
import { sentinelAi, shardAi, spawnAbyss, watcherAi, wraithAi } from "./abyss.ts";
import { foeRadius, hasAffix, hurtPlayer, isStatic, makeFoe } from "./combat.ts";
import { freeName, nameFoe } from "./contracts.ts";
import { doubleAi, foeLevelAt, inMirror, otherAi, prismAi, spawnMirror } from "./mirror.ts";
import { underAssault } from "./fiefs.ts";
import { shipStats } from "./ship.ts";
import type { Foe, GameState } from "./state.ts";
import { rockRadius, rocksNear } from "./world.ts";

export function seedFoes(s: GameState): void {
  for (const [x, y, t] of [
    [-360, 640, "raider"],
    [380, 600, "drone"],
    [60, 760, "drone"],
  ] as const) {
    s.foes.push(makeFoe(s, t, x, y, levelAt(Math.hypot(x, y)), false));
  }
}

/** Distance to the nearest station. */
export const stationDistance = (x: number, y: number): number =>
  Math.min(...STATIONS.map((st) => Math.hypot(x - st.at.x, y - st.at.y)));

/** Inside a station's safe zone, scaled: no roaming foe appears there. */
export const inSafeZone = (x: number, y: number, scale = 1): boolean =>
  STATIONS.some((st) => Math.hypot(x - st.at.x, y - st.at.y) < st.safe * scale);

/**
 * Share of the roaming budget a foe takes: a swarm drone counts for a quarter, a frigate for two, posts, broods
 * and escorts for nothing.
 */
const weight = (f: Foe): number =>
  f.boss || f.site >= 0 || f.type === "nest" || (f.type === "drone" && f.pack)
    ? 0
    : f.type === "swarm"
      ? 0.25
      : f.type === "frigate" || f.type === "bomber" || f.type === "double"
        ? 2
        : f.type === "lancer" || f.type === "shard"
          ? 0.5
          : 1;

/** Keeps a few roaming foes around the player, more in outer rings, none near a station. */
export function spawnFoes(s: GameState): void {
  const before = s.foes.length;
  spawnRoaming(s);
  // Now and then, a roaming elite carries a name, and better loot.
  const f = s.foes.slice(before).find((o) => o.elite && o.type !== "swarm");
  if (f && s.rng() < NAMED.chance) {
    const name = freeName(s, zoneIndexAt(Math.hypot(f.x, f.y)));
    if (name) nameFoe(s, f, name);
  }
}

function spawnRoaming(s: GameState): void {
  const pl = s.player;
  const d0 = Math.hypot(pl.x, pl.y);
  const zone = zoneIndexAt(d0);
  const target = inSafeZone(pl.x, pl.y, 0.8) ? 0 : 3 + zone * 2;
  if (s.foes.reduce((n, f) => n + weight(f), 0) >= target) return;
  const a = s.rng() * TAU;
  const r = WORLD.spawnMin + s.rng() * WORLD.spawnSpread;
  const x = pl.x + Math.cos(a) * r;
  const y = pl.y + Math.sin(a) * r;
  const d = Math.hypot(x, y);
  if (inSafeZone(x, y)) return;
  const lv = foeLevelAt(s.progress, x, y);
  const elite = s.rng() < WORLD.eliteChance * (1 + zoneIndexAt(d));
  const roll = s.rng();
  if (inMirror(s.progress, x, y)) {
    spawnMirror(s, x, y, lv, elite, roll);
    return;
  }
  if (zoneIndexAt(d) >= 4) {
    spawnAbyss(s, x, y, lv, elite, roll, spawnSquadron);
    return;
  }
  if (zoneIndexAt(d) >= 3) {
    spawnFrontier(s, x, y, lv, elite, roll);
    return;
  }
  if (zoneIndexAt(d) >= 2) {
    spawnNebula(s, x, y, lv, elite, roll);
    return;
  }
  if (zoneIndexAt(d) >= 1 && roll < 0.35) {
    spawnSwarm(s, x, y, lv, 4 + (lv >= 9 ? 1 : 0), elite);
    return;
  }
  const droneShare = zoneIndexAt(d) >= 1 ? 0.65 : 0.55;
  s.foes.push(makeFoe(s, roll < droneShare ? "drone" : "raider", x, y, lv, elite));
}

/** Nebula table: stalkers hunt in the ash, frigates patrol with their drones, swarms and raiders fill the rest. */
function spawnNebula(s: GameState, x: number, y: number, lv: number, elite: boolean, roll: number): void {
  const frigates = s.foes.filter((f) => f.type === "frigate").length;
  if (roll < 0.32) s.foes.push(makeFoe(s, "stalker", x, y, lv, elite));
  else if (roll < 0.46 && frigates === 0) {
    const f = makeFoe(s, "frigate", x, y, lv, elite);
    f.t2 = 2;
    s.foes.push(f);
  } else if (roll < 0.66) spawnSwarm(s, x, y, lv, 5, elite);
  else s.foes.push(makeFoe(s, roll < 0.86 ? "raider" : "drone", x, y, lv, elite));
}

/** A squadron of lancers in a vee around (x, y), sharing their aggro; the leader may be an elite. */
export function spawnSquadron(s: GameState, x: number, y: number, lv: number, count: number, elite = false): Foe[] {
  const out: Foe[] = [];
  const pack = s.nextId;
  for (let i = 0; i < count; i++) {
    const row = Math.ceil(i / 2);
    const side = i % 2 ? 1 : -1;
    const f = makeFoe(s, "lancer", x - row * 40, y + side * row * 34, lv, elite && i === 0);
    f.pack = pack;
    f.orbit = side > 0 ? 1 : -1;
    f.cd = 0.5 + i * 0.3;
    s.foes.push(f);
    out.push(f);
  }
  return out;
}

/** Frontier table: lancer squadrons, bombers with their wing, jammers, and Rust stragglers. */
function spawnFrontier(s: GameState, x: number, y: number, lv: number, elite: boolean, roll: number): void {
  const heavy = s.foes.filter((f) => f.type === "bomber" && !f.boss).length;
  if (roll < 0.36) spawnSquadron(s, x, y, lv, 3 + (lv >= 23 ? 1 : 0), elite);
  else if (roll < 0.52 && heavy === 0) {
    const b = makeFoe(s, "bomber", x, y, lv, elite);
    b.t2 = 1;
    s.foes.push(b);
  } else if (roll < 0.7) {
    s.foes.push(makeFoe(s, "jammer", x, y, lv, elite));
    spawnSquadron(s, x + 60, y + 60, lv, 2);
  } else if (roll < 0.85) s.foes.push(makeFoe(s, "stalker", x, y, lv, elite));
  else s.foes.push(makeFoe(s, "frigate", x, y, lv, elite));
}

/** A pack of swarm drones around (x, y); one of them may be an elite. */
export function spawnSwarm(s: GameState, x: number, y: number, lv: number, count: number, elite = false): Foe[] {
  const pack = s.nextId;
  const out: Foe[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const f = makeFoe(s, "swarm", x + Math.cos(a) * 36, y + Math.sin(a) * 36, lv, elite && i === 0);
    f.pack = pack;
    f.hx = x;
    f.hy = y;
    f.cd = 1 + s.rng() * 3;
    s.foes.push(f);
    out.push(f);
  }
  return out;
}

export function spawnBoss(s: GameState): void {
  const m = activeMission(s.progress);
  const pl = s.player;
  if (!m?.boss || pl.dead > 0 || s.foes.some((f) => f.boss)) return;
  const B = m.boss;
  if (Math.hypot(pl.x - B.at.x, pl.y - B.at.y) > B.trigger) return;
  const f = makeFoe(s, B.kind, B.at.x, B.at.y, B.level, B.elite);
  f.boss = true;
  f.name = B.name;
  f.affixes = [];
  f.hp = f.max = f.hp * B.hp;
  f.t2 = 6;
  f.cloaked = false;
  s.foes.push(f);
  s.events.push({ type: "bossSpawn", id: f.id });
}

const speedOf = (f: Foe): number => (hasAffix(f, "fast") ? AFFIXES.fast.speed : 1);
const cooldownOf = (f: Foe): number => (hasAffix(f, "fast") ? AFFIXES.fast.cooldown : 1);

function wander(s: GameState, f: Foe, dt: number): void {
  if (isStatic(f)) {
    f.vx = f.vy = 0;
    if (f.type === "nest") f.a += dt * 0.15;
    return;
  }
  if (f.type === "swarm") {
    // Idle swarms circle their home together.
    const ang = Math.atan2(f.y - f.hy, f.x - f.hx) + f.orbit * 0.9;
    const tx = f.hx + Math.cos(ang) * 50;
    const ty = f.hy + Math.sin(ang) * 50;
    f.vx += ((tx - f.x) * 1.5 - f.vx) * 2 * dt;
    f.vy += ((ty - f.y) * 1.5 - f.vy) * 2 * dt;
    f.a = Math.atan2(f.vy, f.vx);
    return;
  }
  if (f.boss) {
    f.vx += ((f.hx - f.x) * 0.3 - f.vx) * dt;
    f.vy += ((f.hy - f.y) * 0.3 - f.vy) * dt;
    f.a += dt * 0.2;
    return;
  }
  f.wander += (s.rng() - 0.5) * dt * 2;
  f.vx += (Math.cos(f.wander) * 30 - f.vx) * dt;
  f.vy += (Math.sin(f.wander) * 30 - f.vy) * dt;
  f.a = f.type === "drone" ? f.a + dt * 0.8 : f.a + clamp(angDiff(Math.atan2(f.vy, f.vx), f.a), -dt, dt);
}

/** Returns true when the drone rammed the player and must be removed. */
function droneAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): boolean {
  const sp = (FOES.drone.speed + f.lv * 2) * (f.elite ? 1.2 : 1) * speedOf(f);
  f.vx += ((dx / d) * sp - f.vx) * 1.6 * dt;
  f.vy += ((dy / d) * sp - f.vy) * 1.6 * dt;
  f.a += dt * 3;
  if (d < shipStats(s.progress).radius + 4 && s.player.dead <= 0) {
    hurtPlayer(s, FOES.drone.contact * foeDamage(f.lv) * (f.elite ? 2 : 1), "drone");
    s.events.push({ type: "explode", x: f.x, y: f.y, size: 1, kind: "drone" });
    return true;
  }
  return false;
}

function shoot(s: GameState, f: Foe, a: number, speed: number, dmg: number, life = 2.4, from = 22): void {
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

function raiderAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const R = FOES.raider;
  const rad = (d - R.keep) / d;
  const sp = speedOf(f);
  f.vx += ((dx * rad * 1.1 + (-dy / d) * f.orbit * 60) * sp - f.vx) * 1.2 * dt;
  f.vy += ((dy * rad * 1.1 + (dx / d) * f.orbit * 60) * sp - f.vy) * 1.2 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -2.2 * dt, 2.2 * dt);
  f.cd -= dt;
  if (f.cd > 0 || d > R.fireRange || s.player.dead > 0 || Math.abs(angDiff(aim, f.a)) > 0.3) return;
  f.cd = ((f.boss ? 1.8 : 2.6) + s.rng() * 1.2) * cooldownOf(f);
  const spread = f.elite ? [-0.12, 0, 0.12] : [0];
  for (const o of spread) shoot(s, f, f.a + o, R.boltSpeed, R.bolt * foeDamage(f.lv));
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
}

/** Swarm drone: circles the player, then dives through it in turns and comes back around. */
function swarmAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const S = FOES.swarm;
  const sp = speedOf(f) * (f.elite ? 1.15 : 1);
  const pl = s.player;
  f.cd -= dt;
  if (f.mode === 0) {
    const ang = Math.atan2(-dy, -dx) + f.orbit * 0.7;
    const ring = S.ring + Math.sin(s.time * 1.7 + f.wander) * 24;
    const tx = pl.x + Math.cos(ang) * ring;
    const ty = pl.y + Math.sin(ang) * ring;
    const ex = tx - f.x;
    const ey = ty - f.y;
    const ed = Math.hypot(ex, ey) || 1;
    const want = Math.min(S.speed * sp, ed * 3);
    f.vx += ((ex / ed) * want - f.vx) * 3 * dt;
    f.vy += ((ey / ed) * want - f.vy) * 3 * dt;
    if (f.cd <= 0 && d < 280 && pl.dead <= 0) {
      f.mode = 1;
      f.cd = 1.2;
    }
  } else {
    f.vx += ((dx / d) * S.dive * sp - f.vx) * 5 * dt;
    f.vy += ((dy / d) * S.dive * sp - f.vy) * 5 * dt;
    if (d < shipStats(s.progress).radius + 2 && pl.dead <= 0) {
      hurtPlayer(s, S.contact * foeDamage(f.lv) * (f.elite ? 2 : 1), "swarm");
      f.mode = 0;
      f.cd = (2.6 + s.rng() * 2) * cooldownOf(f);
      f.vx = (-dx / d) * 160;
      f.vy = (-dy / d) * 160;
      f.orbit = f.orbit === 1 ? -1 : 1;
    } else if (f.cd <= 0) {
      f.mode = 0;
      f.cd = (2 + s.rng() * 2) * cooldownOf(f);
    }
  }
  f.a = Math.atan2(f.vy, f.vx);
}

/** Abandoned turret: turns slowly towards the player and fires pairs of heavy bolts. */
function turretAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const T = FOES.turret;
  f.vx = f.vy = 0;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -1.3 * dt, 1.3 * dt);
  f.cd -= dt;
  if (f.cd > 0 || d > T.fireRange || s.player.dead > 0 || Math.abs(angDiff(aim, f.a)) > 0.12) return;
  f.cd = T.cooldown + s.rng() * 0.8;
  const px = -Math.sin(f.a) * 6;
  const py = Math.cos(f.a) * 6;
  for (const side of [-1, 1]) {
    s.bolts.push({
      x: f.x + Math.cos(f.a) * 30 + px * side,
      y: f.y + Math.sin(f.a) * 30 + py * side,
      vx: Math.cos(f.a) * T.boltSpeed,
      vy: Math.sin(f.a) * T.boltSpeed,
      life: 2.6,
      dmg: T.bolt * foeDamage(f.lv),
      hostile: true,
      src: "turret",
    });
  }
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
}

const broodOf = (s: GameState, f: Foe): number => s.foes.reduce((n, o) => n + (o.pack === f.id ? 1 : 0), 0);

function hatch(s: GameState, f: Foe, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = s.rng() * TAU;
    const r = foeRadius(f) + 8;
    const c = makeFoe(s, "swarm", f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, Math.max(1, f.lv - 1), false);
    c.pack = f.id;
    c.aggro = true;
    c.hx = f.x;
    c.hy = f.y;
    c.vx = Math.cos(a) * 120;
    c.vy = Math.sin(a) * 120;
    c.cd = 1.5 + s.rng() * 2;
    s.foes.push(c);
  }
  s.events.push({ type: "brood", x: f.x, y: f.y });
}

/** Nest: breeds swarm drones while the player is near, up to its brood size. */
function nestAi(s: GameState, f: Foe, d: number, dt: number): void {
  const N = FOES.nest;
  f.vx = f.vy = 0;
  f.a += dt * 0.25;
  f.cd -= dt;
  if (f.cd > 0 || d > N.aggro + 150 || s.player.dead > 0) return;
  f.cd = N.spawnEvery;
  if (broodOf(s, f) < N.brood) hatch(s, f, 1);
}

/**
 * Queen of the swarm. Phase 0: fans of bolts. Phase 1 (under 60 %): also breeds. Phase 2 (under 30 %): faster,
 * and rings of bolts. Leashed to her lair.
 */
function queenAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const Q = FOES.queen;
  const ratio = f.hp / f.max;
  const phase = ratio > 0.6 ? 0 : ratio > 0.3 ? 1 : 2;
  if (phase > f.mode) {
    f.mode = phase;
    f.t2 = 1;
    s.events.push({ type: "bossPhase", id: f.id, phase });
    s.events.push({
      type: "toast",
      text: phase === 1 ? "La Reine appelle l'essaim !" : "La Reine s'enrage !",
    });
  }
  const sp = phase === 2 ? 1.5 : 1;
  const rad = (d - Q.keep) / d;
  let tx = (dx * rad * 0.8 + (-dy / d) * f.orbit * 45) * sp;
  let ty = (dy * rad * 0.8 + (dx / d) * f.orbit * 45) * sp;
  const hd = Math.hypot(f.x - f.hx, f.y - f.hy);
  if (hd > Q.leash) {
    tx += ((f.hx - f.x) / hd) * 80;
    ty += ((f.hy - f.y) / hd) * 80;
  }
  f.vx += (tx - f.vx) * 0.8 * dt;
  f.vy += (ty - f.vy) * 0.8 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -1.1 * dt, 1.1 * dt);
  if (s.player.dead > 0) return;
  const dmg = Q.bolt * foeDamage(f.lv);
  f.cd -= dt;
  if (f.cd <= 0 && d < 560) {
    f.cd = phase === 2 ? 2.2 : 2.8;
    for (let i = -2; i <= 2; i++) shoot(s, f, f.a + i * 0.16, Q.boltSpeed, dmg, 3, 46);
    s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
  }
  f.t2 -= dt;
  if (f.t2 <= 0) {
    if (phase === 2) {
      f.t2 = 3.8;
      for (let i = 0; i < 14; i++) shoot(s, f, f.a + (i / 14) * TAU, Q.boltSpeed * 0.85, dmg, 3.2, 40);
      s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
    } else if (phase === 1) {
      f.t2 = 7;
      const n = Math.min(3, 6 - broodOf(s, f));
      if (n > 0) hatch(s, f, n);
    } else f.t2 = 6;
  }
}

/** Moves a foe towards a point at up to `speed`, with some inertia. */
function seek(f: Foe, tx: number, ty: number, speed: number, grip: number, dt: number): void {
  const ex = tx - f.x;
  const ey = ty - f.y;
  const ed = Math.hypot(ex, ey) || 1;
  const want = Math.min(speed, ed * 3);
  f.vx += ((ex / ed) * want - f.vx) * grip * dt;
  f.vy += ((ey / ed) * want - f.vy) * grip * dt;
}

/** Shows or hides a cloaking foe, and tells the presentation layer. */
function setCloak(s: GameState, f: Foe, on: boolean): void {
  if (f.cloaked === on) return;
  f.cloaked = on;
  s.events.push({ type: "cloak", id: f.id, on });
}

/**
 * Stalker: cloaked, it circles in to strike range, shows itself for a short burst, then breaks away and cloaks
 * again. Damage, or the player coming very close, reveals it.
 */
function stalkerAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const S = FOES.stalker;
  const pl = s.player;
  const sp = speedOf(f) * (f.elite ? 1.15 : 1);
  f.cd -= dt;
  if (f.mode === 0) {
    const ang = Math.atan2(-dy, -dx) + f.orbit * 0.6;
    seek(f, pl.x + Math.cos(ang) * S.strike, pl.y + Math.sin(ang) * S.strike, S.speed * sp, 2.5, dt);
    f.a = Math.atan2(f.vy, f.vx);
    if (f.cd <= 0 && d < S.strike + 70 && pl.dead <= 0) {
      f.mode = 1;
      f.t2 = S.reveal;
      f.shots = S.burst * (f.elite ? 2 : 1);
      f.cd = 0.45;
    }
  } else {
    f.vx *= Math.exp(-2.5 * dt);
    f.vy *= Math.exp(-2.5 * dt);
    const aim = Math.atan2(dy, dx);
    f.a += clamp(angDiff(aim, f.a), -4 * dt, 4 * dt);
    f.t2 -= dt;
    if (f.cd <= 0 && f.shots > 0 && pl.dead <= 0) {
      f.shots--;
      f.cd = S.gap;
      shoot(s, f, f.a + (s.rng() - 0.5) * 0.06, S.boltSpeed, S.bolt * foeDamage(f.lv), 1.6, 18);
      s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
    }
    if (f.t2 <= 0) {
      f.mode = 0;
      f.cd = S.cooldown * cooldownOf(f);
      f.orbit = f.orbit === 1 ? -1 : 1;
    }
  }
}

const escortOf = (s: GameState, f: Foe): number =>
  s.foes.reduce((n, o) => n + (o.pack === f.id && o.type === "drone" ? 1 : 0), 0);

/** Rust frigate: holds its broadside at range, fires fans of bolts and launches drones. */
function frigateAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const F = FOES.frigate;
  const sp = speedOf(f);
  const rad = (d - F.keep) / d;
  f.vx += ((dx * rad * 0.5 + (-dy / d) * f.orbit * 35) * sp - f.vx) * 0.6 * dt;
  f.vy += ((dy * rad * 0.5 + (dx / d) * f.orbit * 35) * sp - f.vy) * 0.6 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim + (Math.PI / 2) * f.orbit, f.a), -0.5 * dt, 0.5 * dt);
  if (s.player.dead > 0) return;
  f.cd -= dt;
  if (f.cd <= 0 && d < F.keep + 170) {
    f.cd = (F.cooldown + s.rng() * 0.8) * cooldownOf(f);
    const n = f.elite ? 7 : 5;
    for (let i = 0; i < n; i++)
      shoot(s, f, aim + (i - (n - 1) / 2) * 0.13, F.boltSpeed, F.bolt * foeDamage(f.lv), 2.6, 30);
    s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
  }
  f.t2 -= dt;
  if (f.t2 <= 0) {
    f.t2 = F.launch;
    if (escortOf(s, f) < F.escort) {
      const a = f.a + Math.PI;
      const c = makeFoe(s, "drone", f.x + Math.cos(a) * 40, f.y + Math.sin(a) * 40, Math.max(1, f.lv - 1), false);
      c.pack = f.id;
      c.aggro = true;
      c.vx = Math.cos(a) * 90;
      c.vy = Math.sin(a) * 90;
      s.foes.push(c);
      s.events.push({ type: "brood", x: f.x, y: f.y });
    }
  }
}

/** Shield pylon of the Forge: static, lobs slow heavy orbs. */
function pylonAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const P = FOES.pylon;
  f.vx = f.vy = 0;
  f.a += dt * 0.6;
  f.cd -= dt;
  if (f.cd > 0 || d > P.fireRange || s.player.dead > 0) return;
  f.cd = P.cooldown + s.rng() * 0.6;
  const aim = Math.atan2(dy, dx);
  for (const o of [-0.09, 0.09]) shoot(s, f, aim + o, P.boltSpeed, P.bolt * foeDamage(f.lv), 3.2, 30);
  s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
}

const guardsOf = (s: GameState, f: Foe): number =>
  s.foes.reduce((n, o) => n + (o.pack === f.id && o.type === "stalker" ? 1 : 0), 0);

/**
 * Varek, chief of the Rust. Phase 0: fans of bolts and a heavy slug. Phase 1 (under 60 %): cloaks in turns,
 * calls stalkers, and comes out of hiding with a ring. Phase 2 (under 30 %): faster, spirals of bolts. Leashed
 * to the Forge.
 */
function varekAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const V = FOES.varek;
  const pl = s.player;
  const ratio = f.hp / f.max;
  const phase = ratio > 0.6 ? 0 : ratio > 0.3 ? 1 : 2;
  if (phase > f.mode) {
    f.mode = phase;
    f.t2 = 1;
    f.shots = 0;
    setCloak(s, f, false);
    s.events.push({ type: "bossPhase", id: f.id, phase });
    s.events.push({
      type: "toast",
      text: phase === 1 ? "Varek se fond dans la cendre !" : "Varek pousse la Forge à fond !",
    });
  }
  const sp = (phase === 2 ? 1.4 : 1) * (f.cloaked ? 2.2 : 1);
  const rad = (d - V.keep) / d;
  let tx = (dx * rad * 0.8 + (-dy / d) * f.orbit * 55) * sp;
  let ty = (dy * rad * 0.8 + (dx / d) * f.orbit * 55) * sp;
  const hd = Math.hypot(f.x - f.hx, f.y - f.hy);
  if (hd > V.leash) {
    tx += ((f.hx - f.x) / hd) * 90;
    ty += ((f.hy - f.y) / hd) * 90;
  }
  f.vx += (tx - f.vx) * 0.9 * dt;
  f.vy += (ty - f.vy) * 0.9 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -1.2 * dt, 1.2 * dt);
  if (pl.dead > 0) return;
  const dmg = V.bolt * foeDamage(f.lv);
  f.cd -= dt;
  f.t2 -= dt;
  if (!f.cloaked && f.cd <= 0 && d < 600) {
    f.cd = phase === 2 ? 2.4 : 2.7;
    for (let i = -3; i <= 3; i++) shoot(s, f, f.a + i * 0.12, V.boltSpeed, dmg, 3, 46);
    s.events.push({ type: "foeFire", x: f.x, y: f.y, a: f.a });
  }
  if (phase === 0 && f.t2 <= 0) {
    f.t2 = 5;
    s.bolts.push({
      x: f.x + Math.cos(f.a) * 50,
      y: f.y + Math.sin(f.a) * 50,
      vx: Math.cos(aim) * V.boltSpeed * 0.6,
      vy: Math.sin(aim) * V.boltSpeed * 0.6,
      life: 4,
      dmg: dmg * 3,
      hostile: true,
      src: "varek",
    });
    s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
  } else if (phase === 1 && f.t2 <= 0) {
    if (f.cloaked) {
      f.t2 = 5;
      setCloak(s, f, false);
      for (let i = 0; i < 16; i++) shoot(s, f, (i / 16) * TAU, V.boltSpeed * 0.8, dmg, 3.2, 40);
      s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
    } else {
      f.t2 = 3.5;
      setCloak(s, f, true);
      f.orbit = f.orbit === 1 ? -1 : 1;
      const n = Math.min(2, 3 - guardsOf(s, f));
      for (let i = 0; i < n; i++) {
        const a = s.rng() * TAU;
        const c = makeFoe(s, "stalker", f.x + Math.cos(a) * 60, f.y + Math.sin(a) * 60, Math.max(1, f.lv - 2), false);
        c.pack = f.id;
        c.aggro = true;
        c.cd = 1 + s.rng() * 2;
        s.foes.push(c);
      }
    }
  } else if (phase === 2) {
    // Spiral: 2.6 s of fire, two bolts every 0.1 s, then 1.8 s of rest. `shots` is 1 while firing.
    if (f.t2 <= 0) {
      f.shots = f.shots > 0 ? 0 : 1;
      f.t2 = f.shots > 0 ? 2.6 : 1.8;
    } else if (f.shots > 0 && Math.floor((f.t2 + dt) / 0.1) !== Math.floor(f.t2 / 0.1)) {
      f.wander += 0.42;
      for (const o of [0, Math.PI]) shoot(s, f, f.wander + o, V.boltSpeed * 0.75, dmg, 3, 40);
      if (Math.floor(f.t2 / 0.1) % 9 === 0) s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
    }
  }
}

/** Black Fleet lancer: runs in on the player firing pairs, overshoots to `pass` u, loops back for the next run. */
function lancerAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const L = FOES.lancer;
  const pl = s.player;
  const sp = speedOf(f) * (f.elite ? 1.1 : 1);
  f.cd -= dt;
  if (f.mode === 0) {
    // Attack run: aim a little to the side of the player, to fly past it.
    const side = Math.atan2(dy, dx) + f.orbit * 0.25;
    seek(f, pl.x - Math.cos(side) * 40 * f.orbit, pl.y - Math.sin(side) * 40 * f.orbit, L.speed * sp, 2.2, dt);
    const aim = Math.atan2(dy, dx);
    if (f.cd <= 0 && d < 330 && pl.dead <= 0 && Math.abs(angDiff(aim, Math.atan2(f.vy, f.vx))) < 0.5) {
      f.cd = L.cooldown * cooldownOf(f);
      for (const o of [-0.05, 0.05]) shoot(s, f, aim + o, L.boltSpeed, L.bolt * foeDamage(f.lv), 1.6, 18);
      s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
    }
    if (d < 90) {
      f.mode = 1;
      f.t2 = 1.6;
    }
  } else {
    // Breakaway: keep going, then swing back once far enough.
    const v = Math.hypot(f.vx, f.vy) || 1;
    seek(f, f.x + (f.vx / v) * 200, f.y + (f.vy / v) * 200, L.speed * sp * 1.1, 1.4, dt);
    f.t2 -= dt;
    if (f.t2 <= 0 || d > L.pass) {
      f.mode = 0;
      f.orbit = f.orbit === 1 ? -1 : 1;
    }
  }
  f.a = Math.atan2(f.vy, f.vx);
}

/** Torpedo: a slow, heavy bolt that turns toward the player. */
function torpedo(s: GameState, f: Foe, a: number, dmg: number, from: number): void {
  const B = FOES.bomber;
  s.bolts.push({
    x: f.x + Math.cos(a) * from,
    y: f.y + Math.sin(a) * from,
    vx: Math.cos(a) * B.torpedoSpeed,
    vy: Math.sin(a) * B.torpedoSpeed,
    life: 6,
    dmg,
    hostile: true,
    src: f.type,
    homing: B.turn,
  });
  s.events.push({ type: "torpedo", x: f.x, y: f.y });
}

const wingOf = (s: GameState, f: Foe): number =>
  s.foes.reduce((n, o) => n + (o.pack === f.id && o.type === "lancer" ? 1 : 0), 0);

/** Black Fleet bomber: holds at range, launches a homing torpedo, sends lancers out when its wing is short. */
function bomberAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const B = FOES.bomber;
  const sp = speedOf(f);
  const rad = (d - B.keep) / d;
  f.vx += ((dx * rad * 0.5 + (-dy / d) * f.orbit * 30) * sp - f.vx) * 0.6 * dt;
  f.vy += ((dy * rad * 0.5 + (dx / d) * f.orbit * 30) * sp - f.vy) * 0.6 * dt;
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim, f.a), -0.7 * dt, 0.7 * dt);
  if (s.player.dead > 0) return;
  f.cd -= dt;
  if (f.cd <= 0 && d < B.keep + 260) {
    f.cd = (B.cooldown + s.rng()) * cooldownOf(f);
    const dmg = B.torpedo * foeDamage(f.lv);
    if (f.elite) for (const o of [-0.35, 0.35]) torpedo(s, f, f.a + o, dmg, 40);
    else torpedo(s, f, f.a, dmg, 40);
  }
  f.t2 -= dt;
  if (f.t2 <= 0) {
    f.t2 = 9;
    if (wingOf(s, f) < B.escort) {
      const c = makeFoe(s, "lancer", f.x - Math.cos(f.a) * 50, f.y - Math.sin(f.a) * 50, Math.max(1, f.lv - 1), false);
      c.pack = f.id;
      c.aggro = true;
      s.foes.push(c);
      s.events.push({ type: "brood", x: f.x, y: f.y });
    }
  }
}

/** Jammer: keeps away from the player; its pulse drains the afterburner of a ship close by. */
function jammerAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const J = FOES.jammer;
  const pl = s.player;
  const rad = (d - J.keep) / d;
  const sp = speedOf(f);
  f.vx += ((dx * rad * 0.9 + (-dy / d) * f.orbit * 70) * sp - f.vx) * 1.1 * dt;
  f.vy += ((dy * rad * 0.9 + (dx / d) * f.orbit * 70) * sp - f.vy) * 1.1 * dt;
  const v = Math.hypot(f.vx, f.vy);
  if (v > J.speed * sp) {
    f.vx *= (J.speed * sp) / v;
    f.vy *= (J.speed * sp) / v;
  }
  f.a += dt * 1.4;
  f.cd -= dt;
  if (f.cd > 0 || pl.dead > 0) return;
  f.cd = J.pulse * cooldownOf(f);
  s.events.push({ type: "pulse", x: f.x, y: f.y, r: J.pulseRange });
  if (d < J.pulseRange && pl.energy > 0) {
    pl.energy = Math.max(0, pl.energy - J.drain);
    if (pl.energy <= 0) pl.drained = true;
    s.events.push({ type: "toast", text: "Impulsion de brouillage : boost vidé" });
  }
}

/** Mine: hidden until close; arms when the ship comes within reach, then blows up after its fuse. */
function mineAi(s: GameState, f: Foe, d: number, dt: number): boolean {
  const M = FOES.mine;
  f.vx = f.vy = 0;
  f.a += dt * 0.8;
  if (f.mode === 0) {
    if (d < M.trigger && s.player.dead <= 0) {
      f.mode = 1;
      f.t2 = M.fuse;
      s.events.push({ type: "mineArm", id: f.id });
    }
    return false;
  }
  f.t2 -= dt;
  if (f.t2 > 0) return false;
  s.events.push({ type: "explode", x: f.x, y: f.y, size: 2, kind: "foe" });
  if (d < M.blast) hurtPlayer(s, M.damage * foeDamage(f.lv) * (1 - (d / M.blast) * 0.5), "mine");
  return true;
}

const generatorsOf = (s: GameState, f: Foe): number =>
  s.foes.reduce((n, o) => n + (o.pack === f.id && o.type === "jammer" ? 1 : 0), 0);

/**
 * Cruiser « Hurlant ». Phase 0: broadsides on both sides and a torpedo. Phase 1 (under 65 %): shields fed by two
 * jammers (damage ×0.2 while one lives), lancers launched, new jammers 20 s after the last one falls. Phase 2
 * (under 30 %): rings of bolts and a ram. Leashed to its anchorage.
 */
function hurlantAi(s: GameState, f: Foe, dx: number, dy: number, d: number, dt: number): void {
  const H = FOES.hurlant;
  const pl = s.player;
  const ratio = f.hp / f.max;
  const phase = ratio > 0.65 ? 0 : ratio > 0.3 ? 1 : 2;
  if (phase > f.mode) {
    f.mode = phase;
    f.t2 = phase === 1 ? 0 : 2;
    s.events.push({ type: "bossPhase", id: f.id, phase });
    s.events.push({
      type: "toast",
      text:
        phase === 1
          ? "Le Hurlant lève ses boucliers : détruisez ses brouilleurs !"
          : "Le Hurlant hurle : il fonce sur vous !",
    });
  }
  const dmg = H.bolt * foeDamage(f.lv);
  const charging = f.shots > 0;
  if (charging) {
    // Ram: straight at where the player was, for a moment.
    f.t2 -= dt;
    const v = Math.hypot(f.vx, f.vy) || 1;
    f.vx += ((f.vx / v) * H.ram - f.vx) * 2 * dt;
    f.vy += ((f.vy / v) * H.ram - f.vy) * 2 * dt;
    if (d < H.radius + 24 && pl.dead <= 0 && f.calm > 0.1) {
      hurtPlayer(s, dmg * 4, "hurlant");
      f.shots = 0;
      f.t2 = 3;
    }
    if (f.t2 <= 0) {
      f.shots = 0;
      f.t2 = 3;
    }
    f.a = Math.atan2(f.vy, f.vx);
    return;
  }
  const rad = (d - H.keep) / d;
  let tx = (dx * rad * 0.5 + (-dy / d) * f.orbit * 40) * (phase === 2 ? 1.3 : 1);
  let ty = (dy * rad * 0.5 + (dx / d) * f.orbit * 40) * (phase === 2 ? 1.3 : 1);
  const hd = Math.hypot(f.x - f.hx, f.y - f.hy);
  if (hd > H.leash) {
    tx += ((f.hx - f.x) / hd) * 80;
    ty += ((f.hy - f.y) / hd) * 80;
  }
  f.vx += (tx - f.vx) * 0.6 * dt;
  f.vy += (ty - f.vy) * 0.6 * dt;
  // Broadside to the player.
  const aim = Math.atan2(dy, dx);
  f.a += clamp(angDiff(aim + (Math.PI / 2) * f.orbit, f.a), -0.45 * dt, 0.45 * dt);
  if (pl.dead > 0) return;
  f.cd -= dt;
  f.t2 -= dt;
  if (f.cd <= 0 && d < 700) {
    f.cd = phase === 2 ? 2.4 : 3;
    // Two rows of guns, one per side, each firing along its own normal with a little spread toward the player.
    for (const side of [-1, 1]) {
      const n = f.a + (side * Math.PI) / 2;
      for (let i = 0; i < 6; i++) {
        const along = (i - 2.5) * 26;
        s.bolts.push({
          x: f.x + Math.cos(f.a) * along + Math.cos(n) * 40,
          y: f.y + Math.sin(f.a) * along + Math.sin(n) * 40,
          vx: Math.cos(n + (i - 2.5) * 0.04) * H.boltSpeed,
          vy: Math.sin(n + (i - 2.5) * 0.04) * H.boltSpeed,
          life: 3,
          dmg,
          hostile: true,
          src: "hurlant",
        });
      }
    }
    s.events.push({ type: "foeFire", x: f.x, y: f.y, a: aim });
  }
  if (phase === 0 && f.t2 <= 0) {
    f.t2 = 6;
    torpedo(s, f, aim, dmg * 3, 80);
  } else if (phase === 1 && f.t2 <= 0) {
    if (generatorsOf(s, f) === 0) {
      f.t2 = 20;
      for (const o of [-1, 1]) {
        const a = f.a + (o * Math.PI) / 2;
        const j = makeFoe(s, "jammer", f.x + Math.cos(a) * 140, f.y + Math.sin(a) * 140, Math.max(1, f.lv - 2), false);
        j.pack = f.id;
        j.aggro = true;
        s.foes.push(j);
      }
      for (let i = 0; i < 2; i++) {
        const l = makeFoe(
          s,
          "lancer",
          f.x - Math.cos(f.a) * 90,
          f.y - Math.sin(f.a) * 90,
          Math.max(1, f.lv - 2),
          false,
        );
        l.pack = f.id;
        l.aggro = true;
        l.orbit = i ? 1 : -1;
        s.foes.push(l);
      }
      s.events.push({ type: "brood", x: f.x, y: f.y });
    } else f.t2 = 1;
  } else if (phase === 2 && f.t2 <= 0) {
    f.t2 = 5.5;
    for (let i = 0; i < 20; i++) shoot(s, f, (i / 20) * TAU, H.boltSpeed * 0.75, dmg, 3.4, 60);
    s.events.push({ type: "bossPhase", id: f.id, phase: 3 });
    // Then the ram, toward the player.
    f.shots = 1;
    f.t2 = 1.6;
    f.vx = Math.cos(aim) * H.ram * 0.6;
    f.vy = Math.sin(aim) * H.ram * 0.6;
  }
}

export function stepFoes(s: GameState, dt: number): void {
  const pl = s.player;
  const hidden = pl.dead > 0 || pl.docked;
  for (let i = s.foes.length - 1; i >= 0; i--) {
    const f = s.foes[i];
    const dx = pl.x - f.x;
    const dy = pl.y - f.y;
    const d = Math.hypot(dx, dy) || 1;
    f.hitT = Math.max(0, f.hitT - dt);
    f.calm += dt;
    if (f.decoy && !s.foes.some((o) => o.id === f.pack)) {
      s.foes.splice(i, 1);
      continue;
    }
    if (f.site < 0 && !f.boss && !f.incident && !f.rover && (d > WORLD.despawn || (hidden && d > 900))) {
      s.foes.splice(i, 1);
      continue;
    }
    if ((f.boss || f.rover) && d > 3200) {
      // A boss left behind goes back to its lair and will rise again, whole.
      s.foes.splice(i, 1);
      continue;
    }
    if (hasAffix(f, "regen") && f.calm > AFFIXES.regen.delay)
      f.hp = Math.min(f.max, f.hp + f.max * AFFIXES.regen.rate * dt);
    if (!f.aggro && !hidden && d < FOES[f.type].aggro * (s.inAsh ? ASH.aggro : 1)) {
      f.aggro = true;
      s.events.push({ type: "aggro", id: f.id });
      if (f.pack)
        for (const o of s.foes)
          if (o.pack === f.pack && (o.type === "swarm" || o.type === "lancer" || o.type === "shard")) o.aggro = true;
    }
    if (f.type === "mine") {
      if (mineAi(s, f, d, dt)) {
        s.foes.splice(i, 1);
        continue;
      }
    } else if (!f.aggro || hidden) wander(s, f, dt);
    else if (f.type === "drone") {
      if (droneAi(s, f, dx, dy, d, dt)) {
        s.foes.splice(i, 1);
        continue;
      }
    } else if (f.type === "raider") raiderAi(s, f, dx, dy, d, dt);
    else if (f.type === "swarm") swarmAi(s, f, dx, dy, d, dt);
    else if (f.type === "turret") turretAi(s, f, dx, dy, d, dt);
    else if (f.type === "nest") nestAi(s, f, d, dt);
    else if (f.type === "stalker") stalkerAi(s, f, dx, dy, d, dt);
    else if (f.type === "frigate") frigateAi(s, f, dx, dy, d, dt);
    else if (f.type === "pylon") pylonAi(s, f, dx, dy, d, dt);
    else if (f.type === "varek") varekAi(s, f, dx, dy, d, dt);
    else if (f.type === "lancer") lancerAi(s, f, dx, dy, d, dt);
    else if (f.type === "bomber") bomberAi(s, f, dx, dy, d, dt);
    else if (f.type === "jammer") jammerAi(s, f, dx, dy, d, dt);
    else if (f.type === "hurlant") hurlantAi(s, f, dx, dy, d, dt);
    else if (f.type === "shard") shardAi(s, f, dx, dy, d, dt);
    else if (f.type === "wraith") wraithAi(s, f, dx, dy, d, dt);
    else if (f.type === "sentinel") sentinelAi(s, f, dx, dy, d, dt);
    else if (f.type === "watcher") watcherAi(s, f, dx, dy, d, dt);
    else if (f.type === "double") doubleAi(s, f, dx, dy, d, dt);
    else if (f.type === "prism") prismAi(s, f, dx, dy, d, dt);
    else if (f.type === "other") otherAi(s, f, dx, dy, d, dt);
    else queenAi(s, f, dx, dy, d, dt);
    if (f.type === "stalker")
      setCloak(s, f, !(f.aggro && f.mode === 1) && f.calm > 1.2 && (d > FOES.stalker.seen || hidden));
    if (f.type === "mine") setCloak(s, f, f.mode === 0 && f.calm > 1.2 && (d > FOES.mine.seen || hidden));
    if (isStatic(f)) continue;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.type === "queen" || f.type === "varek" || f.type === "hurlant" || f.type === "watcher" || f.type === "other")
      continue;
    const m0 = f.type === "swarm" ? 8 : 14;
    rocksNear(s.grid, s.rocks, f.x, f.y, m0, (r) => {
      const ex = f.x - r.x;
      const ey = f.y - r.y;
      const ed = Math.hypot(ex, ey);
      const mm = rockRadius(r) + m0;
      if (ed < mm && ed > 0) {
        f.x = r.x + (ex / ed) * mm;
        f.y = r.y + (ey / ed) * mm;
      }
    });
  }
}

/** Station turrets clear hostiles that come too close: stations are safe harbours. */
export function stationDefense(s: GameState, dt: number): void {
  for (let i = s.foes.length - 1; i >= 0; i--) {
    const f = s.foes[i];
    const st = STATIONS.find((x) => Math.hypot(f.x - x.at.x, f.y - x.at.y) < x.guard);
    // The guns of L'Envers sleep with the rest of the city, until it has been held.
    if (st?.id === "envers" && !missionDone(s.progress, "6.5")) continue;
    if (!st || f.boss || (st.fief && (!s.progress.known[st.fief] || underAssault(s, st.fief)))) continue;
    f.hp -= f.max * 0.9 * dt;
    if (s.rng() < dt * 6) s.events.push({ type: "stationFire", x1: st.at.x, y1: st.at.y, x2: f.x, y2: f.y });
    if (f.hp <= 0) {
      s.events.push({ type: "explode", x: f.x, y: f.y, size: 1, kind: "foe" });
      s.foes.splice(i, 1);
    }
  }
}
