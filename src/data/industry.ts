import type { GearSlot } from "./ships.ts";

/** Industry: mining, the station workshop, consumables and Mk V gear. See docs/game-design.md. */

export type OreKind = "ferrite" | "cendrite" | "iridium" | "abyssite";

export interface OreDef {
  kind: OreKind;
  name: string;
  /** Sale price at a station, credits per unit. */
  price: number;
  /** HUD color. */
  color: string;
}

export const ORES: readonly OreDef[] = [
  { kind: "ferrite", name: "Ferrite", price: 4, color: "#c9d2dc" },
  { kind: "cendrite", name: "Cendrite", price: 7, color: "#ff9a5c" },
  { kind: "iridium", name: "Iridium", price: 11, color: "#9fd0ff" },
  { kind: "abyssite", name: "Abyssite", price: 16, color: "#5ff2d6" },
];

export const oreDef = (k: OreKind): OreDef => ORES.find((o) => o.kind === k) ?? ORES[0];

/** Ore of the rocks of each zone, by zone index. */
export const ZONE_ORE: readonly OreKind[] = ["ferrite", "ferrite", "cendrite", "iridium", "abyssite"];

export const MINING = {
  /** Pilot level from which the mining laser works. */
  level: 3,
  baseTime: 2.5,
  /** Extra seconds per unit of rock radius. */
  timePerRadius: 1 / 30,
  /** Ore of one rock: min plus one unit per `perRadius` of radius. */
  min: 2,
  perRadius: 10,
  /** Seconds before a rock holds ore again. */
  cooldown: 300,
  /** XP per rock, times the zone level. */
  xp: 3,
} as const;

export type ItemId = "nanites" | "cell" | "overcharge" | "emp";

export interface Cost {
  credits?: number;
  scrap?: number;
  parts?: number;
  ore?: Partial<Record<OreKind, number>>;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  /** Short name for the HUD buttons. */
  short: string;
  effect: string;
  /** Pilot level from which the workshop makes it. */
  level: number;
  /** Most the pilot carries. */
  max: number;
  /** Seconds before it can be used again. */
  cooldown: number;
  cost: Cost;
  /** Real-time seconds to make one. */
  time: number;
}

export const ITEMS: readonly ItemDef[] = [
  {
    id: "nanites",
    name: "Nanites de réparation",
    short: "Nanites",
    effect: "réparent 40 % de la coque en 5 s",
    level: 3,
    max: 5,
    cooldown: 15,
    cost: { scrap: 20, ore: { ferrite: 8 } },
    time: 60,
  },
  {
    id: "cell",
    name: "Cellule de bouclier",
    short: "Cellule",
    effect: "recharge le bouclier d'un coup",
    level: 8,
    max: 5,
    cooldown: 20,
    cost: { scrap: 10, parts: 1, ore: { ferrite: 6, cendrite: 4 } },
    time: 90,
  },
  {
    id: "overcharge",
    name: "Surcharge de canons",
    short: "Surcharge",
    effect: "+50 % de dégâts pendant 12 s",
    level: 16,
    max: 3,
    cooldown: 30,
    cost: { parts: 2, ore: { cendrite: 6, iridium: 3 } },
    time: 180,
  },
  {
    id: "emp",
    name: "Charge IEM",
    short: "IEM",
    effect: "onde de 320 u : 25 % de la coque des ennemis touchés (4 % des boss)",
    level: 20,
    max: 3,
    cooldown: 30,
    cost: { parts: 3, ore: { iridium: 4, abyssite: 3 } },
    time: 240,
  },
];

export const itemDef = (id: ItemId): ItemDef => ITEMS.find((i) => i.id === id) ?? ITEMS[0];

export const EFFECTS = {
  nanites: { share: 0.4, time: 5 },
  overcharge: { damage: 1.5, time: 12 },
  emp: { radius: 320, share: 0.25, boss: 0.04 },
  /** Seconds between two uses of any item. */
  shared: 1,
} as const;

/** Mk V of a gear slot: made from a plan, once the slot is at Mk IV. */
export const MK5 = {
  cost: { credits: 12000, parts: 20, ore: { iridium: 25, abyssite: 20 } } satisfies Cost,
  /** Real-time seconds. */
  time: 1200,
} as const;

/** Where the Mk V plans come from: chance of a plan the pilot lacks. */
export const PLANS = { rover: 1, relic: 0.2, named: 0.04 } as const;

/** Pilot level from which plans drop (Mk IV needs the fifth grade). */
export const PLAN_LEVEL = 20;

export const PLAN_NAMES: Record<GearSlot, string> = {
  weapon: "Plan : Canons Mk V",
  shield: "Plan : Bouclier Mk V",
  engine: "Plan : Propulseurs Mk V",
  armor: "Plan : Blindage Mk V",
};

/** Workshop orders: one at a time, a batch of the same item. */
export const WORKSHOP = { batches: [1, 3] } as const;

/** What a station sells against credits, for the workshop. */
export type Good = "scrap" | "parts" | OreKind;

/**
 * Shop: a costly way out for seasoned pilots, never the easy one; beginners gather. It opens at `level` and asks
 * `perLevel` times the pilot's level times the sale price, as contracts pay per level. `lots`: units per purchase.
 */
export const SHOP = { level: 12, perLevel: 2, lots: [1, 5, 20] } as const;

/** Pilot level from which the shop sells an ore: that of the first recipe that needs it, once the shop is open. */
export const oreShopLevel = (k: OreKind): number =>
  Math.max(SHOP.level, Math.min(...ITEMS.filter((i) => (i.cost.ore as Cost["ore"])?.[k]).map((i) => i.level)));
