/**
 * What the admin dashboard adds to the statistics report: returning players, how far new players get, where ships
 * die, what the side content is used for, who is flying now, and errors grouped by signature.
 */
import type { EventStore } from "./events.ts";

const DAY = 86_400_000;
/** A device counts as flying now when the server received one of its events this recently. */
export const LIVE_MS = 3 * 60_000;
/** Deaths placed on the map at most: the latest ones. */
export const MAX_DEATH_POINTS = 2000;
/** Error groups listed at most, the most frequent first. */
export const MAX_ERROR_GROUPS = 40;

type Row = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);
const str = (v: unknown): string =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "bigint" ? String(v) : "";

export interface Cohort {
  /** UTC day number of the players' first event. */
  day: number;
  players: number;
  /** Players seen again the next day; null when that day has not come yet. */
  d1: number | null;
  /** Players seen again on the seventh day after; null when that day has not come yet. */
  d7: number | null;
}

export interface ErrorGroup {
  /** The message with its numbers, hashes and addresses blanked: errors that differ only there group together. */
  signature: string;
  /** The latest message of the group, as sent. */
  example: string;
  src: string;
  count: number;
  sessions: number;
  devices: number;
  /** Sessions on a touch screen, among those whose start was received in the period. */
  touch: number;
  versions: { version: string; count: number }[];
  first: number;
  last: number;
}

export interface Insights {
  /** Devices with an event received in the last LIVE_MS. */
  live: number;
  /** New players of the period, by the day of their first event, oldest first. */
  cohorts: Cohort[];
  /** New players of the period (first event in it), followed to now: how far they got. */
  funnel: { players: number; flew: number; missions: { id: string; players: number }[] };
  /** Latest deaths of the period, world coordinates (station at 0, 0). */
  deaths: { x: number; y: number; by: string }[];
  content: {
    contracts: { kind: string; accepted: number; done: number; abandoned: number }[];
    incidents: { kind: string; started: number; ok: number }[];
    items: { id: string; used: number }[];
    sites: { kind: string; done: number }[];
    rovers: { name: string; spawns: number; kills: number }[];
    ores: { ore: string; units: number }[];
    ships: { ship: string; bought: number }[];
    dailies: { done: number; all: number; bestStreak: number };
  };
  errors: ErrorGroup[];
}

/** Error message without what changes from one occurrence to the next. */
export function signature(msg: string): string {
  return msg
    .replace(/https?:\/\/[^\s)'"]+/g, "<url>")
    .replace(/-[A-Za-z0-9_-]{8}\.js\b/g, "-<hash>.js")
    .replace(/\b[0-9a-f]{8,}\b/gi, "<hex>")
    .replace(/\d+(\.\d+)?/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Counts per key and per event type, for the side-content tables. */
function tally(rows: Row[], key: string): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const k = str(r[key]) || "?";
    const t = out.get(k) ?? {};
    t[str(r.type)] = (t[str(r.type)] ?? 0) + Math.max(1, num(r.n));
    out.set(k, t);
  }
  return out;
}

export function insights(db: EventStore, since: number, until: number, now: number): Insights {
  const q = (sql: string): Row[] => db.all(sql, since, until);

  // Days each device was seen, over everything kept: the first one makes the cohort.
  const days = new Map<string, Set<number>>();
  for (const r of db.all(
    `SELECT device, CAST(received_at / ${DAY} AS INTEGER) AS day FROM events WHERE received_at < ?
     GROUP BY device, day`,
    until,
  )) {
    const d = days.get(str(r.device)) ?? new Set<number>();
    d.add(num(r.day));
    days.set(str(r.device), d);
  }
  const today = Math.floor(Math.min(now, until - 1) / DAY);
  const fromDay = Math.floor(since / DAY);
  const firstSeen = new Map<string, number>();
  for (const r of db.all(`SELECT device, MIN(received_at) AS first FROM events GROUP BY device`))
    firstSeen.set(str(r.device), num(r.first));
  const fresh = [...firstSeen].filter(([, t]) => t >= since && t < until).map(([d]) => d);
  const byDay = new Map<number, string[]>();
  for (const d of fresh) {
    const day = Math.floor(firstSeen.get(d)! / DAY);
    if (day < fromDay) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), d]);
  }
  const cohorts: Cohort[] = [...byDay]
    .sort(([a], [b]) => a - b)
    .map(([day, ds]) => {
      const back = (n: number) => (day + n > today ? null : ds.filter((d) => days.get(d)?.has(day + n)).length);
      return { day, players: ds.length, d1: back(1), d7: back(7) };
    });

  // New players, followed past the period's end: their missions done until now.
  const freshSet = new Set(fresh);
  const done = new Map<string, Set<string>>();
  for (const r of db.all(
    `SELECT device, json_extract(data, '$.id') AS id FROM events WHERE type = 'mission_done' AND received_at >= ?`,
    since,
  )) {
    if (!freshSet.has(str(r.device))) continue;
    const id = str(r.id);
    done.set(id, (done.get(id) ?? new Set()).add(str(r.device)));
  }
  const flew = db
    .all(
      `SELECT DISTINCT device FROM events WHERE received_at >= ?
       AND type IN ('heartbeat', 'mission_start', 'mission_done', 'death', 'dock', 'undock')`,
      since,
    )
    .filter((r) => freshSet.has(str(r.device))).length;

  const deaths = q(
    `SELECT CAST(json_extract(data, '$.x') AS REAL) AS x, CAST(json_extract(data, '$.y') AS REAL) AS y,
            json_extract(data, '$.by') AS by
     FROM events WHERE received_at >= ? AND received_at < ? AND type = 'death'
       AND json_extract(data, '$.x') IS NOT NULL
     ORDER BY received_at DESC LIMIT ${MAX_DEATH_POINTS}`,
  ).map((r) => ({ x: Math.round(num(r.x)), y: Math.round(num(r.y)), by: str(r.by) || "inconnu" }));

  const field = (type: string[], key: string, sum?: string): Row[] =>
    q(
      `SELECT type, json_extract(data, '$.${key}') AS k, ${sum ? `SUM(json_extract(data, '$.${sum}'))` : "COUNT(*)"} AS n
       FROM events WHERE received_at >= ? AND received_at < ? AND type IN (${type.map((t) => `'${t}'`).join(", ")})
       GROUP BY type, k`,
    );
  const rows = (type: string[], key: string, sum?: string) => tally(field(type, key, sum), "k");
  const sorted = <T>(xs: T[], by: (x: T) => number): T[] => xs.sort((a, b) => by(b) - by(a));

  const dailies = q(
    `SELECT type, COUNT(*) AS n, MAX(CAST(json_extract(data, '$.streak') AS INTEGER)) AS streak FROM events
     WHERE received_at >= ? AND received_at < ? AND type IN ('daily_done', 'daily_all') GROUP BY type`,
  );
  const daily = (t: string) => dailies.find((r) => r.type === t);

  const touchBySession = new Map<string, boolean>();
  for (const r of q(
    `SELECT session, json_extract(data, '$.touch') AS touch FROM events
     WHERE received_at >= ? AND received_at < ? AND type = 'session_start'`,
  ))
    touchBySession.set(str(r.session), num(r.touch) === 1);
  const groups = new Map<
    string,
    Omit<ErrorGroup, "sessions" | "devices" | "touch" | "versions"> & {
      s: Set<string>;
      d: Set<string>;
      v: Map<string, number>;
    }
  >();
  for (const r of q(
    `SELECT received_at, session, device, version, json_extract(data, '$.msg') AS msg,
            json_extract(data, '$.src') AS src
     FROM events WHERE received_at >= ? AND received_at < ? AND type = 'error' ORDER BY received_at`,
  )) {
    const msg = str(r.msg);
    const sig = signature(msg);
    const at = num(r.received_at);
    const g = groups.get(sig) ?? {
      signature: sig,
      example: msg,
      src: str(r.src),
      count: 0,
      first: at,
      last: at,
      s: new Set<string>(),
      d: new Set<string>(),
      v: new Map<string, number>(),
    };
    g.count++;
    g.example = msg;
    g.src = str(r.src) || g.src;
    g.last = at;
    g.s.add(str(r.session));
    g.d.add(str(r.device));
    g.v.set(str(r.version), (g.v.get(str(r.version)) ?? 0) + 1);
    groups.set(sig, g);
  }

  return {
    live: num(db.all(`SELECT COUNT(DISTINCT device) AS n FROM events WHERE received_at >= ?`, now - LIVE_MS)[0]?.n),
    cohorts,
    funnel: {
      players: fresh.length,
      flew,
      missions: [...done].map(([id, d]) => ({ id, players: d.size })),
    },
    deaths,
    content: {
      contracts: sorted(
        [...rows(["contract_accept", "contract_done", "contract_abandon"], "kind")].map(([kind, t]) => ({
          kind,
          accepted: t.contract_accept ?? 0,
          done: t.contract_done ?? 0,
          abandoned: t.contract_abandon ?? 0,
        })),
        (c) => c.accepted,
      ),
      incidents: sorted(
        [
          ...tally(
            q(
              `SELECT CASE WHEN type = 'incident_end' AND json_extract(data, '$.ok') = 1 THEN 'ok' ELSE type END AS type,
                      json_extract(data, '$.kind') AS k, COUNT(*) AS n
               FROM events WHERE received_at >= ? AND received_at < ? AND type IN ('incident', 'incident_end')
               GROUP BY 1, k`,
            ),
            "k",
          ),
        ].map(([kind, t]) => ({ kind, started: t.incident ?? 0, ok: t.ok ?? 0 })),
        (i) => i.started,
      ),
      items: sorted(
        [...rows(["item_use"], "id")].map(([id, t]) => ({ id, used: t.item_use ?? 0 })),
        (i) => i.used,
      ),
      sites: sorted(
        [...rows(["site_done"], "kind")].map(([kind, t]) => ({ kind, done: t.site_done ?? 0 })),
        (s) => s.done,
      ),
      rovers: sorted(
        [...rows(["rover_spawn", "rover_kill"], "name")].map(([name, t]) => ({
          name,
          spawns: t.rover_spawn ?? 0,
          kills: t.rover_kill ?? 0,
        })),
        (r) => r.spawns,
      ),
      ores: sorted(
        [...rows(["mine"], "ore", "n")].map(([ore, t]) => ({ ore, units: t.mine ?? 0 })),
        (o) => o.units,
      ),
      ships: sorted(
        [...rows(["ship_buy"], "ship")].map(([ship, t]) => ({ ship, bought: t.ship_buy ?? 0 })),
        (s) => s.bought,
      ),
      dailies: {
        done: num(daily("daily_done")?.n),
        all: num(daily("daily_all")?.n),
        bestStreak: num(daily("daily_all")?.streak),
      },
    },
    errors: [...groups.values()]
      .sort((a, b) => b.count - a.count || b.last - a.last)
      .slice(0, MAX_ERROR_GROUPS)
      .map(({ s, d, v, ...g }) => ({
        ...g,
        sessions: s.size,
        devices: d.size,
        touch: [...s].filter((x) => touchBySession.get(x)).length,
        versions: [...v].map(([version, count]) => ({ version, count })).sort((a, b) => b.count - a.count),
      })),
  };
}
