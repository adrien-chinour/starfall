import { damageBoost } from "./industry.ts";
import { angDiff, clamp, type Vec } from "../core/math.ts";
import { GRADES, ZONE_GRADES } from "../data/grades.ts";
import { DESTINATIONS, stationDef, type DestId, type StationId } from "../data/quest.ts";
import { ASH, BOOST, COMBAT, FOES, JUMP, PLAYER } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import { visible } from "./combat.ts";
import { collideMoored, detour } from "./moored.ts";
import { contractDock } from "./contracts.ts";
import { activeMission, missionDone, questEvent } from "./progress.ts";
import { shipStats, type ShipStats } from "./ship.ts";
import type { GameState, OrderType, Progress } from "./state.ts";
import { cloudAt, rockRadius, rocksNear } from "./world.ts";

/** Closest distance at which the side turrets converge, u: nearer, they would fire across the bow. */
const CONVERGE_MIN = 90;

export const destination = (id: DestId) => DESTINATIONS.find((d) => d.id === id) ?? DESTINATIONS[0];

/** Outer limit of free flight for the pilot's level: the next ring opens with its grade. */
/**
 * How far the pilot may fly: the debris field opens with the Lieutenant grade, the nebula with Commandant, the
 * Frontier once Varek is down (chapter 3 done).
 */
export function flightLimit(p: Progress): { radius: number; text: string } {
  const level = p.level;
  const lieutenant = GRADES[ZONE_GRADES[1]];
  const commandant = GRADES[ZONE_GRADES[2]];
  if (level < lieutenant.level)
    return {
      radius: ZONES[0].outer - 40,
      text: `${ZONES[1].name} : grade ${lieutenant.name} requis (niv. ${lieutenant.level})`,
    };
  if (level < commandant.level)
    return {
      radius: ZONES[1].outer - 40,
      text: `${ZONES[2].name} : grade ${commandant.name} requis (niv. ${commandant.level})`,
    };
  if (!missionDone(p, "3.6"))
    return { radius: ZONES[2].outer - 40, text: `${ZONES[3].name} : abattre Varek d'abord (mission 3.6)` };
  if (!missionDone(p, "4.7"))
    return { radius: ZONES[3].outer - 40, text: `${ZONES[4].name} : abattre le Hurlant d'abord (mission 4.7)` };
  return { radius: ZONES[4].outer - 40, text: "Bord du système : au-delà, plus rien ne répond" };
}

/** Radar range of the ship, shortened inside an ash cloud. */
export const lockRange = (s: GameState, st: ShipStats = shipStats(s.progress)): number =>
  st.lockRange * (s.inAsh ? ASH.lock : 1) * (s.jammed ? FOES.jammer.lock : 1);

export function setOrder(s: GameState, type: OrderType, target: number): void {
  const f = s.foes.find((x) => x.id === target);
  if (!f) return;
  const pl = s.player;
  const keepDir = s.order?.target === target ? s.order.dir : null;
  const cross = (f.x - pl.x) * pl.vy - (f.y - pl.y) * pl.vx;
  s.order = { type, target, dir: keepDir ?? (cross > 0 ? 1 : -1) };
  s.dest = null;
  s.dockOnArrival = null;
  s.salvage = null;
}

/** Turns the standing tactical order into a destination for this step. */
function orderDest(s: GameState): void {
  if (!s.order) return;
  const o = s.order;
  const f = s.foes.find((x) => x.id === o.target);
  if (!f) {
    s.order = null;
    s.dest = null;
    return;
  }
  const pl = s.player;
  const dx = pl.x - f.x;
  const dy = pl.y - f.y;
  const d = Math.hypot(dx, dy) || 1;
  if (o.type === "orbit") {
    const a = Math.atan2(dy, dx) + 0.9 * o.dir;
    s.dest = { x: f.x + Math.cos(a) * PLAYER.orbitRange, y: f.y + Math.sin(a) * PLAYER.orbitRange };
  } else if (o.type === "approach") s.dest = { x: f.x + (dx / d) * 70, y: f.y + (dy / d) * 70 };
  else s.dest = { x: f.x + (dx / d) * PLAYER.keepRange, y: f.y + (dy / d) * PLAYER.keepRange };
}

export function steer(s: GameState, dir: Vec | null): void {
  if (dir && (dir.x || dir.y)) {
    s.order = null;
    s.dockOnArrival = null;
    s.salvage = null;
    s.steering = true;
    s.dest = { x: s.player.x + dir.x * 260, y: s.player.y + dir.y * 260 };
  } else if (s.steering) {
    s.steering = false;
    s.dest = null;
  }
}

/** Whether the quantum drive is locked by combat: shots exchanged lately, or an aggressive foe close by. */
export function inCombat(s: GameState): boolean {
  const pl = s.player;
  if (pl.sinceFight < COMBAT.calm) return true;
  return s.foes.some((f) => f.aggro && !f.cloaked && Math.hypot(f.x - pl.x, f.y - pl.y) < COMBAT.radius);
}

/** Seconds before the drive unlocks, when only the recent exchange of fire holds it. */
export const combatLeft = (s: GameState): number => Math.max(0, COMBAT.calm - s.player.sinceFight);

function boostStep(s: GameState, st: ShipStats, dt: number): void {
  const pl = s.player;
  const want = s.boostHeld && !pl.drained && pl.energy > 0;
  if (want && !pl.boosting) s.events.push({ type: "boost" });
  pl.boosting = want;
  if (want) {
    pl.energy = Math.max(0, pl.energy - dt / st.boost);
    pl.sinceBoost = 0;
    if (pl.energy <= 0) pl.drained = true;
  } else {
    pl.sinceBoost += dt;
    if (pl.sinceBoost > BOOST.regenDelay) pl.energy = Math.min(1, pl.energy + BOOST.regen * dt);
    if (pl.drained && pl.energy >= BOOST.restart) pl.drained = false;
  }
}

function fly(s: GameState, st: ShipStats, dt: number): void {
  const pl = s.player;
  let thr = 0;
  const sp = Math.hypot(pl.vx, pl.vy);
  const speed = st.speed * (pl.boosting ? BOOST.speed : 1);
  const accel = st.accel * (pl.boosting ? BOOST.accel : 1);
  if (pl.boosting && !s.dest) thr = 1;
  else if (s.dest) {
    const dx = s.dest.x - pl.x;
    const dy = s.dest.y - pl.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 && sp < 30) s.dest = null;
    else {
      const via = detour(pl, s.dest, st.length);
      const da = angDiff(Math.atan2(via.y - pl.y, via.x - pl.x), pl.a);
      pl.a += clamp(da, -st.turn * dt, st.turn * dt);
      const al = Math.cos(da);
      const want = speed * Math.min(1, d / (pl.boosting ? 420 : 240));
      if (al > 0 && sp < want) thr = al * al;
    }
  }
  pl.vx += Math.cos(pl.a) * accel * thr * dt;
  pl.vy += Math.sin(pl.a) * accel * thr * dt;
  const fx = Math.cos(pl.a);
  const fy = Math.sin(pl.a);
  const vf = (pl.vx * fx + pl.vy * fy) * Math.exp(-(thr > 0 ? 0.5 : 1.4) * dt);
  const vl = (-pl.vx * fy + pl.vy * fx) * Math.exp(-2.2 * dt);
  pl.vx = vf * fx - vl * fy;
  pl.vy = vf * fy + vl * fx;
  const v = Math.hypot(pl.vx, pl.vy);
  if (v > speed) {
    // Right after a boost, bleed the extra speed off over a second instead of snapping back.
    const soft = !pl.boosting && pl.sinceBoost < 1.5;
    const k = soft ? (speed + (v - speed) * Math.exp(-3 * dt)) / v : speed / v;
    pl.vx *= k;
    pl.vy *= k;
  }
  pl.x += pl.vx * dt;
  pl.y += pl.vy * dt;
  pl.thr += (thr - pl.thr) * Math.min(1, 4 * dt);
}

function collideRocks(s: GameState, margin: number): void {
  const pl = s.player;
  rocksNear(s.grid, s.rocks, pl.x, pl.y, margin, (r) => {
    const dx = pl.x - r.x;
    const dy = pl.y - r.y;
    const d = Math.hypot(dx, dy);
    const m = rockRadius(r) + margin;
    if (d >= m || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    pl.x = r.x + nx * m;
    pl.y = r.y + ny * m;
    const vn = pl.vx * nx + pl.vy * ny;
    if (vn < 0) {
      pl.vx -= 1.5 * vn * nx;
      pl.vy -= 1.5 * vn * ny;
    }
  });
}

function enforceLimit(s: GameState, dt: number): void {
  const pl = s.player;
  const lim = flightLimit(s.progress);
  const d = Math.hypot(pl.x, pl.y);
  s.gateToast = Math.max(0, s.gateToast - dt);
  if (d <= lim.radius) return;
  const nx = pl.x / d;
  const ny = pl.y / d;
  pl.x = nx * lim.radius;
  pl.y = ny * lim.radius;
  const vn = pl.vx * nx + pl.vy * ny;
  if (vn > 0) {
    pl.vx -= vn * nx;
    pl.vy -= vn * ny;
  }
  if (s.dest && Math.hypot(s.dest.x, s.dest.y) > lim.radius) s.dest = null;
  if (s.gateToast <= 0) {
    s.events.push({ type: "toast", text: lim.text });
    s.gateToast = 4;
  }
}

function aimAndFire(s: GameState, st: ShipStats, dt: number): void {
  const pl = s.player;
  const range = lockRange(s, st);
  s.lock = null;
  if (!s.jump) {
    const ordered = s.order ? s.foes.find((f) => f.id === s.order?.target) : undefined;
    if (ordered && visible(ordered) && Math.hypot(ordered.x - pl.x, ordered.y - pl.y) < range * 1.15)
      s.lock = ordered.id;
    else {
      let best: number = range;
      for (const f of s.foes) {
        if (!visible(f)) continue;
        const d = Math.hypot(f.x - pl.x, f.y - pl.y);
        if (d < best) {
          best = d;
          s.lock = f.id;
        }
      }
    }
  }
  const target = s.lock === null ? undefined : s.foes.find((f) => f.id === s.lock);
  const g0 = st.guns[0].x;
  const tx = pl.x + Math.cos(pl.a) * g0;
  const ty = pl.y + Math.sin(pl.a) * g0;
  const want = target ? Math.atan2(target.y - ty, target.x - tx) : pl.a;
  pl.turretA += clamp(angDiff(want, pl.turretA), -PLAYER.turretTurn * dt, PLAYER.turretTurn * dt);
  pl.cd -= dt;
  if (!target || pl.cd > 0 || Math.abs(angDiff(want, pl.turretA)) > 0.1) return;
  pl.cd = st.cooldown;
  pl.barrel = -pl.barrel;
  const barrels = st.bolts === 2 ? [-1.6, 1.6] : [pl.barrel];
  const cos = Math.cos(pl.a);
  const sin = Math.sin(pl.a);
  const reach = Math.max(CONVERGE_MIN, Math.hypot(target.x - tx, target.y - ty));
  for (const g of st.guns) {
    const gx = pl.x + cos * g.x - sin * g.y;
    const gy = pl.y + sin * g.x + cos * g.y;
    // A turret off the axis aims back at the line an axial one would fire along: both meet at the target.
    const a = Math.atan2(Math.sin(pl.turretA) * reach - cos * g.y, Math.cos(pl.turretA) * reach + sin * g.y);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (const off of barrels) {
      const mx = gx - uy * off + ux * 7.5;
      const my = gy + ux * off + uy * 7.5;
      s.bolts.push({
        x: mx,
        y: my,
        vx: ux * PLAYER.boltSpeed + pl.vx,
        vy: uy * PLAYER.boltSpeed + pl.vy,
        life: PLAYER.boltLife,
        dmg: st.damage * damageBoost(s),
        hostile: false,
      });
    }
    s.events.push({ type: "fire", x: gx + ux * 7.5, y: gy + uy * 7.5, a });
  }
}

export function startJump(s: GameState, id: DestId): void {
  const pl = s.player;
  if (s.jump || pl.dead > 0 || pl.docked) return;
  if (!s.progress.known[id]) return;
  const D = destination(id);
  if (Math.hypot(D.at.x - pl.x, D.at.y - pl.y) < JUMP.minDistance) {
    s.events.push({ type: "toast", text: `${D.name} est déjà à portée` });
    return;
  }
  if (inCombat(s)) {
    const left = Math.ceil(combatLeft(s));
    s.events.push({
      type: "toast",
      text: left > 0 ? `Saut impossible en combat · encore ${left} s` : "Saut impossible : ennemi à portée",
    });
    return;
  }
  s.jump = { dest: id, phase: "charge", t: 0 };
  s.dest = null;
  s.order = null;
  s.dockOnArrival = null;
  s.salvage = null;
  s.events.push({ type: "jumpCharge", dest: id });
}

function jumpStep(s: GameState, dt: number): void {
  const j = s.jump;
  if (!j) return;
  const pl = s.player;
  const D = destination(j.dest);
  const dx = D.at.x - pl.x;
  const dy = D.at.y - pl.y;
  const d = Math.hypot(dx, dy) || 1;
  const ta = Math.atan2(dy, dx);
  j.t += dt;
  if (j.phase === "charge") {
    pl.a += clamp(angDiff(ta, pl.a), -PLAYER.turn * 1.4 * dt, PLAYER.turn * 1.4 * dt);
    pl.vx *= Math.exp(-2 * dt);
    pl.vy *= Math.exp(-2 * dt);
    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;
    pl.thr += (0.15 - pl.thr) * Math.min(1, 4 * dt);
    if (j.t >= JUMP.charge && Math.abs(angDiff(ta, pl.a)) < 0.05) {
      j.phase = "jump";
      j.t = 0;
      s.events.push({ type: "jumpStart", dest: j.dest });
    }
  } else if (j.phase === "jump") {
    const v = Math.min(JUMP.maxSpeed, 400 + j.t * JUMP.accel, d * 3 + 300);
    const step = Math.min(d, v * dt);
    pl.a = ta;
    pl.vx = Math.cos(ta) * v;
    pl.vy = Math.sin(ta) * v;
    pl.x += (dx / d) * step;
    pl.y += (dy / d) * step;
    pl.thr = 1;
    if (d - step < 1) {
      j.phase = "exit";
      j.t = 0;
      pl.vx = Math.cos(ta) * 140;
      pl.vy = Math.sin(ta) * 140;
      s.events.push({ type: "jumpEnd", dest: j.dest });
    }
  } else {
    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;
    pl.vx *= Math.exp(-1.2 * dt);
    pl.vy *= Math.exp(-1.2 * dt);
    pl.thr += -pl.thr * Math.min(1, 3 * dt);
    if (j.t > 0.7) s.jump = null;
  }
}

export function stepPlayer(s: GameState, dt: number): void {
  const pl = s.player;
  const st = shipStats(s.progress);
  if (s.jump) jumpStep(s, dt);
  else {
    orderDest(s);
    boostStep(s, st, dt);
    fly(s, st, dt);
    collideRocks(s, Math.round(st.radius * 0.62));
    collideMoored(s, st.length, st.radius);
    enforceLimit(s, dt);
  }
  s.inAsh = cloudAt(s.clouds, pl.x, pl.y) !== undefined;
  s.jammed = s.foes.some(
    (f) => f.type === "jammer" && Math.hypot(f.x - pl.x, f.y - pl.y) < FOES.jammer.field * (f.elite ? 1.3 : 1),
  );
  aimAndFire(s, st, dt);
  if (s.jump) pl.boosting = false;
  pl.sinceHit += dt;
  pl.sinceFight += dt;
  if (pl.sinceHit > PLAYER.shieldDelay && !s.ionized)
    pl.shield = Math.min(st.maxShield, pl.shield + st.shieldRegen * dt);
  if (s.dockOnArrival) {
    const st = stationDef(s.dockOnArrival);
    if (Math.hypot(pl.x - st.at.x, pl.y - st.at.y) < st.dock) {
      const id = s.dockOnArrival;
      s.dockOnArrival = null;
      dockNow(s, id);
    }
  }
}

/** Docks at a station: it becomes the port and the respawn point. */
export function dockNow(s: GameState, id: StationId = s.port): void {
  const pl = s.player;
  const st = stationDef(id);
  pl.docked = true;
  pl.energy = 1;
  pl.drained = false;
  pl.boosting = false;
  pl.vx = 0;
  pl.vy = 0;
  pl.x = st.at.x + st.berth.x;
  pl.y = st.at.y + st.berth.y;
  s.port = id;
  s.progress.home = id;
  s.progress.known[st.dest] = true;
  s.dest = null;
  s.order = null;
  s.jump = null;
  s.salvage = null;
  s.dockOnArrival = null;
  s.bolts = s.bolts.filter((b) => !b.hostile);
  s.events.push({ type: "docked" });
  const m = activeMission(s.progress);
  if (m?.kind === "dock" && m.station === id) questEvent(s, "dock", 1);
  contractDock(s, id);
}
