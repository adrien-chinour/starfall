import { describe, expect, it } from "vite-plus/test";
import { GRADES, LIVERY_GRADE } from "./grades.ts";
import { ESCORT } from "./tuning.ts";
import { gradeUnlocks, UNLOCK_LEVELS } from "./unlocks.ts";

describe("grade unlocks", () => {
  it("gives every promotion something the game really has", () => {
    for (let i = 1; i < GRADES.length; i++) expect(gradeUnlocks(i), GRADES[i].name).not.toEqual([]);
  });

  it("keeps every announced level gate on a grade level, so no unlock goes unannounced", () => {
    const levels = GRADES.map((g) => g.level);
    for (const lv of UNLOCK_LEVELS) expect(levels).toContain(lv);
  });

  it("reads ships, zones, gear, items and perks from their tables", () => {
    expect(gradeUnlocks(1)).toEqual(["laser minier", "Atelier", "nanites de réparation"]);
    expect(gradeUnlocks(2)).toEqual(["Faucon", "Champ de débris", "sondes d'exploration"]);
    expect(gradeUnlocks(4)).toEqual(["Bastion", "Nébuleuse Cendre", "équipement Mk IV", "Boutique"]);
    expect(gradeUnlocks(ESCORT.grades[0])).toEqual(["surcharge de canons", "drone d'escorte"]);
    expect(gradeUnlocks(6)).toEqual(["Héron", "charge IEM", "plans Mk V"]);
    expect(gradeUnlocks(ESCORT.grades[1])).toEqual(["second drone d'escorte"]);
    expect(gradeUnlocks(LIVERY_GRADE)).toEqual(["Éclipse", "livrée dorée"]);
  });
});
