import { EXPLORE } from "./exploration.ts";
import { GRADES, LIVERY_GRADE, ZONE_GRADES } from "./grades.ts";
import { ITEMS, MINING, PLAN_LEVEL, SHOP } from "./industry.ts";
import { GEAR_TIERS, SHIPS } from "./ships.ts";
import { ESCORT } from "./tuning.ts";
import { ZONES } from "./zones.ts";

const lower = (s: string): string => s[0].toLowerCase() + s.slice(1);

/**
 * What a grade opens, read from the content tables: the promotion banner and the hangar never promise what the game
 * lacks. A level gate that falls between two grades would go unannounced: a test keeps them on grade levels.
 */
export function gradeUnlocks(i: number): string[] {
  const lv = GRADES[i].level;
  const out: string[] = [];
  for (const s of SHIPS) if (s.grade === i) out.push(s.name);
  ZONE_GRADES.forEach((g, z) => {
    if (g === i) out.push(ZONES[z].name);
  });
  for (const t of GEAR_TIERS) if (t.grade === i && t.credits > 0) out.push(`équipement ${t.name}`);
  if (MINING.level === lv) out.push("laser minier");
  if (Math.min(...ITEMS.map((it) => it.level)) === lv) out.push("Atelier");
  for (const it of ITEMS) if (it.level === lv) out.push(lower(it.name));
  if (SHOP.level === lv) out.push("Boutique");
  if (EXPLORE.level === lv) out.push("sondes d'exploration");
  if (PLAN_LEVEL === lv) out.push("plans Mk V");
  if (ESCORT.grades[0] === i) out.push("drone d'escorte");
  if (ESCORT.grades[1] === i) out.push("second drone d'escorte");
  if (LIVERY_GRADE === i) out.push("livrée dorée");
  return out;
}

/** Level gates of the content gradeUnlocks announces, to keep them on grade levels. */
export const UNLOCK_LEVELS: readonly number[] = [
  MINING.level,
  EXPLORE.level,
  PLAN_LEVEL,
  SHOP.level,
  ...ITEMS.map((it) => it.level),
];
