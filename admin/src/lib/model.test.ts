import { describe, expect, it } from "vite-plus/test";
import { EventStore } from "../../../server/events.ts";
import { report } from "../../../server/stats.ts";
import { QUEST } from "../../../src/data/quest.ts";
import { DAY, flight, pct, secs } from "./format.ts";
import { causeName, dailySeries, missionRows, peak, questRoute, watchList, type Report } from "./model.ts";

const NOW = 20_000 * DAY + 15 * 3_600_000;
const empty = (): Report => {
  const db = new EventStore(":memory:");
  const r = report(db, 0);
  db.close();
  return r;
};

describe("admin dashboard model", () => {
  it("shows every UTC day the period touches, empty days at zero, oldest first", () => {
    // 7 days back from 15:00 starts at 15:00 seven days ago: 8 UTC days, the first one partly.
    const points = dailySeries([{ day: 19_999, devices: 3, sessions: 5 }], 7, NOW);
    expect(points).toHaveLength(8);
    expect(points[0].day).toBe(19_993);
    expect(points[7].day).toBe(20_000);
    expect(points[6]).toMatchObject({ day: 19_999, devices: 3, sessions: 5 });
    expect(points[7]).toMatchObject({ devices: 0, sessions: 0 });
    expect(dailySeries([], 1, NOW).map((p) => p.day)).toEqual([19_999, 20_000]);
    expect(peak(points, "devices")?.day).toBe(19_999);
    expect(peak(dailySeries([], 7, NOW), "devices")).toBeNull();
  });

  it("lays the quest out zone by zone, in the game's order, with deaths per zone", () => {
    const r: Report = {
      ...empty(),
      missions: [
        { id: "2.1", players: 4, medianMinutes: 9, medianDeaths: 1 },
        { id: "1.1", players: 9, medianMinutes: 5, medianDeaths: 0 },
        { id: "9.9", players: 1, medianMinutes: 1, medianDeaths: 0 },
      ],
      deathsByZone: [{ zone: "Champ de débris", deaths: 12 }],
    };
    const legs = questRoute(r);
    expect(legs.map((l) => l.zone)).toEqual([
      "Ceinture d'Origine",
      "Champ de débris",
      "Nébuleuse Cendre",
      "Frontière",
      "L'Abysse",
    ]);
    expect(legs.reduce((n, l) => n + l.missions.length, 0)).toBe(QUEST.length);
    expect(legs[0].missions[0]).toMatchObject({ id: "1.1", name: "Premier vol", players: 9 });
    expect(legs[0].players).toBe(9);
    expect(legs[1]).toMatchObject({ players: 4, deaths: 12, color: "#5fd38d" });
    expect(legs[4]).toMatchObject({ players: 0, deaths: 0 });
    // The table keeps a mission the game no longer has, last, named by its id.
    expect(missionRows(r).map((m) => [m.id, m.name])).toEqual([
      ["1.1", "Premier vol"],
      ["2.1", "Le cimetière"],
      ["9.9", "9.9"],
    ]);
  });

  it("names causes of death as the game does", () => {
    expect(causeName("raider")).toBe("Pillard");
    expect(causeName("inconnu")).toBe("Cause inconnue");
    expect(causeName(null)).toBe("Cause inconnue");
    expect(causeName("nouveau")).toBe("nouveau");
  });

  it("flags errors, slow frames, a hard mission and a boss few beat, most serious first", () => {
    expect(watchList(empty())).toEqual([]);
    const r: Report = {
      ...empty(),
      errors: [
        { msg: "TypeError: x is undefined", count: 55 },
        { msg: "autre", count: 1 },
      ],
      perf: { samples: 40, medianFps: 41, slowShare: 0.25, qualityDown: 3 },
      missions: [
        { id: "3.4", players: 6, medianMinutes: 9, medianDeaths: 3 },
        { id: "1.1", players: 2, medianMinutes: 5, medianDeaths: 8 },
      ],
      bosses: [
        { name: "Le Hurlant", spawns: 10, kills: 2, medianSeconds: 200 },
        { name: "« Croc »", spawns: 10, kills: 9, medianSeconds: 60 },
      ],
    };
    const w = watchList(r);
    expect(w.map((x) => x.level)).toEqual(["critical", "warning", "warning", "info"]);
    expect(w[0]).toMatchObject({ title: "56 erreurs du jeu", view: "technique" });
    expect(w[0].detail).toContain("TypeError: x is undefined");
    expect(w[1].title).toBe(`${pct(0.25)} des mesures sous 40 images/s`);
    // 1.1 has more deaths, but too few players to say anything.
    expect(w[2].title).toBe("Mission 3.4 « Les balises » : 3 morts en médiane");
    expect(w[3].title).toBe("Le Hurlant : vaincu 2 fois sur 10");
    // Under the thresholds: nothing.
    expect(watchList({ ...r, errors: [], perf: { ...r.perf, slowShare: 0.1 }, missions: [], bosses: [] })).toEqual([]);
  });

  it("writes durations the French way", () => {
    expect(pct(0.25)).toBe("25\u202f%");
    expect(flight(30)).toBe("30\u202fmin");
    expect(flight(90)).toBe("1,5\u202fh");
    expect(secs(75)).toBe("75\u202fs");
    expect(secs(125)).toBe("2\u202fmin\u202f05");
  });
});
