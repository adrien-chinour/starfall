/**
 * Long-run content: daily missions and roaming bosses. Rewards scale with the pilot's level. See
 * docs/game-design.md, « Journalières et boss errants ».
 */

export type DailyKind =
  | "hunt"
  | "elite"
  | "named"
  | "salvage"
  | "incident"
  | "contract"
  | "travel"
  | "scrap"
  | "explore"
  | "mine"
  | "craft";

export interface DailySpec {
  kind: DailyKind;
  /** Pilot level from which it can be drawn. */
  level: number;
  /** Needs the salvage beam. */
  beam?: boolean;
  /** Goal range, before the level bonus. */
  goal: readonly [number, number];
  /** Extra goal per pilot level (scrap, distance). */
  perLevel?: number;
  /** Text, `{n}` standing for the goal. */
  text: string;
}

export const DAILY_POOL: readonly DailySpec[] = [
  { kind: "hunt", level: 1, goal: [20, 30], text: "Abattre {n} ennemis" },
  { kind: "elite", level: 4, goal: [2, 4], text: "Abattre {n} élites" },
  { kind: "named", level: 6, goal: [1, 1], text: "Abattre un élite nommé" },
  { kind: "salvage", level: 1, beam: true, goal: [4, 6], text: "Vider {n} épaves au rayon" },
  { kind: "incident", level: 3, goal: [2, 2], text: "Mener à bien {n} incidents en vol" },
  { kind: "contract", level: 1, goal: [2, 3], text: "Remplir {n} contrats" },
  { kind: "travel", level: 1, goal: [15000, 15000], perLevel: 400, text: "Parcourir {n} u" },
  { kind: "scrap", level: 1, goal: [60, 60], perLevel: 12, text: "Ramasser {n} ferrailles" },
  { kind: "explore", level: 5, goal: [2, 2], text: "Décoder {n} sites cachés" },
  { kind: "mine", level: 3, goal: [30, 40], perLevel: 1, text: "Extraire {n} unités de minerai" },
  { kind: "craft", level: 3, goal: [1, 1], text: "Lancer une fabrication à l'Atelier" },
];

export const DAILY = {
  count: 3,
  /** Each daily: insignia, credits per level, XP as a share of the next level's. */
  insignes: 2,
  credits: 25,
  xp: 0.08,
  /** All three done: as many extra insignia as days in a row, up to this. */
  streakCap: 7,
} as const;

/** A roaming boss: one per zone, met again and again once the zone's chapter is over. */
export const ROVERS = {
  /** Flight time in the zone, out of safe zones, between two rolls; chance that a roll raises one. */
  every: 240,
  chance: 0.5,
  /** Hull over a plain elite's, model and hit size, level over the zone's. */
  hull: 6,
  scale: 1.6,
  level: 3,
  escorts: 3,
  /** Distance from the ship where it shows up, and where it gives up the chase. */
  near: 750,
  far: 1000,
  leash: 3200,
  credits: 120,
  parts: 8,
  insignes: [2, 3, 3, 4, 5],
  bosses: [
    { type: "raider", name: "Le Rôdeur" },
    { type: "raider", name: "Croc-de-Fer" },
    { type: "stalker", name: "La Veuve de Cendre" },
    { type: "lancer", name: "Le Margrave" },
    { type: "wraith", name: "L'Écho noir" },
  ],
} as const;
