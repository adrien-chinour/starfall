import { newProgress, type Progress } from "../game/state.ts";

export const SAVE_KEY = "starfall.save";
export const SAVE_VERSION = 2;

export interface SaveData {
  v: number;
  progress: Progress;
  hullRatio: number;
  savedAt: number;
}

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/** Index i migrates a save of version i to version i + 1. Never remove an entry. */
const MIGRATIONS: Migration[] = [
  // v0: hot-reload snapshot of the design prototype (lv, xp, scrap, kills, dk, qi, qp, sigma).
  (raw) => ({
    v: 1,
    hullRatio: 1,
    savedAt: 0,
    progress: {
      ...newProgress(),
      level: Number(raw.lv) || 1,
      xp: Number(raw.xp) || 0,
      scrap: Number(raw.scrap) || 0,
      kills: Number(raw.kills) || 0,
      droneKills: Number(raw.dk) || 0,
      questIndex: Number(raw.qi) || 0,
      questProgress: Number(raw.qp) || 0,
      known: { origin: true, sigma: Boolean(raw.sigma) },
    },
  }),
  // v1 → v2 (chapter 2): salvaged parts, salvage beam, respawn station, new jump destinations.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const qi = Number(p.questIndex) || 0;
    const known = { ...(p.known as Record<string, boolean> | undefined), kappa: qi > 5, vigilant: false };
    return { ...raw, v: 2, progress: { ...p, known, parts: 0, beam: qi > 5, home: "origin", salvages: 0 } };
  },
];

export function migrate(raw: Record<string, unknown>): SaveData {
  let cur = raw;
  let v = typeof cur.v === "number" ? cur.v : 0;
  while (v < SAVE_VERSION) {
    cur = MIGRATIONS[v](cur);
    v++;
  }
  const base = newProgress();
  const progress = { ...base, ...(cur.progress as Partial<Progress>) };
  progress.known = { ...base.known, ...progress.known };
  return { v: SAVE_VERSION, progress, hullRatio: Number(cur.hullRatio ?? 1), savedAt: Number(cur.savedAt ?? 0) };
}

export function load(store: Storage): SaveData | null {
  const txt = store.getItem(SAVE_KEY);
  if (!txt) return null;
  try {
    const raw: unknown = JSON.parse(txt);
    if (!raw || typeof raw !== "object") return null;
    return migrate(raw as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function save(store: Storage, progress: Progress, hullRatio: number, now: number): void {
  const data: SaveData = { v: SAVE_VERSION, progress, hullRatio, savedAt: now };
  store.setItem(SAVE_KEY, JSON.stringify(data));
}

export const clear = (store: Storage): void => store.removeItem(SAVE_KEY);
