import type { Vec } from "../core/math.ts";
import { CARRIERES, CIMETIERE, CIMETIERE_RELAY, CARRIERES_RELAY, type DestId } from "./quest.ts";

/**
 * Regions of the west: places drawn by hand in the rings the quest never crosses, each with its own jump relay to
 * reactivate. See docs/game-design.md, « Régions de l'ouest ».
 */

export type RegionId = "carrieres" | "cimetiere";

export interface Region {
  id: RegionId;
  name: string;
  /** Said when the ship enters. */
  hint: string;
  at: Vec;
  radius: number;
  /** Map color. */
  color: string;
  relay: Vec;
  dest: DestId;
}

export const REGIONS: readonly Region[] = [
  {
    id: "carrieres",
    name: "Les Carrières",
    hint: "filons riches, mais le laser s'entend de loin",
    at: CARRIERES,
    radius: 1850,
    color: "#ffb74d",
    relay: CARRIERES_RELAY,
    dest: "carrieres",
  },
  {
    id: "cimetiere",
    name: "Cimetière de la Flotte",
    hint: "croiseurs brisés, tourelles encore actives",
    at: CIMETIERE,
    radius: 3000,
    color: "#9fb4d6",
    relay: CIMETIERE_RELAY,
    dest: "cimetiere",
  },
];

/** A dead relay wakes once the ship has stayed `time` seconds within `radius`; its signal draws `foes` raiders. */
export const WEST_RELAY = { radius: 220, time: 8, foes: 3, distance: 620 } as const;

export const QUARRY = {
  /** The ring of large rocks around the trading post, and its opening toward Origine (half-angle, rad). */
  inner: 950,
  outer: 1800,
  gate: 0.32,
  big: 34,
  small: 45,
  veins: 10,
  /** A vein gives this many times the ore of a plain rock, and takes longer to fill again (s). */
  veinYield: 3,
  veinCooldown: 600,
  /** Ore sold at the trading post, over the usual price. */
  oreBonus: 1.25,
} as const;

/** The laser's noise in the Quarries: at 1, raiders come. It fades with time. */
export const NOISE = { vein: 0.55, rock: 0.2, fade: 1 / 90, warn: 0.5, raiders: 3, distance: 620 } as const;

/** A colonial cruiser of the Fleet, broken in two. */
export interface Cruiser {
  name: string;
  at: Vec;
  /** Heading of the whole ship before it broke, rad. */
  a: number;
  /** How far each half has turned since, rad. */
  twist: number;
}

const from = (dx: number, dy: number): Vec => ({ x: CIMETIERE.x + dx, y: CIMETIERE.y + dy });

export const CRUISERS: readonly Cruiser[] = [
  { name: "Téméraire", at: from(0, 0), a: 0.3, twist: 0.22 },
  { name: "Aurore", at: from(1500, -500), a: 1.9, twist: -0.3 },
  { name: "Intrépide", at: from(-1400, 700), a: -0.6, twist: 0.35 },
  { name: "Albatros", at: from(400, 1700), a: 2.6, twist: -0.18 },
  { name: "Vaillant", at: from(-300, -1700), a: 1.2, twist: 0.28 },
  { name: "Concorde", at: from(-2100, -1100), a: 0.1, twist: -0.35 },
  { name: "Sirius", at: from(1700, -2000), a: -1, twist: 0.2 },
];

export const CRUISER = {
  /** From the break to the middle of each half: leaves about 230 u to fly through. */
  offset: 325,
  /** Middle of the circles that make a half solid, along its axis, and their size as rocks. */
  hull: [-150, -50, 50, 150],
  r: 73,
  /** Loot of a cargo bay, over a plain wreck's, and seconds of beam. */
  scrap: 2.5,
  parts: 4,
  time: 6,
  debris: 70,
} as const;

/** The two halves of a cruiser: bow (side 1) and stern (side -1). */
export function cruiserHalf(c: Cruiser, side: 1 | -1): Vec & { a: number } {
  return {
    x: c.at.x + Math.cos(c.a) * CRUISER.offset * side,
    y: c.at.y + Math.sin(c.a) * CRUISER.offset * side,
    a: c.a + c.twist * side,
  };
}

/** The wreck of the week: searched once, for insignia, credits, parts and a chance of a Mk V plan. */
export const WEEKLY = { insignes: 4, credits: 60, parts: 6, guards: 3 } as const;

/** Week number of a local day number, Monday first; 0 when the day is unknown. */
export const weekOf = (day: number): number => (day > 0 ? Math.floor((day + 3) / 7) : 0);

/** Which cruiser holds something this week: never the same one twice in a row. */
export const weeklyCruiser = (day: number): number => (weekOf(day) * 3) % CRUISERS.length;
