import { newProgress, type Progress } from "../game/state.ts";

export const SAVE_KEY = "starfall.save";
export const SAVE_VERSION = 11;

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
  // v2 → v3 (chapter 3): ship flown and bought, gear levels, Lumen and the Forge. Fields already there are kept:
  // a v3 save loaded by an older client comes back marked v2.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const known = { lumen: false, forge: false, ...(p.known as Record<string, boolean> | undefined) };
    const ships = Array.isArray(p.ships) && p.ships.length ? p.ships : ["moucheron"];
    const ship = typeof p.ship === "string" && ships.includes(p.ship) ? p.ship : ships[0];
    const gear = { weapon: 0, shield: 0, engine: 0, armor: 0, ...(p.gear as Record<string, number> | undefined) };
    return { ...raw, v: 3, progress: { ...p, known, ships, ship, gear } };
  },
  // v3 → v4: harvest drone. Its clock starts when the game first sees the save (droneSince 0).
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const drone = typeof p.drone === "number" ? p.drone : 0;
    const droneSince = typeof p.droneSince === "number" ? p.droneSince : 0;
    return { ...raw, v: 4, progress: { ...p, drone, droneSince } };
  },
  // v4 → v5: station contracts.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    return { ...raw, v: 5, progress: { ...p, contract: null, boardSeed: 0, contractsDone: 0 } };
  },
  // v5 → v6: daily missions and roaming bosses.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    return {
      ...raw,
      v: 6,
      progress: { ...p, dailies: { day: 0, list: [], streak: 0, lastFull: 0 }, rovers: 0 },
    };
  },
  // v6 → v7: exploration.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    return { ...raw, v: 7, progress: { ...p, explored: { day: 0, done: [] }, sites: 0, archives: 0 } };
  },
  // v7 → v8: industry.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    return {
      ...raw,
      v: 8,
      progress: {
        ...p,
        ore: { ferrite: 0, cendrite: 0, iridium: 0, abyssite: 0 },
        items: { nanites: 0, cell: 0, overcharge: 0, emp: 0 },
        plans: [],
        craft: null,
        mined: 0,
        crafted: 0,
      },
    };
  },
  // v8 → v9: regions of the west, their relays and the wreck of the week. Fields already there are kept: a v9 save
  // loaded by an older client comes back marked v8.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const known = { carrieres: false, cimetiere: false, ...(p.known as Record<string, boolean> | undefined) };
    return { ...raw, v: 9, progress: { ...p, known, weekly: typeof p.weekly === "number" ? p.weekly : 0 } };
  },
  // v9 → v10: the Fiefs and the Storm. Fields already there are kept, as above.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const known = {
      fiefs: false,
      orage: false,
      ecluse: false,
      grandclou: false,
      scorie: false,
      briselame: false,
      ...(p.known as Record<string, boolean> | undefined),
    };
    const fiefs = { stock: 0, since: 0, calm: 0, ...(p.fiefs as Record<string, number> | undefined) };
    const storm = { day: 0, done: [], ...(p.storm as Record<string, unknown> | undefined) };
    return { ...raw, v: 10, progress: { ...p, known, fiefs, storm } };
  },
  // v10 → v11 (chapter 6): the Envers. A finished quest goes on by itself: its index points at mission 6.1.
  (raw) => {
    const p = (raw.progress ?? {}) as Record<string, unknown>;
    const known = { envers: false, ...(p.known as Record<string, boolean> | undefined) };
    return { ...raw, v: 11, progress: { ...p, known } };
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
  progress.gear = { ...base.gear, ...progress.gear };
  if (!progress.ships.includes(progress.ship)) progress.ship = progress.ships[0] ?? "moucheron";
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

/** A snapshot: the game keeps changing `progress` after the save. */
export const makeDoc = (progress: Progress, hullRatio: number, now: number): SaveData => ({
  v: SAVE_VERSION,
  progress: structuredClone(progress),
  hullRatio,
  savedAt: now,
});

export function save(store: Storage, progress: Progress, hullRatio: number, now: number): SaveData {
  const data = makeDoc(progress, hullRatio, now);
  store.setItem(SAVE_KEY, JSON.stringify(data));
  return data;
}

/** Stores a document received from elsewhere (online save), after migrating it to the current version. */
export function adoptDoc(store: Storage, raw: Record<string, unknown>): SaveData {
  const data = migrate(raw);
  store.setItem(SAVE_KEY, JSON.stringify(data));
  return data;
}

export const clear = (store: Storage): void => store.removeItem(SAVE_KEY);
