import { gradeAt } from "../data/grades.ts";
import { GEAR, GEAR_TIERS, gearDef, shipClass, type GearSlot, type GunMount, type ShipId } from "../data/ships.ts";
import { boltDamage, PLAYER } from "../data/tuning.ts";
import type { Progress } from "./state.ts";

/** What the pilot flies right now: the ship's class, scaled by the pilot's level and the installed gear. */
export interface ShipStats {
  maxHull: number;
  maxShield: number;
  shieldRegen: number;
  /** Damage of one bolt. */
  damage: number;
  cooldown: number;
  guns: readonly GunMount[];
  bolts: 1 | 2;
  lockRange: number;
  speed: number;
  accel: number;
  turn: number;
  /** Seconds of afterburner on a full gauge. */
  boost: number;
  radius: number;
  /** Length of the hull, u. */
  length: number;
}

const bonus = (p: Progress, slot: GearSlot): number => 1 + (p.gear[slot] ?? 0) * gearDef(slot).per;

export function shipStats(p: Progress): ShipStats {
  const c = shipClass(p.ship);
  const engine = bonus(p, "engine");
  const thrust = 1 + (p.gear.engine ?? 0) * 0.1;
  return {
    maxHull: Math.round((PLAYER.baseHull + (p.level - 1) * PLAYER.hullPerLevel) * c.hull * bonus(p, "armor")),
    maxShield: Math.round((PLAYER.baseShield + (p.level - 1) * PLAYER.shieldPerLevel) * c.shield * bonus(p, "shield")),
    shieldRegen: PLAYER.shieldRegen * c.shield * bonus(p, "shield"),
    damage: boltDamage(p.level) * c.damage * bonus(p, "weapon"),
    cooldown: c.cooldown,
    guns: c.guns,
    bolts: c.bolts,
    lockRange: c.lockRange,
    speed: c.speed * engine,
    accel: c.accel * thrust,
    turn: c.turn * thrust,
    boost: c.boost * thrust,
    radius: c.radius,
    length: c.length,
  };
}

export const maxHull = (p: Progress): number => shipStats(p).maxHull;
export const maxShield = (p: Progress): number => shipStats(p).maxShield;

/** Damage per second of the ship, for the station panels. */
export const dps = (st: ShipStats): number => (st.damage * st.guns.length * st.bolts) / st.cooldown;

export type BuyCheck = { ok: true } | { ok: false; why: string };

/** Whether the pilot may buy a ship: grade, insignia, credits. */
export function canBuyShip(p: Progress, id: ShipId): BuyCheck {
  const c = shipClass(id);
  if (p.ships.includes(id)) return { ok: false, why: "Déjà au hangar" };
  if (gradeAt(p.level) < c.grade) return { ok: false, why: "Grade insuffisant" };
  if (p.insignes < c.insignes) return { ok: false, why: `${c.insignes} insignes requis` };
  if (p.credits < c.credits) return { ok: false, why: "Crédits insuffisants" };
  return { ok: true };
}

/** Next level of a gear slot, or null when it is maxed. */
export function nextGear(p: Progress, slot: GearSlot): { level: number; credits: number; grade: number } | null {
  const level = (p.gear[slot] ?? 0) + 1;
  const tier = GEAR_TIERS[level];
  return tier ? { level, credits: tier.credits, grade: tier.grade } : null;
}

export function canBuyGear(p: Progress, slot: GearSlot): BuyCheck {
  const n = nextGear(p, slot);
  if (!n) return { ok: false, why: "Niveau maximal" };
  if (GEAR_TIERS[n.level].craft) return { ok: false, why: "Mk V : à fabriquer à l'Atelier, sur plan" };
  if (gradeAt(p.level) < n.grade) return { ok: false, why: "Grade insuffisant" };
  if (p.credits < n.credits) return { ok: false, why: "Crédits insuffisants" };
  return { ok: true };
}

export const GEAR_SLOTS: readonly GearSlot[] = GEAR.map((g) => g.id);
