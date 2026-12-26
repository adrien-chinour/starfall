export interface Grade {
  name: string;
  level: number;
}

/** What each grade opens is read from the content tables: see gradeUnlocks in unlocks.ts. */
export const GRADES: readonly Grade[] = [
  { name: "Cadet", level: 1 },
  { name: "Enseigne", level: 3 },
  { name: "Lieutenant", level: 5 },
  { name: "Capitaine", level: 8 },
  { name: "Commandant", level: 12 },
  { name: "Capitaine de frégate", level: 16 },
  { name: "Capitaine de vaisseau", level: 20 },
  { name: "Commodore", level: 25 },
  { name: "Contre-amiral", level: 30 },
  { name: "Amiral", level: 40 },
];

export const gradeAt = (lv: number): number => GRADES.reduce((g, x, i) => (lv >= x.level ? i : g), 0);

/** Grade (index in GRADES) that opens each of the first zones to free flight; the next ones open with the quest. */
export const ZONE_GRADES: readonly number[] = [0, 2, 4];

/** Grade from which the pilot's ships and escort drones wear the gold livery. */
export const LIVERY_GRADE = 9;
