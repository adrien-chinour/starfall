/**
 * What the dashboard shows, derived from the server's report: pure functions, no React, tested in model.test.ts.
 * Names and colours come from the game's own tables (src/data), so the page reads like the game.
 */
import type { AdminReport } from "../../../server/admin.ts";
import type { Report } from "../../../server/stats.ts";
import { FOE_NAMES } from "../../../src/data/foes.ts";
import { CHAPTERS, QUEST } from "../../../src/data/quest.ts";
import { ZONES } from "../../../src/data/zones.ts";
import { DAY, dayLong, dayShort, int, pct, plural } from "./format.ts";

export type { AdminReport, Report };

export type View = "apercu" | "joueurs" | "progression" | "combat" | "contenu" | "technique" | "sauvegardes";

export interface DayPoint {
  day: number;
  /** 24/12 */
  label: string;
  /** mer. 24 déc. */
  date: string;
  devices: number;
  sessions: number;
}

/**
 * Every UTC day the period touches, empty days included, oldest first. The period runs from `days` days before now,
 * so its first day is only counted from that hour on: 8 days for 7, 2 for the last 24 hours.
 */
export function dailySeries(daily: Report["daily"], days: number, now: number): DayPoint[] {
  const first = Math.floor((now - days * DAY) / DAY);
  const last = Math.floor(now / DAY);
  const by = new Map(daily.map((d) => [d.day, d]));
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const day = first + i;
    const d = by.get(day);
    return { day, label: dayShort(day), date: dayLong(day), devices: d?.devices ?? 0, sessions: d?.sessions ?? 0 };
  });
}

/** The busiest day, or null when nobody played. */
export function peak(points: DayPoint[], metric: "devices" | "sessions"): DayPoint | null {
  let best: DayPoint | null = null;
  for (const p of points) if (p[metric] > 0 && (!best || p[metric] > best[metric])) best = p;
  return best;
}

export interface MissionPoint {
  id: string;
  name: string;
  chapter: number;
  players: number;
  medianMinutes: number;
  medianDeaths: number;
}

export interface Leg {
  chapter: number;
  /** Chapter title: Le cadet */
  title: string;
  zone: string;
  color: string;
  missions: MissionPoint[];
  /** The most players who finished one of its missions in the period. */
  players: number;
  /** Deaths in the zone. */
  deaths: number;
}

/** The quest, chapter by chapter, in the game's order: missions finished in the period and deaths in each zone. */
export function questRoute(r: Report): Leg[] {
  const done = new Map(r.missions.map((m) => [m.id, m]));
  const deaths = new Map(r.deathsByZone.map((d) => [d.zone, d.deaths]));
  return CHAPTERS.map((c, i) => {
    const chapter = i + 1;
    const zone = ZONES[i];
    const missions = QUEST.filter((m) => m.chapter === chapter).map((m) => {
      const d = done.get(m.id);
      return {
        id: m.id,
        name: m.name,
        chapter,
        players: d?.players ?? 0,
        medianMinutes: d?.medianMinutes ?? 0,
        medianDeaths: d?.medianDeaths ?? 0,
      };
    });
    return {
      chapter,
      title: c.name,
      zone: zone?.name ?? c.zone,
      color: zone?.color ?? "var(--chart-1)",
      missions,
      players: Math.max(0, ...missions.map((m) => m.players)),
      deaths: deaths.get(zone?.name ?? c.zone) ?? 0,
    };
  });
}

/** Missions of the report in the game's order; ids the game no longer knows go last, named by their id. */
export function missionRows(r: Report): (MissionPoint & { zone: string; color: string })[] {
  const order = new Map(QUEST.map((m, i) => [m.id, i]));
  return [...r.missions]
    .sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9) || a.id.localeCompare(b.id))
    .map((m) => {
      const q = QUEST.find((x) => x.id === m.id);
      const zone = q ? ZONES[q.chapter - 1] : undefined;
      return {
        ...m,
        name: q?.name ?? m.id,
        chapter: q?.chapter ?? 0,
        zone: zone?.name ?? "—",
        color: zone?.color ?? "var(--muted-foreground)",
      };
    });
}

export const zoneColor = (name: string): string | undefined => ZONES.find((z) => z.name === name)?.color;

/** A cause of death as the player reads it: the enemy's name. */
export function causeName(by: string | null): string {
  if (!by || by === "inconnu" || by === "null") return "Cause inconnue";
  return (FOE_NAMES as Record<string, string>)[by] ?? by;
}

const CLOUD: Record<string, string> = {
  cloud_on: "Sauvegarde en ligne activée",
  cloud_link: "Code de liaison créé",
  cloud_claim: "Code saisi sur un autre appareil",
  cloud_resolve: "Conflit tranché par le joueur",
};
export const cloudName = (type: string): string => CLOUD[type] ?? type;

export type Level = "critical" | "warning" | "info";

export interface Watch {
  level: Level;
  title: string;
  detail: string;
  view: View;
}

const RANK: Record<Level, number> = { critical: 0, warning: 1, info: 2 };
const clip = (s: string, n = 96): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * What deserves a look in the period, most serious first. Thresholds:
 * - errors: any; serious from 50;
 * - frame rate: 15 % of the measures under 40 images/s or more, on 10 measures at least;
 * - a mission: 2 deaths or more in median, finished by 3 players at least (the hardest one only);
 * - a boss: beaten in fewer than 3 fights out of 10, met 5 times at least.
 */
export function watchList(r: Report): Watch[] {
  const out: Watch[] = [];
  const errors = r.errors.reduce((n, e) => n + e.count, 0);
  if (errors > 0) {
    const top = r.errors[0];
    out.push({
      level: errors >= 50 ? "critical" : "warning",
      title: `${plural(errors, "erreur")} du jeu`,
      detail: `La plus fréquente (${int(top.count)} fois) : ${clip(top.msg)}`,
      view: "technique",
    });
  }
  if (r.perf.samples >= 10 && r.perf.slowShare >= 0.15)
    out.push({
      level: "warning",
      title: `${pct(r.perf.slowShare)} des mesures sous 40 images/s`,
      detail: `Médiane ${int(r.perf.medianFps)} images/s, ${plural(r.perf.qualityDown, "baisse")} de résolution.`,
      view: "technique",
    });
  const hard = r.missions
    .filter((m) => m.players >= 3 && m.medianDeaths >= 2)
    .sort((a, b) => b.medianDeaths - a.medianDeaths)[0];
  if (hard) {
    const q = QUEST.find((m) => m.id === hard.id);
    out.push({
      level: "warning",
      title: `Mission ${hard.id}${q ? ` « ${q.name} »` : ""} : ${plural(hard.medianDeaths, "mort")} en médiane`,
      detail: `Sur ${plural(hard.players, "joueur")} qui l'ont terminée.`,
      view: "progression",
    });
  }
  for (const b of r.bosses)
    if (b.spawns >= 5 && b.kills / b.spawns < 0.3)
      out.push({
        level: "info",
        title: `${b.name} : vaincu ${plural(b.kills, "fois", "fois")} sur ${int(b.spawns)}`,
        detail: "Peu de joueurs en viennent à bout.",
        view: "progression",
      });
  return out.sort((a, b) => RANK[a.level] - RANK[b.level]);
}

/** Sum of a list's values. */
export const total = <T>(rows: readonly T[], value: (r: T) => number): number => rows.reduce((n, r) => n + value(r), 0);
