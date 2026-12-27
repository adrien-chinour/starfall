/**
 * The dashboard's reading of the server's insights (server/insights.ts): pure functions, tested in insights.test.ts.
 * Names come from the game's own tables, so the page reads like the game.
 */
import type { Insights } from "../../../server/insights.ts";
import { CONTRACT_NAMES, INCIDENT_NAMES } from "../../../src/data/contracts.ts";
import { SITES_KINDS } from "../../../src/data/exploration.ts";
import { ITEMS, ORES } from "../../../src/data/industry.ts";
import { QUEST } from "../../../src/data/quest.ts";
import { SHIPS } from "../../../src/data/ships.ts";
import { ZONES, zoneIndexAt } from "../../../src/data/zones.ts";

export type { Insights };

/**
 * Change from the period before, as a share (0.12 for +12 %). Null when there is nothing to compare with: the
 * period before had none, or its data has already been purged.
 */
export function change(now: number, before: number | undefined): number | null {
  if (before === undefined || before <= 0) return null;
  return now / before - 1;
}

export interface Retention {
  /** Players whose next day has come, and those of them seen again that day. */
  d1: { players: number; back: number } | null;
  d7: { players: number; back: number } | null;
}

/** Players seen again the next day and on the seventh, over the cohorts whose day has come. */
export function retention(cohorts: Insights["cohorts"]): Retention {
  const sum = (key: "d1" | "d7") => {
    const ready = cohorts.filter((c) => c[key] !== null);
    if (!ready.length) return null;
    return { players: ready.reduce((n, c) => n + c.players, 0), back: ready.reduce((n, c) => n + (c[key] ?? 0), 0) };
  };
  return { d1: sum("d1"), d7: sum("d7") };
}

export interface Step {
  key: string;
  label: string;
  /** Chapter of a mission, 0 for the first two steps. */
  chapter: number;
  players: number;
  /** Share of the new players. */
  share: number;
  /** Players lost since the step before. */
  lost: number;
}

/**
 * How far the period's new players got: arrived, flew, then each mission of the quest in its order, up to the
 * furthest one any of them finished. Missions the game no longer knows are left out.
 */
export function funnel(f: Insights["funnel"]): Step[] {
  const done = new Map(f.missions.map((m) => [m.id, m.players]));
  let last = -1;
  QUEST.forEach((m, i) => {
    if ((done.get(m.id) ?? 0) > 0) last = i;
  });
  const raw = [
    { key: "new", label: "Nouveaux joueurs", chapter: 0, players: f.players },
    { key: "flew", label: "Ont pris les commandes", chapter: 0, players: f.flew },
    ...QUEST.slice(0, last + 1).map((m) => ({
      key: m.id,
      label: `${m.id} · ${m.name}`,
      chapter: m.chapter,
      players: done.get(m.id) ?? 0,
    })),
  ];
  return raw.map((s, i) => ({
    ...s,
    share: f.players ? s.players / f.players : 0,
    lost: i ? Math.max(0, raw[i - 1].players - s.players) : 0,
  }));
}

/** The step that loses the most players, past the first: where to look first. */
export function worstStep(steps: Step[]): Step | null {
  let worst: Step | null = null;
  for (const s of steps.slice(1)) if (s.lost > 0 && (!worst || s.lost > worst.lost)) worst = s;
  return worst;
}

/**
 * A world position on the schematic map: the angle is kept, the distance is read as rings of equal width, one per
 * zone, so the small inner zones stay readable. The result lies within the unit circle.
 */
export function mapPoint(x: number, y: number): [number, number] {
  const d = Math.hypot(x, y);
  const i = zoneIndexAt(d);
  const z = ZONES[i];
  const t = Math.min(1, Math.max(0, (d - z.inner) / (z.outer - z.inner)));
  const r = (i + t) / ZONES.length;
  const a = Math.atan2(y, x);
  return [r * Math.cos(a), r * Math.sin(a)];
}

const ITEM_NAMES = new Map<string, string>(ITEMS.map((i) => [i.id, i.name]));
const ORE_NAMES = new Map<string, string>(ORES.map((o) => [o.kind, o.name]));
const SITE_NAMES = new Map<string, string>(SITES_KINDS.map((s) => [s.kind, s.name]));
const SHIP_NAMES = new Map<string, string>(SHIPS.map((s) => [s.id, s.name]));

export const contractName = (k: string): string => (CONTRACT_NAMES as Record<string, string>)[k] ?? k;
export const incidentName = (k: string): string => (INCIDENT_NAMES as Record<string, string>)[k] ?? k;
export const itemName = (k: string): string => ITEM_NAMES.get(k) ?? k;
export const oreName = (k: string): string => ORE_NAMES.get(k) ?? k;
export const siteName = (k: string): string => SITE_NAMES.get(k) ?? k;
export const shipName = (k: string): string => SHIP_NAMES.get(k) ?? k;
