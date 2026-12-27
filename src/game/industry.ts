import {
  EFFECTS,
  ITEMS,
  itemDef,
  MINING,
  MK5,
  ORES,
  PLAN_NAMES,
  PLAN_LEVEL,
  PLANS,
  ZONE_ORE,
  type Cost,
  type ItemId,
  type OreKind,
} from "../data/industry.ts";
import type { StationId } from "../data/quest.ts";
import { QUARRY } from "../data/regions.ts";
import { GEAR, GEAR_TIERS, shipClass, type GearSlot } from "../data/ships.ts";
import { levelAt, zoneIndexAt } from "../data/zones.ts";
import { damageFoe } from "./combat.ts";
import { dailyEvent } from "./dailies.ts";
import { gainXp } from "./progress.ts";
import { maxHull, maxShield } from "./ship.ts";
import { refit } from "./shipyard.ts";
import type { GameState, Progress } from "./state.ts";
import type { Rock } from "./world.ts";

/**
 * Industry: the mining laser on rocks (the salvage beam's twin), the hold, the station workshop that makes items in
 * real time (wall clock, given by the presentation layer in `s.clock`), and the consumables used in flight.
 */

const MINEABLE: readonly Rock["kind"][] = ["rock", "cinder", "crystal", "vein"];

export const isMineable = (r: Rock): boolean => MINEABLE.includes(r.kind);

export const rockOre = (r: Rock): OreKind => ZONE_ORE[zoneIndexAt(Math.hypot(r.x, r.y))] ?? "ferrite";

export const rockYield = (r: Rock): number =>
  (MINING.min + Math.floor(r.r / MINING.perRadius)) * (r.kind === "vein" ? QUARRY.veinYield : 1);

export const mineTime = (r: Rock): number => MINING.baseTime + r.r * MINING.timePerRadius;

export const holdUsed = (p: Progress): number => ORES.reduce((n, o) => n + p.ore[o.kind], 0);

export const holdMax = (p: Progress): number => shipClass(p.ship).hold;

/** A rock can be mined from level MINING.level, again once its ore has come back. */
export const mineable = (s: GameState, i: number): boolean => {
  const r = s.rocks[i];
  return !!r && isMineable(r) && s.progress.level >= MINING.level && (s.salvaged.get(i) ?? 0) <= s.time;
};

/** Takes the ore of a rock into the hold, as far as it fits. */
export function finishMining(s: GameState, i: number): void {
  const r = s.rocks[i];
  const p = s.progress;
  const ore = rockOre(r);
  const n = Math.min(rockYield(r), holdMax(p) - holdUsed(p));
  s.salvaged.set(i, s.time + (r.kind === "vein" ? QUARRY.veinCooldown : MINING.cooldown));
  if (n <= 0) return;
  p.ore[ore] += n;
  p.mined++;
  s.events.push({ type: "mineDone", x: r.x, y: r.y, ore, n });
  const name = ORES.find((o) => o.kind === ore)?.name ?? ore;
  s.events.push({ type: "toast", text: `+${n} ${name} · soute ${holdUsed(p)} / ${holdMax(p)}` });
  gainXp(s, MINING.xp * levelAt(Math.hypot(r.x, r.y)));
  dailyEvent(s, "mine", n);
}

/** What the hold sells for at a station: the Quarries' trading post pays above the market. */
export const oreValue = (p: Progress, port: StationId = "origin"): number =>
  Math.round(ORES.reduce((n, o) => n + p.ore[o.kind] * o.price, 0) * (port === "comptoir" ? QUARRY.oreBonus : 1));

/** Sells all the ore at the station docked at. Returns the credits earned. */
export function sellOre(s: GameState): number {
  const p = s.progress;
  const gain = oreValue(p, s.port);
  p.credits += gain;
  for (const o of ORES) p.ore[o.kind] = 0;
  return gain;
}

// Workshop.

export type Check = { ok: true } | { ok: false; why: string };

export function afford(p: Progress, c: Cost, n = 1): Check {
  if ((c.credits ?? 0) * n > p.credits) return { ok: false, why: "Crédits insuffisants" };
  if ((c.scrap ?? 0) * n > p.scrap) return { ok: false, why: "Ferraille insuffisante" };
  if ((c.parts ?? 0) * n > p.parts) return { ok: false, why: "Pièces insuffisantes" };
  for (const o of ORES)
    if ((c.ore?.[o.kind] ?? 0) * n > p.ore[o.kind]) return { ok: false, why: `${o.name} insuffisant` };
  return { ok: true };
}

function pay(p: Progress, c: Cost, n: number): void {
  p.credits -= (c.credits ?? 0) * n;
  p.scrap -= (c.scrap ?? 0) * n;
  p.parts -= (c.parts ?? 0) * n;
  for (const o of ORES) p.ore[o.kind] -= (c.ore?.[o.kind] ?? 0) * n;
}

/** Whether the workshop may take an order for `n` of an item, now. */
export function canCraftItem(s: GameState, id: ItemId, n: number): Check {
  const p = s.progress;
  const it = itemDef(id);
  if (p.level < it.level) return { ok: false, why: `Niveau ${it.level} requis` };
  if (p.items[id] + n > it.max) return { ok: false, why: `${it.max} au plus en soute` };
  if (!s.player.docked) return { ok: false, why: "À quai seulement" };
  if (p.craft) return { ok: false, why: "Atelier occupé" };
  return afford(p, it.cost, n);
}

export function canCraftGear(s: GameState, slot: GearSlot): Check {
  const p = s.progress;
  const lv = p.gear[slot] ?? 0;
  if (lv >= GEAR_TIERS.length - 1) return { ok: false, why: "Déjà installé" };
  if (!p.plans.includes(slot)) return { ok: false, why: "Plan manquant" };
  if (lv < GEAR_TIERS.length - 2) return { ok: false, why: "Mk IV requis" };
  if (!s.player.docked) return { ok: false, why: "À quai seulement" };
  if (p.craft) return { ok: false, why: "Atelier occupé" };
  return afford(p, MK5.cost);
}

/** Takes an order: the cost is paid now, the goods come at `now + time`. */
export function craftItem(s: GameState, id: ItemId, n: number, now: number): boolean {
  if (!canCraftItem(s, id, n).ok) return false;
  const it = itemDef(id);
  pay(s.progress, it.cost, n);
  s.progress.craft = { kind: "item", id, n, start: now, end: now + it.time * n * 1000 };
  dailyEvent(s, "craft");
  return true;
}

export function craftGear(s: GameState, slot: GearSlot, now: number): boolean {
  if (!canCraftGear(s, slot).ok) return false;
  pay(s.progress, MK5.cost, 1);
  s.progress.craft = { kind: "gear", id: slot, n: 1, start: now, end: now + MK5.time * 1000 };
  dailyEvent(s, "craft");
  return true;
}

export const craftName = (kind: "item" | "gear", id: ItemId | GearSlot): string =>
  kind === "item"
    ? itemDef(id as ItemId).name
    : `${GEAR.find((g) => g.id === id)?.name ?? id} ${GEAR_TIERS[GEAR_TIERS.length - 1].name}`;

/** Delivers a finished order, wherever the pilot is: the workshop's shuttle brings it. */
function deliver(s: GameState): void {
  const p = s.progress;
  const c = p.craft;
  if (!c || s.clock <= 0 || s.clock < c.end) return;
  p.craft = null;
  p.crafted += c.n;
  if (c.kind === "item") {
    const id = c.id as ItemId;
    p.items[id] = Math.min(itemDef(id).max, p.items[id] + c.n);
  } else
    refit(s, () => {
      p.gear[c.id as GearSlot] = GEAR_TIERS.length - 1;
    });
  s.events.push({ type: "craftDone", kind: c.kind, id: c.id, n: c.n });
  s.events.push({
    type: "toast",
    text: `Atelier : ${c.n > 1 ? `${c.n} × ` : ""}${craftName(c.kind, c.id)} ${c.kind === "gear" ? "installé" : "livré"}`,
  });
}

/** A Mk V plan the pilot lacks, with the given chance. */
export function dropPlan(s: GameState, from: keyof typeof PLANS): void {
  const p = s.progress;
  const missing = GEAR.map((g) => g.id).filter((id) => !p.plans.includes(id));
  if (!missing.length || p.level < PLAN_LEVEL || s.rng() >= PLANS[from]) return;
  const slot = missing[Math.floor(s.rng() * missing.length)];
  p.plans.push(slot);
  s.events.push({ type: "plan", slot, from });
  s.events.push({ type: "toast", text: `${PLAN_NAMES[slot]} trouvé · à fabriquer à l'Atelier` });
}

// Consumables.

export function canUse(s: GameState, id: ItemId): boolean {
  const pl = s.player;
  return s.progress.items[id] > 0 && s.itemCd[id] <= 0 && s.itemT <= 0 && !pl.docked && pl.dead <= 0 && !s.jump;
}

export function useItem(s: GameState, id: ItemId): boolean {
  if (!canUse(s, id)) return false;
  const pl = s.player;
  s.progress.items[id]--;
  s.itemCd[id] = itemDef(id).cooldown;
  s.itemT = EFFECTS.shared;
  if (id === "nanites") s.buffs.nanites = EFFECTS.nanites.time;
  else if (id === "cell") pl.shield = maxShield(s.progress);
  else if (id === "overcharge") s.buffs.overcharge = EFFECTS.overcharge.time;
  else
    for (const f of s.foes.filter((o) => Math.hypot(o.x - pl.x, o.y - pl.y) <= EFFECTS.emp.radius))
      if (damageFoe(s, f, f.max * (f.boss || f.rover ? EFFECTS.emp.boss : EFFECTS.emp.share)))
        s.foes.splice(s.foes.indexOf(f), 1);
  s.events.push({ type: "itemUse", id, x: pl.x, y: pl.y });
  return true;
}

export const damageBoost = (s: GameState): number => (s.buffs.overcharge > 0 ? EFFECTS.overcharge.damage : 1);

export function stepIndustry(s: GameState, dt: number): void {
  deliver(s);
  for (const it of ITEMS) s.itemCd[it.id] = Math.max(0, s.itemCd[it.id] - dt);
  s.itemT = Math.max(0, s.itemT - dt);
  s.buffs.overcharge = Math.max(0, s.buffs.overcharge - dt);
  if (s.buffs.nanites > 0) {
    const pl = s.player;
    const step = Math.min(dt, s.buffs.nanites);
    s.buffs.nanites -= step;
    if (pl.dead <= 0) {
      const mh = maxHull(s.progress);
      pl.hull = Math.min(mh, pl.hull + (mh * EFFECTS.nanites.share * step) / EFFECTS.nanites.time);
    }
  }
}
