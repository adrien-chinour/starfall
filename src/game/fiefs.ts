import { TAU } from "../core/math.ts";
import { stationDef, type FiefId, type StationId } from "../data/quest.ts";
import { ASSAULT_WAVES, FIEF, FIEFS } from "../data/regions.ts";
import { levelAt } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { nameFoe } from "./contracts.ts";
import { dropPlan } from "./industry.ts";
import type { Foe, FoeType, GameState, Progress } from "./state.ts";

/**
 * The Fiefs of the Rust: a post falls once its garrison is down and the ship stays close; it is then a dock and a
 * jump point, and pays a tribute in real time. Now and then the Rust comes back for one: defend it, or lose it.
 */

const HOUR = 3_600_000;

export const fiefName = (i: number): string => stationDef(FIEFS[i].id).name;
export const fiefLevel = (i: number): number => levelAt(Math.hypot(FIEFS[i].at.x, FIEFS[i].at.y));
export const holds = (p: Progress, i: number): boolean => p.known[FIEFS[i].id];
export const heldCount = (p: Progress): number => FIEFS.filter((f) => p.known[f.id]).length;

/** A chief drops nothing: it comes back with its garrison, so its loot is paid once the post is taken. */
export const isChief = (f: Foe): boolean => FIEFS.some((o) => o.chief.name === f.name);

export const underAssault = (s: GameState, id: FiefId): boolean =>
  s.assault !== null && FIEFS[s.assault.post].id === id;

const distanceTo = (s: GameState, i: number): number =>
  Math.hypot(s.player.x - FIEFS[i].at.x, s.player.y - FIEFS[i].at.y);

/** Credits per hour the posts held bring in. */
export const tributeRate = (p: Progress): number => {
  const n = heldCount(p);
  return n * FIEF.tribute.perLevel * p.level * (n === FIEFS.length ? FIEF.tribute.all : 1);
};

/** Tribute waiting, in credits. `now` is wall-clock time in ms, 0 when unknown. */
export function tribute(p: Progress, now: number): { credits: number; full: boolean } {
  const { stock, since } = p.fiefs;
  const hours = now && since ? Math.max(0, (now - since) / HOUR) : 0;
  const max = Math.max(stock, tributeRate(p) * FIEF.tribute.hours);
  const credits = Math.floor(Math.min(max, stock + hours * tributeRate(p)));
  return { credits, full: max > 0 && credits >= Math.floor(max) };
}

/** Puts the tribute so far aside, before the number of posts changes. */
function settle(s: GameState): void {
  const f = s.progress.fiefs;
  f.stock = tribute(s.progress, s.clock).credits;
  f.since = s.clock;
}

/** Collects the tribute of every post, docked at any of them. Returns the credits earned. */
export function collectTribute(s: GameState): number {
  const p = s.progress;
  if (!s.player.docked || !stationDef(s.port).fief) return 0;
  const { credits } = tribute(p, s.clock);
  if (!credits) return 0;
  p.credits += credits;
  p.fiefs.stock = 0;
  p.fiefs.since = s.clock;
  s.events.push({ type: "tribute", credits });
  return credits;
}

function post(s: GameState, type: FoeType, i: number, a: number, d: number, aggro: boolean): Foe {
  const { at } = FIEFS[i];
  const f = makeFoe(s, type, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, fiefLevel(i), false);
  f.aggro = aggro;
  f.cd = 1.5 + s.rng() * 1.5;
  s.foes.push(f);
  return f;
}

function raiseGarrison(s: GameState, i: number): void {
  const F = FIEFS[i];
  const turn = i * 0.9;
  const foes: Foe[] = [];
  for (let k = 0; k < F.turrets; k++)
    foes.push(post(s, "turret", i, turn + (k / F.turrets) * TAU, FIEF.turrets, false));
  F.guards.forEach((type, k) => {
    foes.push(post(s, type, i, turn + 0.6 + (k / F.guards.length) * TAU, FIEF.ships, false));
  });
  const chief = post(s, F.chief.type, i, Math.PI / 2, FIEF.ships - 40, false);
  chief.hp = chief.max *= F.chief.hull;
  nameFoe(s, chief, F.chief.name);
  foes.push(chief);
  s.siege = { post: i, left: foes.map((f) => f.id), hold: 0 };
  s.events.push({ type: "toast", text: `${fiefName(i)} : « ${F.chief.name} » tient le poste` });
}

/** Foes that left without being shot down: the ship fled, or was towed away. */
const scattered = (s: GameState, left: readonly number[]): boolean =>
  left.some((id) => !s.foes.some((f) => f.id === id));

const dismiss = (s: GameState, left: readonly number[]): void => {
  s.foes = s.foes.filter((f) => !left.includes(f.id));
};

function take(s: GameState, i: number): void {
  const p = s.progress;
  const { at, id } = FIEFS[i];
  const credits = FIEF.take.credits * fiefLevel(i);
  settle(s);
  p.known[id] = true;
  p.fiefs.calm = 0;
  p.credits += credits;
  p.insignes += FIEF.take.insignes;
  dropPlan(s, "named");
  s.siege = null;
  const held = heldCount(p);
  s.events.push({ type: "fiefTaken", post: i, x: at.x, y: at.y, credits, held });
  s.events.push({
    type: "toast",
    text: `${fiefName(i)} est à vous (${held} / ${FIEFS.length}) : +${FIEF.take.insignes} insigne · +${credits} crédits`,
  });
}

function stepSiege(s: GameState, dt: number): void {
  if (s.siege) {
    const { post: i, left } = s.siege;
    if (distanceTo(s, i) > FIEF.leave || scattered(s, left)) {
      dismiss(s, left);
      s.siege = null;
      return;
    }
    if (left.length || distanceTo(s, i) > FIEF.radius) return;
    s.siege.hold += dt;
    if (s.siege.hold >= FIEF.time) take(s, i);
    return;
  }
  const i = FIEFS.findIndex((_, k) => !holds(s.progress, k) && distanceTo(s, k) < FIEF.wake);
  if (i >= 0) raiseGarrison(s, i);
}

/** Where a ship towed from a lost post goes from now on. */
const refuge = (p: Progress): StationId => (p.known.citadel ? "citadel" : p.known.lumen ? "lumen" : "origin");

function lose(s: GameState, i: number): void {
  const p = s.progress;
  const { id } = FIEFS[i];
  settle(s);
  p.known[id] = false;
  p.fiefs.calm = 0;
  if (p.home === id) p.home = refuge(p);
  if (s.dockOnArrival === id) s.dockOnArrival = null;
  s.assault = null;
  s.events.push({ type: "fiefLost", post: i });
  s.events.push({ type: "toast", text: `La Rouille a repris ${fiefName(i)}` });
}

function save(s: GameState, i: number): void {
  const p = s.progress;
  const credits = FIEF.assault.credits * fiefLevel(i);
  p.fiefs.calm = 0;
  p.insignes += FIEF.assault.insignes;
  p.credits += credits;
  s.assault = null;
  s.events.push({ type: "fiefSaved", post: i, x: FIEFS[i].at.x, y: FIEFS[i].at.y });
  s.events.push({
    type: "toast",
    text: `${fiefName(i)} tient bon : +${FIEF.assault.insignes} insignes · +${credits} crédits`,
  });
}

function sendWave(s: GameState, i: number, wave: number): number[] {
  const { at } = FIEFS[i];
  // From the far side of the post, spread out.
  const a = Math.atan2(at.y - s.player.y, at.x - s.player.x);
  return ASSAULT_WAVES[wave].map(
    (type, k, all) => post(s, type, i, a + (k - (all.length - 1) / 2) * 0.35, FIEF.assault.distance, true).id,
  );
}

function stepAssault(s: GameState, dt: number): void {
  const p = s.progress;
  const A = FIEF.assault;
  const g = s.assault;
  if (!g) {
    if (!heldCount(p) || s.foes.some((f) => f.boss)) return;
    p.fiefs.calm += dt;
    if (p.fiefs.calm < A.every) return;
    const held = FIEFS.map((_, i) => i).filter((i) => holds(p, i));
    const i = held[Math.floor(s.rng() * held.length)];
    s.assault = { post: i, t: A.time, wave: 0, left: [] };
    s.events.push({ type: "fiefAssault", post: i });
    s.events.push({
      type: "toast",
      text: `La Rouille marche sur ${fiefName(i)} : ${Math.round(A.time / 60)} min pour le défendre`,
    });
    return;
  }
  if (g.wave > 0) {
    if (distanceTo(s, g.post) > FIEF.leave || scattered(s, g.left)) {
      dismiss(s, g.left);
      g.wave = 0;
      g.left = [];
    } else if (!g.left.length) {
      if (g.wave >= ASSAULT_WAVES.length) save(s, g.post);
      else {
        g.left = sendWave(s, g.post, g.wave);
        g.wave++;
        s.events.push({ type: "toast", text: "Une seconde vague approche !" });
      }
    }
    return;
  }
  if (distanceTo(s, g.post) < A.near) {
    g.left = sendWave(s, g.post, 0);
    g.wave = 1;
    return;
  }
  g.t -= dt;
  if (g.t <= 0) lose(s, g.post);
}

export function stepFiefs(s: GameState, dt: number): void {
  if (s.jump || s.player.dead > 0) return;
  stepSiege(s, dt);
  stepAssault(s, dt);
}
