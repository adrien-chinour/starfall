import type { Vec } from "../core/math.ts";
import {
  CARRIERES,
  CARRIERES_RELAY,
  CIMETIERE,
  CIMETIERE_RELAY,
  FIEF_POSTS,
  FIEFS_AT,
  FIEFS_RELAY,
  ORAGE,
  ORAGE_RELAY,
  type DestId,
  type FiefId,
} from "./quest.ts";

/**
 * Regions of the west: places drawn by hand in the rings the quest never crosses, each with its own jump relay to
 * reactivate. See docs/game-design.md, « Régions de l'ouest ».
 */

export type RegionId = "carrieres" | "cimetiere" | "fiefs" | "orage";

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
  {
    id: "fiefs",
    name: "Fiefs de la Rouille",
    hint: "quatre postes à prendre, puis à défendre",
    at: FIEFS_AT,
    radius: 4200,
    color: "#ff8a5c",
    relay: FIEFS_RELAY,
    dest: "fiefs",
  },
  {
    id: "orage",
    name: "L'Orage",
    hint: "bouclier coupé, abritez-vous sous les paratonnerres",
    at: ORAGE,
    radius: 4200,
    color: "#c792ea",
    relay: ORAGE_RELAY,
    dest: "orage",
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

/** A post of the Rust: its chief (a named elite), and who guards it. */
export interface Fief {
  id: FiefId;
  at: Vec;
  /** `hull`: on top of a named elite's, so that a small ship still holds a post. */
  chief: { type: "raider" | "stalker" | "frigate"; name: string; hull: number };
  turrets: number;
  guards: readonly ("raider" | "stalker")[];
}

export const FIEFS: readonly Fief[] = [
  {
    id: "ecluse",
    at: FIEF_POSTS.ecluse,
    chief: { type: "raider", name: "Vieux Varan", hull: 4 },
    turrets: 2,
    guards: ["raider", "raider", "raider"],
  },
  {
    id: "grandclou",
    at: FIEF_POSTS.grandclou,
    chief: { type: "stalker", name: "La Soudure", hull: 4 },
    turrets: 3,
    guards: ["raider", "raider", "stalker"],
  },
  {
    id: "scorie",
    at: FIEF_POSTS.scorie,
    chief: { type: "frigate", name: "Grande-Gueule", hull: 2.2 },
    turrets: 3,
    guards: ["raider", "raider", "stalker"],
  },
  {
    id: "briselame",
    at: FIEF_POSTS.briselame,
    chief: { type: "frigate", name: "Mère Cendrier", hull: 2.2 },
    turrets: 4,
    guards: ["raider", "raider", "stalker", "stalker"],
  },
];

export const FIEF = {
  /** The garrison rises when the ship comes this close, and goes back whole past `leave`. */
  wake: 1500,
  leave: 1950,
  /** Distance of the garrison's turrets from the middle of the post, and of its ships. */
  turrets: 300,
  ships: 210,
  /** Garrison down: stay this close for this long to take the post. */
  radius: 330,
  time: 6,
  /** Taking a post: insignia, and credits per level of the zone. */
  take: { insignes: 1, credits: 60 },
  /** Tribute: credits per hour and per pilot level for each post held, over at most `hours`; `all` once all are. */
  tribute: { perLevel: 8, hours: 8, all: 1.5 },
  /** Flight time between two assaults on a post held, and how long the pilot has to get there. */
  assault: { every: 1200, time: 240, near: 900, distance: 720, insignes: 2, credits: 50 },
} as const;

/** The two waves of an assault. */
export const ASSAULT_WAVES = [
  ["raider", "raider", "raider", "stalker"],
  ["frigate", "raider", "raider", "stalker"],
] as const;

/** From the heart of the Storm: `u` toward the relay, `v` across. */
const inStorm = (u: number, v: number): Vec => {
  const d = Math.hypot(ORAGE_RELAY.x - ORAGE.x, ORAGE_RELAY.y - ORAGE.y);
  const c = (ORAGE_RELAY.x - ORAGE.x) / d;
  const s = (ORAGE_RELAY.y - ORAGE.y) / d;
  return { x: Math.round(ORAGE.x + c * u - s * v), y: Math.round(ORAGE.y + s * u + c * v) };
};

/** Lightning rods: the shelters one hops between, from the relay to the heart. */
export const RODS: readonly Vec[] = [
  inStorm(3500, 0),
  inStorm(2500, 650),
  inStorm(2300, -800),
  inStorm(1200, 200),
  inStorm(900, -1500),
  inStorm(700, 1700),
  inStorm(0, -200),
  inStorm(-900, 900),
  inStorm(-1100, -900),
  inStorm(-2200, 100),
];

/** Where relics can surface: deep in, always out of the rods' reach. */
export const STORM_SPOTS: readonly Vec[] = [
  inStorm(300, 800),
  inStorm(-600, -350),
  inStorm(-1700, 750),
  inStorm(-1900, -1000),
  inStorm(-100, -1400),
  inStorm(-400, 1750),
];

export const STORM = {
  /** Inside this distance of a rod, the shield recharges and no lightning falls. */
  shelter: 240,
  /** Seconds between two volleys at the edge, less `rush` at the heart. */
  every: 3.4,
  rush: 1.2,
  /** Seconds between the mark on the ground and the strike, and its reach. */
  warn: 1.3,
  radius: 120,
  /** Strikes of a volley: the first where the ship will be, give or take `aim`, the others around. */
  strikes: 3,
  aim: 50,
  /** Damage: times the foe scale of the place for the ship, share of the hull for foes. */
  damage: 4,
  foes: 0.3,
  /** Relics up each day; stay this close for this long. */
  relics: 3,
  reach: 140,
  time: 7,
  loot: { insignes: 2, credits: 40, parts: 4, xp: 0.12 },
} as const;
