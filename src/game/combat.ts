import { angDiff, clamp, TAU } from "../core/math.ts";
import { ROVERS } from "../data/endgame.ts";
import { AFFIXES, FOES, foeDamage, foeScale, WORLD } from "../data/tuning.ts";
import { shipClass } from "../data/ships.ts";
import { splitShard } from "./abyss.ts";
import { contractKill, namedLoot } from "./contracts.ts";
import { isChief } from "./fiefs.ts";
import { dailyEvent } from "./dailies.ts";
import { roverLoot } from "./rovers.ts";
import { gainXp, questEvent } from "./progress.ts";
import { shipStats } from "./ship.ts";
import type { Affix, Bolt, Foe, FoeType, GameState } from "./state.ts";
import { rockRadius, rocksNear } from "./world.ts";

const bossClass = (f: Foe): boolean =>
  f.type === "queen" || f.type === "varek" || f.type === "hurlant" || f.type === "watcher" || f.type === "other";

/** A splinter of a broken shard. */
export const isSplinter = (f: Foe): boolean => f.type === "shard" && f.mode === 1;

export const foeRadius = (f: Foe): number =>
  (f.ship ? shipClass(f.ship).radius : FOES[f.type].radius) *
  (f.elite && !bossClass(f) ? 1.3 : 1) *
  (f.boss && !bossClass(f) ? 1.25 : 1) *
  (isSplinter(f) ? 0.6 : 1) *
  (f.rover ? ROVERS.scale : 1);

export const hasAffix = (f: Foe, a: Affix): boolean => f.affixes.includes(a);

/** Turrets, nests and pylons hold their ground: no drifting, no pushing by rocks. */
export const isStatic = (f: Foe): boolean =>
  f.type === "turret" ||
  f.type === "nest" ||
  f.type === "pylon" ||
  f.type === "mine" ||
  f.type === "sentinel" ||
  f.type === "prism";

/** Can be locked and seen: not cloaked. */
export const visible = (f: Foe): boolean => !f.cloaked;

const AFFIX_POOL: readonly Affix[] = ["armored", "fast", "regen"];

/** Scrap dropped per foe level. */
const SCRAP: Record<FoeType, number> = {
  drone: 1.5,
  raider: 1.5,
  swarm: 0.5,
  turret: 3,
  nest: 5,
  queen: 8,
  stalker: 2,
  frigate: 6,
  pylon: 4,
  varek: 10,
  lancer: 2,
  bomber: 6,
  jammer: 4,
  mine: 1,
  hurlant: 12,
  shard: 2,
  wraith: 3,
  sentinel: 5,
  watcher: 16,
  double: 3,
  prism: 4,
  other: 20,
};

/** Label of an elite's affixes, for the HUD: « blindé, rapide ». */
export const affixNames = (f: Foe): string => f.affixes.map((a) => AFFIXES[a].name).join(", ");

export function makeFoe(s: GameState, type: Foe["type"], x: number, y: number, lv: number, elite: boolean): Foe {
  const hp = FOES[type].hp * foeScale(lv) * (elite ? 3 : 1);
  const p = s.player;
  const affixes: Affix[] = [];
  if (elite) {
    const count = lv >= 6 && s.rng() < 0.5 ? 2 : 1;
    const pool = [...AFFIX_POOL];
    for (let i = 0; i < count; i++) affixes.push(pool.splice(Math.floor(s.rng() * pool.length), 1)[0]);
  }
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
    affixes,
    site: -1,
    pack: 0,
    mode: 0,
    t2: 0,
    calm: 99,
    hx: x,
    hy: y,
    cloaked: type === "stalker" || type === "mine",
    shots: 0,
    ship: type === "double" || type === "other" ? s.progress.ship : undefined,
  };
}

/** Damage dealt to a foe, after its armour. Returns true when it dies (the caller removes it). */
export function damageFoe(s: GameState, f: Foe, dmg: number): boolean {
  const shielded = f.type === "hurlant" && s.foes.some((o) => o.pack === f.id && o.type === "jammer");
  f.hp -=
    dmg *
    (hasAffix(f, "armored") ? AFFIXES.armored.damage : 1) *
    (shielded ? FOES.hurlant.shield : 1) *
    (f.ward ? FOES.other.ward : 1);
  f.calm = 0;
  f.hitT = 0.12;
  if (!f.aggro) wake(s, f);
  if (f.hp > 0) return false;
  killFoe(s, f);
  return true;
}

/** Wakes a foe and its pack. */
export function wake(s: GameState, f: Foe): void {
  f.aggro = true;
  s.events.push({ type: "aggro", id: f.id });
  if (!f.pack) return;
  for (const o of s.foes)
    if (o !== f && o.pack === f.pack && !o.aggro && (o.type === "swarm" || o.type === "lancer" || o.type === "shard")) {
      o.aggro = true;
    }
}

export function killFoe(s: GameState, f: Foe): void {
  const p = s.progress;
  p.kills++;
  for (const g of [s.siege, s.assault, s.wave]) if (g) g.left = g.left.filter((id) => id !== f.id);
  if (f.type === "drone") {
    p.droneKills++;
    questEvent(s, "drone", 1);
  }
  s.events.push({ type: "kill", foe: f.type, elite: f.elite, boss: f.boss, name: f.name });
  if (f.boss) questEvent(s, "boss", 1);
  if (f.type === "turret") questEvent(s, "turret", 1);
  if (f.type === "nest") questEvent(s, "nest", 1);
  if (f.type === "stalker") questEvent(s, "stalker", 1);
  if (f.type === "frigate") questEvent(s, "frigate", 1);
  if (f.type === "pylon") questEvent(s, "pylon", 1);
  if (f.type === "mine") questEvent(s, "mine", 1);
  if (f.type === "lancer") questEvent(s, "lancer", 1);
  if (f.type === "jammer") questEvent(s, "jammer", 1);
  if (f.type === "bomber") questEvent(s, "bomber", 1);
  if (f.type === "shard") questEvent(s, "shard", 1);
  if (f.type === "wraith") questEvent(s, "wraith", 1);
  if (f.type === "sentinel") questEvent(s, "sentinel", 1);
  if (f.type === "double" && !f.decoy) questEvent(s, "double", 1);
  if (f.type === "prism") questEvent(s, "prism", 1);
  if (f.type === "shard" && f.mode === 0) splitShard(s, f);
  contractKill(s, f);
  if (f.rover) roverLoot(s, f);
  else if (f.name && !f.boss && !isChief(f)) namedLoot(s, f);
  if (f.type !== "mine") dailyEvent(s, "hunt");
  if (f.elite && !f.boss) dailyEvent(s, "elite");
  if (f.name && !f.boss) dailyEvent(s, "named");
  const size = bossClass(f)
    ? 4
    : f.boss ||
        f.type === "nest" ||
        f.type === "frigate" ||
        f.type === "pylon" ||
        f.type === "bomber" ||
        f.type === "sentinel" ||
        f.type === "prism"
      ? 3
      : f.elite || f.type === "turret"
        ? 2
        : 1;
  s.events.push({ type: "explode", x: f.x, y: f.y, size, kind: f.type === "swarm" ? "drone" : "foe" });
  const small = isSplinter(f) ? 0.4 : 1;
  const xp = FOES[f.type].xp * f.lv * (f.elite ? 4 : 1) * (f.boss ? 2 : 1) * small;
  const scrapBase = SCRAP[f.type] * small;
  const scrap = Math.ceil(f.lv * (f.elite ? 6 : scrapBase) * (f.boss ? 2 : 1));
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

/** Damage to the player: shield first, then hull. Interrupts a charging jump. `by`: who dealt it. */
export function hurtPlayer(s: GameState, dmg: number, by: FoeType | null = null): void {
  const pl = s.player;
  if (pl.dead > 0 || pl.docked) return;
  if (s.jump) {
    if (s.jump.phase !== "charge") return;
    s.jump = null;
    s.events.push({ type: "jumpCancel", reason: "Saut interrompu par des tirs" });
  }
  pl.sinceHit = 0;
  pl.sinceFight = 0;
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
    s.events.push({ type: "death", x: pl.x, y: pl.y, by, boss: s.foes.some((f) => f.boss) });
  }
}

/** A bolt on the face of a prism comes back as off a flat mirror. False when it struck the prism from behind. */
function bounce(s: GameState, f: Foe, b: Bolt): boolean {
  const P = FOES.prism;
  const nx = Math.cos(f.a);
  const ny = Math.sin(f.a);
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0 || Math.abs(angDiff(Math.atan2(b.y - f.y, b.x - f.x), f.a)) > P.arc) return false;
  const a = Math.atan2(b.vy - 2 * vn * ny, b.vx - 2 * vn * nx);
  b.vx = Math.cos(a) * P.boltSpeed;
  b.vy = Math.sin(a) * P.boltSpeed;
  b.dmg = P.reflect * foeDamage(f.lv);
  b.life = 2.2;
  b.hostile = true;
  b.src = "prism";
  s.player.sinceFight = 0;
  if (!f.aggro) wake(s, f);
  s.events.push({ type: "reflect", x: b.x, y: b.y });
  return true;
}

export function stepBolts(s: GameState, dt: number): void {
  const pl = s.player;
  const hitR = shipStats(s.progress).radius;
  for (let i = s.bolts.length - 1; i >= 0; i--) {
    const b = s.bolts[i];
    if (b.homing && pl.dead <= 0 && !pl.docked) {
      const v = Math.hypot(b.vx, b.vy);
      const a = Math.atan2(b.vy, b.vx);
      const na = a + clamp(angDiff(Math.atan2(pl.y - b.y, pl.x - b.x), a), -b.homing * dt, b.homing * dt);
      b.vx = Math.cos(na) * v;
      b.vy = Math.sin(na) * v;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    let gone = b.life <= 0;
    if (!gone)
      rocksNear(s.grid, s.rocks, b.x, b.y, 0, (r) => {
        const rr = rockRadius(r);
        if (Math.abs(b.x - r.x) < rr && Math.abs(b.y - r.y) < rr && Math.hypot(b.x - r.x, b.y - r.y) < rr) {
          gone = true;
          s.events.push({ type: "rockHit", x: b.x, y: b.y });
          return true;
        }
        return false;
      });
    if (!gone && !b.hostile) {
      for (let j = s.foes.length - 1; j >= 0; j--) {
        const f = s.foes[j];
        if (Math.hypot(b.x - f.x, b.y - f.y) >= foeRadius(f)) continue;
        if (f.type === "prism" && bounce(s, f, b)) break;
        const crit = s.rng() < 0.1;
        const dmg = b.dmg * (crit ? 2 : 1);
        const shown = dmg * (hasAffix(f, "armored") ? AFFIXES.armored.damage : 1);
        gone = true;
        pl.sinceFight = 0;
        s.events.push({ type: "hit", x: b.x, y: b.y, amount: shown, crit, onPlayer: false, shield: false });
        if (damageFoe(s, f, dmg)) s.foes.splice(j, 1);
        break;
      }
    } else if (!gone && b.hostile && pl.dead <= 0 && !pl.docked && Math.hypot(b.x - pl.x, b.y - pl.y) < hitR) {
      hurtPlayer(s, b.dmg, b.src ?? null);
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
      else if (o.kind === "part") s.progress.parts += o.value;
      else {
        s.progress.scrap += o.value;
        dailyEvent(s, "scrap", o.value);
        questEvent(s, "scrap", o.value);
      }
    }
  }
}
