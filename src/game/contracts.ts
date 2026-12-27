import { dropPlan } from "./industry.ts";
import { TAU, type Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import {
  BOUNTY_GOAL,
  CONTRACT_NAMES,
  CONTRACTS,
  NAMED,
  ROSTER,
  SPREAD_ZONE,
  TARGET_NAMES,
  WRECK_ZONES,
  type ContractKind,
  type HuntTarget,
} from "../data/contracts.ts";
import { CIMETIERE, STATIONS, stationDef, type StationId } from "../data/quest.ts";
import { xpNeeded } from "../data/tuning.ts";
import { levelAt, ZONES, zoneIndexAt } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { inSafeZone } from "./foes.ts";
import { flightLimit } from "./player.ts";
import { dailyEvent } from "./dailies.ts";
import { gainXp } from "./progress.ts";
import type { Contract, Foe, GameState, Progress } from "./state.ts";

/**
 * Station contracts: each board offers three, drawn from the station and the board seed, scaled to the pilot. One
 * contract at a time; completing, abandoning or renewing the offers moves the seed, so every board changes.
 */

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

/** Outermost zone the pilot may fly to. */
const reachZone = (p: Progress): number => zoneIndexAt(flightLimit(p).radius - 1);

/** Zone that matches the pilot's level. */
const levelZone = (p: Progress): number => {
  let z = 0;
  ZONES.forEach((zone, i) => {
    if (zone.lvLo <= p.level) z = i;
  });
  return z;
};

/** A point in a zone's ring, within 0.8 rad of `angle`, inside the flight limit and out of any safe zone. */
function zonePoint(rng: Rng, p: Progress, zone: number, angle: number): Vec {
  const z = ZONES[zone];
  const hi = Math.min(z.outer - 300, flightLimit(p).radius - 300);
  const lo = Math.min(z.inner + 300, hi);
  let best: Vec = { x: (lo + hi) / 2, y: 0 };
  for (let i = 0; i < 12; i++) {
    const a = angle + (rng() - 0.5) * 1.6;
    const d = lo + rng() * (hi - lo);
    best = { x: Math.cos(a) * d, y: Math.sin(a) * d };
    if (!inSafeZone(best.x, best.y, 1.3)) break;
  }
  return best;
}

function reward(kind: ContractKind, level: number, extraCredits = 0) {
  const K = CONTRACTS[kind];
  return {
    xp: Math.round(xpNeeded(level) * K.xp),
    credits: Math.round(K.credits * level + extraCredits),
    insignes: K.insignes,
    parts: K.parts ? K.parts + Math.floor(level / 8) : 0,
  };
}

/** The offers of a station's board, for this pilot. */
export function offers(p: Progress, station: StationId): Contract[] {
  const rng = mulberry32(hash(station) + p.boardSeed * 7919);
  const st = stationDef(station);
  const reach = reachZone(p);
  const home = zoneIndexAt(Math.hypot(st.at.x, st.at.y));
  const deliveries = STATIONS.filter(
    (o) =>
      o.id !== station &&
      !o.fief &&
      p.known[o.dest] &&
      Math.hypot(o.at.x - st.at.x, o.at.y - st.at.y) >= CONTRACTS.delivery.minDistance,
  );
  const salvageZones = WRECK_ZONES.filter((z) => z <= reach);
  const pool: ContractKind[] = ["bounty", "named", "survey"];
  if (p.beam && salvageZones.length) pool.push("salvage");
  if (deliveries.length) pool.push("delivery");
  // Shuffle, then take as many kinds as the board holds; bounties fill what is left.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const kinds = pool.slice(0, CONTRACTS.offers);
  while (kinds.length < CONTRACTS.offers) kinds.push("bounty");
  return kinds.map((kind): Contract => {
    const zone = Math.min(reach, Math.max(home, levelZone(p) - (rng() < 0.3 ? 1 : 0)));
    const base = { kind, progress: 0, from: station, level: p.level, zone };
    // Anywhere around the ring, so that the whole map gets visited; the outer zones keep to the station's side.
    const angle = zone <= SPREAD_ZONE || station === "origin" ? rng() * TAU : Math.atan2(st.at.y, st.at.x);
    const way = (q: Vec) => Math.hypot(q.x - st.at.x, q.y - st.at.y);
    if (kind === "bounty") {
      const foe: HuntTarget = pick(rng, ROSTER[zone]);
      const [lo, hi] = BOUNTY_GOAL[foe];
      return { ...base, foe, goal: lo + Math.floor(rng() * (hi - lo + 1)), ...reward(kind, p.level) };
    }
    if (kind === "named") {
      const foe = pick(
        rng,
        ROSTER[zone].filter((f) => f !== "swarm"),
      );
      const name = pick(rng, NAMED.names[zone]);
      const q = zonePoint(rng, p, zone, angle);
      const extra = way(q) * CONTRACTS.named.perUnit;
      return { ...base, foe, goal: 1, name, points: [q], ...reward(kind, p.level, extra) };
    }
    if (kind === "salvage") {
      const z = salvageZones.reduce((a, b) => (Math.abs(b - zone) < Math.abs(a - zone) ? b : a));
      return { ...base, zone: z, goal: 3 + Math.floor(rng() * 3), ...reward(kind, p.level) };
    }
    if (kind === "delivery") {
      const to = pick(rng, deliveries);
      const d = Math.hypot(to.at.x - st.at.x, to.at.y - st.at.y);
      return { ...base, to: to.id, goal: 1, ...reward(kind, p.level, d * CONTRACTS.delivery.perUnit) };
    }
    const points: Vec[] = [];
    for (let tries = 0; points.length < CONTRACTS.survey.points && tries < 40; tries++) {
      const q = zonePoint(rng, p, zone, angle);
      if (points.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > CONTRACTS.survey.spacing)) points.push(q);
    }
    while (points.length < CONTRACTS.survey.points) points.push(zonePoint(rng, p, zone, angle));
    return {
      ...base,
      goal: points.length,
      points,
      ...reward(kind, p.level, way(points[0]) * CONTRACTS.survey.perUnit),
    };
  });
}

/** Title and line of a contract, for the board and the HUD. */
export function contractTitle(c: Contract): string {
  return CONTRACT_NAMES[c.kind];
}

export function contractText(c: Contract): string {
  const zone = ZONES[c.zone].name;
  const names = c.foe ? TARGET_NAMES[c.foe as HuntTarget] : undefined;
  if (c.kind === "bounty") return `Abattre ${c.goal} ${names?.[1] ?? "ennemis"} · ${zone}`;
  if (c.kind === "named") return `Abattre « ${c.name} », ${names?.[0] ?? "ennemi"} élite · ${zone}`;
  if (c.kind === "salvage") return `Vider ${c.goal} épaves au rayon · ${zone}`;
  if (c.kind === "delivery") return `Livrer du fret à ${stationDef(c.to ?? "origin").name}`;
  return `Relever ${c.goal} points · ${zone}`;
}

/** Where the contract points, for the HUD marker and the map. */
export function contractTarget(s: GameState): Vec | null {
  const c = s.progress.contract;
  if (!c) return null;
  if (c.kind === "named") {
    const f = s.foes.find((o) => o.name === c.name && !o.boss);
    return f ? { x: f.x, y: f.y } : (c.points?.[0] ?? null);
  }
  if (c.kind === "survey") return c.points?.[c.progress] ?? null;
  if (c.kind === "delivery") return stationDef(c.to ?? "origin").at;
  // The nebula's only wrecks lie in the Graveyard.
  if (c.kind === "salvage" && c.zone === 2) return s.region === "cimetiere" ? null : CIMETIERE;
  return null;
}

export function acceptContract(s: GameState, index: number): boolean {
  const p = s.progress;
  if (!s.player.docked || p.contract) return false;
  const o = offers(p, s.port)[index];
  if (!o) return false;
  p.contract = structuredClone(o);
  p.boardSeed++;
  s.events.push({ type: "contractAccept", kind: o.kind });
  return true;
}

export function abandonContract(s: GameState): boolean {
  const p = s.progress;
  if (!p.contract) return false;
  s.events.push({ type: "contractAbandon", kind: p.contract.kind });
  p.contract = null;
  p.boardSeed++;
  return true;
}

export const rerollCost = (p: Progress): number => CONTRACTS.reroll * p.level;

/** New offers on every board, for a few credits. */
export function rerollBoard(s: GameState): boolean {
  const p = s.progress;
  if (!s.player.docked || p.credits < rerollCost(p)) return false;
  p.credits -= rerollCost(p);
  p.boardSeed++;
  return true;
}

function completeContract(s: GameState): void {
  const p = s.progress;
  const c = p.contract;
  if (!c) return;
  p.contract = null;
  p.boardSeed++;
  p.contractsDone++;
  p.credits += c.credits;
  p.insignes += c.insignes;
  p.parts += c.parts;
  s.events.push({ type: "contractDone", kind: c.kind, credits: c.credits, xp: c.xp, insignes: c.insignes });
  dailyEvent(s, "contract");
  s.events.push({
    type: "toast",
    text: `Contrat rempli : +${c.credits} crédits${c.insignes ? ` · +${c.insignes} insigne` : ""}${c.parts ? ` · +${c.parts} pièces` : ""}`,
  });
  gainXp(s, c.xp);
}

function advance(s: GameState, c: Contract): void {
  c.progress++;
  s.events.push({ type: "contractProgress", kind: c.kind, progress: c.progress, goal: c.goal });
  if (c.progress >= c.goal) completeContract(s);
}

/** A foe fell: bounty count, or the named target. */
export function contractKill(s: GameState, f: Foe): void {
  const c = s.progress.contract;
  if (!c) return;
  if (c.kind === "bounty" && f.type === c.foe) advance(s, c);
  else if (c.kind === "named" && f.elite && f.name === c.name) advance(s, c);
}

export function contractSalvage(s: GameState): void {
  dailyEvent(s, "salvage");
  const c = s.progress.contract;
  if (c?.kind === "salvage" && zoneIndexAt(Math.hypot(s.player.x, s.player.y)) === c.zone) advance(s, c);
}

export function contractDock(s: GameState, id: StationId): void {
  const c = s.progress.contract;
  if (c?.kind === "delivery" && c.to === id) advance(s, c);
}

/**
 * A name of the zone for a new named elite, none of those in use: alive, or the target of the contract under way.
 * Null when all are taken.
 */
export function freeName(s: GameState, zone: number): string | null {
  const taken = new Set(s.foes.filter((f) => f.name).map((f) => f.name));
  if (s.progress.contract?.name) taken.add(s.progress.contract.name);
  const free = NAMED.names[zone].filter((n) => !taken.has(n));
  return free.length ? free[Math.floor(s.rng() * free.length)] : null;
}

/** Gives a foe a name: a tougher elite with two affixes, and loot when it falls. */
export function nameFoe(s: GameState, f: Foe, name: string): void {
  f.name = name;
  f.elite = true;
  f.hp = f.max = f.max * NAMED.hull;
  const pool = (["armored", "fast", "regen"] as const).filter((a) => !f.affixes.includes(a));
  while (f.affixes.length < 2) f.affixes.push(pool.splice(Math.floor(s.rng() * pool.length), 1)[0]);
}

/** Loot of a named elite, on top of the usual. */
export function namedLoot(s: GameState, f: Foe): void {
  const credits = Math.round(NAMED.credits * f.lv);
  const insigne = s.rng() < NAMED.insigne;
  s.progress.credits += credits;
  if (insigne) s.progress.insignes++;
  s.loot.push({
    id: s.nextId++,
    kind: "part",
    x: f.x,
    y: f.y,
    vx: (s.rng() - 0.5) * 80,
    vy: (s.rng() - 0.5) * 80,
    value: NAMED.parts + Math.floor(f.lv / 5),
  });
  s.events.push({ type: "namedKill", name: f.name, credits, insigne });
  dropPlan(s, "named");
}

/** Survey points and the named target's appearance, each step in flight. */
export function stepContract(s: GameState): void {
  const c = s.progress.contract;
  const pl = s.player;
  if (!c || pl.dead > 0 || pl.docked) return;
  if (c.kind === "survey") {
    const q = c.points?.[c.progress];
    if (q && Math.hypot(pl.x - q.x, pl.y - q.y) < CONTRACTS.survey.radius) {
      s.events.push({ type: "toast", text: `Relevé ${c.progress + 1} / ${c.goal}` });
      advance(s, c);
    }
    return;
  }
  if (c.kind !== "named" || !c.points || !c.foe || !c.name) return;
  const at = c.points[0];
  if (Math.hypot(pl.x - at.x, pl.y - at.y) > CONTRACTS.named.trigger) return;
  if (s.foes.some((f) => f.name === c.name && !f.boss)) return;
  const f = makeFoe(s, c.foe, at.x, at.y, levelAt(Math.hypot(at.x, at.y)) + 1, true);
  nameFoe(s, f, c.name);
  s.foes.push(f);
  s.events.push({ type: "toast", text: `Prime : « ${c.name} » est en vue` });
}
