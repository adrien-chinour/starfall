/**
 * Repeatable content: station contracts, in-flight incidents and named elites. Rewards scale with the pilot's level:
 * XP as a share of the XP needed for the next level, credits per level. See docs/game-design.md.
 */

export type ContractKind = "bounty" | "named" | "salvage" | "delivery" | "survey";

/** Foes a contract can ask for, per zone (index in ZONES). */
export const ROSTER = [
  ["drone", "raider"],
  ["swarm", "raider", "drone"],
  ["stalker", "raider", "frigate"],
  ["lancer", "bomber", "jammer"],
  ["shard", "wraith"],
] as const;

export type HuntTarget = (typeof ROSTER)[number][number];

/** How many of a kind a bounty asks for: heavy foes come in small numbers. */
export const BOUNTY_GOAL: Record<HuntTarget, readonly [number, number]> = {
  drone: [6, 10],
  raider: [5, 8],
  swarm: [10, 16],
  stalker: [4, 6],
  frigate: [2, 3],
  lancer: [6, 10],
  bomber: [2, 3],
  jammer: [3, 4],
  shard: [8, 12],
  wraith: [4, 6],
};

/** Singular and plural names of hunted foes, for the board. */
export const TARGET_NAMES: Record<HuntTarget, readonly [string, string]> = {
  drone: ["drone", "drones"],
  raider: ["pillard", "pillards"],
  swarm: ["drone d'essaim", "drones d'essaim"],
  stalker: ["chasseur furtif", "chasseurs furtifs"],
  frigate: ["frégate de la Rouille", "frégates de la Rouille"],
  lancer: ["lancier", "lanciers"],
  bomber: ["bombardier", "bombardiers"],
  jammer: ["brouilleur", "brouilleurs"],
  shard: ["éclat", "éclats"],
  wraith: ["spectre", "spectres"],
};

/** Zones where wrecks can be salvaged. */
export const WRECK_ZONES = [1, 2, 3, 4] as const;

/** Outermost zone whose contracts go all around the ring: past it, no jump point serves the west yet. */
export const SPREAD_ZONE = 2;

export const CONTRACTS = {
  /** Prize and survey credits also pay for the way there: `perUnit` per unit from the station. */
  /** Offers on each station's board. */
  offers: 3,
  /** New offers, in credits per pilot level. */
  reroll: 15,
  bounty: { xp: 0.14, credits: 30, insignes: 0, parts: 0 },
  named: { xp: 0.22, credits: 55, insignes: 1, parts: 3, trigger: 900, perUnit: 0.04 },
  salvage: { xp: 0.12, credits: 35, insignes: 0, parts: 2 },
  /** Delivery credits: per level, plus per unit of distance between the two stations. */
  delivery: { xp: 0.1, credits: 20, insignes: 0, parts: 0, perUnit: 0.25, minDistance: 1500 },
  survey: { xp: 0.12, credits: 30, insignes: 0, parts: 1, points: 3, radius: 150, spacing: 600, perUnit: 0.04 },
} as const;

/** Named elites: a name per zone; one rises in a contract or, rarely, among roaming elites. */
export const NAMED = {
  /** Share of roaming elites that carry a name. */
  chance: 0.12,
  /** Hull of a named elite, over a plain elite's. */
  hull: 1.8,
  /** Loot on top of the usual: credits per level, parts, and a chance of an insignia. */
  credits: 30,
  parts: 2,
  insigne: 0.35,
  names: [
    ["Grinche", "Pique-Rouille", "Trois-Doigts", "La Fouine"],
    ["Mâchoire", "Vieux Clou", "Essaim-Roi", "Ferraille"],
    ["Cendre-Noire", "Silence", "Kessa la Rouge", "Le Borgne"],
    ["Lame-Grise", "Corvus", "Marteau", "Veuve Noire"],
    ["Écho", "Fêlure", "Prisme", "L'Absent"],
  ],
} as const;

export type IncidentKind = "distress" | "cache" | "ambush";

/** Random events in flight, rolled every `every` seconds spent out of safe zones. */
/** Contract kinds, as the board and the HUD name them. */
export const CONTRACT_NAMES = {
  bounty: "Prime",
  named: "Prime nommée",
  salvage: "Récupération",
  delivery: "Livraison",
  survey: "Relevé",
} as const;

/** In-flight incidents, as the HUD names them. */
export const INCIDENT_NAMES = { distress: "Signal de détresse", cache: "Cache d'épave", ambush: "Embuscade" } as const;

export const INCIDENTS = {
  every: 150,
  /** Chance that a roll starts something. */
  chance: 0.75,
  /** Distance from the ship where it happens. */
  near: 650,
  far: 900,
  distress: { share: 0.45, time: 100, arm: 700, credits: 40, parts: 2 },
  cache: { share: 0.35, time: 120, open: 60, trap: 0.35, credits: 25, scrap: 8, parts: 2 },
  ambush: { time: 90, range: 320, credits: 50, named: 0.25 },
  /** Flying this far from the incident gives it up. */
  leave: 1800,
} as const;
