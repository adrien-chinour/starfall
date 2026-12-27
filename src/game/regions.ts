import { CRUISERS, NOISE, REGIONS, WEEKLY, weeklyCruiser, WEST_RELAY, weekOf } from "../data/regions.ts";
import { levelAt } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { dropPlan } from "./industry.ts";
import type { FoeType, GameState } from "./state.ts";
import type { Rock } from "./world.ts";

/**
 * Regions of the west: dead jump relays to reactivate, the raiders the mining laser draws in the Quarries, and the
 * Graveyard's wreck of the week.
 */

/** A pack that comes for the ship, `distance` away in direction `a`. */
function pack(s: GameState, type: FoeType, n: number, a: number, distance: number): void {
  const pl = s.player;
  for (let i = 0; i < n; i++) {
    const b = a + (i - (n - 1) / 2) * 0.22;
    const x = pl.x + Math.cos(b) * distance;
    const y = pl.y + Math.sin(b) * distance;
    const f = makeFoe(s, type, x, y, levelAt(Math.hypot(x, y)), false);
    f.aggro = true;
    f.cd = 1.5 + i * 0.4;
    s.foes.push(f);
  }
}

const inward = (s: GameState): number => Math.atan2(-s.player.y, -s.player.x);

/** Direction away from the centre of the Quarries: the trading post's guns must not greet the raiders. */
const outward = (s: GameState): number => Math.atan2(s.player.y - REGIONS[0].at.y, s.player.x - REGIONS[0].at.x);

function stepRelays(s: GameState, dt: number): void {
  const pl = s.player;
  const r = s.jump
    ? undefined
    : REGIONS.find(
        (o) => !s.progress.known[o.dest] && Math.hypot(pl.x - o.relay.x, pl.y - o.relay.y) < WEST_RELAY.radius,
      );
  if (!r) {
    s.relay = null;
    return;
  }
  if (s.relay?.dest !== r.dest) s.relay = { dest: r.dest, t: 0 };
  s.relay.t += dt;
  if (s.relay.t < WEST_RELAY.time) return;
  s.relay = null;
  s.progress.known[r.dest] = true;
  s.events.push({ type: "relayOn", dest: r.dest, x: r.relay.x, y: r.relay.y });
  s.events.push({ type: "discover", dest: r.dest });
  s.events.push({ type: "toast", text: "Relais rallumé : son signal attire des pillards !" });
  pack(s, "raider", WEST_RELAY.foes, inward(s), WEST_RELAY.distance);
}

export function stepRegions(s: GameState, dt: number): void {
  const pl = s.player;
  stepRelays(s, dt);
  s.noise = Math.max(0, s.noise - NOISE.fade * dt);
  if (s.jump) return;
  const here = REGIONS.find((r) => Math.hypot(pl.x - r.at.x, pl.y - r.at.y) < r.radius);
  if ((here?.id ?? null) === s.region) return;
  s.region = here?.id ?? null;
  if (here) s.events.push({ type: "toast", text: `${here.name} : ${here.hint}` });
}

/** A rock of the Quarries was mined: the noise adds up, and past the limit raiders come for the ore. */
export function mineNoise(s: GameState, r: Rock): void {
  if (Math.hypot(r.x - REGIONS[0].at.x, r.y - REGIONS[0].at.y) > REGIONS[0].radius) return;
  const before = s.noise;
  s.noise += r.kind === "vein" ? NOISE.vein : NOISE.rock;
  if (s.noise >= 1) {
    s.noise = 0;
    const pl = s.player;
    pack(s, "raider", NOISE.raiders + (s.progress.level >= 12 ? 1 : 0), outward(s), NOISE.distance);
    s.events.push({ type: "raid", x: pl.x, y: pl.y });
    s.events.push({ type: "toast", text: "Le bruit du laser a attiré des pillards !" });
  } else if (before < NOISE.warn && s.noise >= NOISE.warn)
    s.events.push({ type: "toast", text: "Le laser résonne dans tout l'anneau : attendez, ou préparez-vous" });
}

/** The cruiser to search this week, or null once done or while the day is unknown. */
export const weeklyWreck = (s: GameState): number | null =>
  s.today > 0 && s.progress.weekly !== weekOf(s.today) ? weeklyCruiser(s.today) : null;

const isWeekly = (s: GameState, r: Rock): boolean =>
  r.kind === "cargo" && r.cruiser !== undefined && r.cruiser === weeklyWreck(s);

/** The beam locks on the wreck of the week: what was hiding in it wakes up, once. */
export function wakeGuards(s: GameState, r: Rock): void {
  if (!isWeekly(s, r) || s.guarded === weekOf(s.today)) return;
  s.guarded = weekOf(s.today);
  pack(s, "stalker", WEEKLY.guards, Math.atan2(r.y - s.player.y, r.x - s.player.x) + Math.PI, 420);
  s.events.push({ type: "toast", text: "Des chasseurs furtifs gardaient l'épave !" });
}

/** A cargo bay of the cruiser of the week was emptied: the week's loot, once. */
export function searchWeekly(s: GameState, r: Rock): void {
  if (!isWeekly(s, r) || r.cruiser === undefined) return;
  const p = s.progress;
  const lv = levelAt(Math.hypot(r.x, r.y));
  const credits = WEEKLY.credits * lv;
  const parts = WEEKLY.parts + Math.floor(lv / 3);
  const { name } = CRUISERS[r.cruiser];
  p.weekly = weekOf(s.today);
  p.insignes += WEEKLY.insignes;
  p.credits += credits;
  p.parts += parts;
  s.events.push({ type: "weeklyWreck", name, x: r.x, y: r.y, insignes: WEEKLY.insignes, credits, parts });
  s.events.push({
    type: "toast",
    text: `Épave de la semaine, « ${name} » : +${WEEKLY.insignes} insignes · +${credits} crédits · +${parts} pièces`,
  });
  dropPlan(s, "relic");
}
