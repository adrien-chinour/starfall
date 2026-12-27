/**
 * Game statistics, read from the events database: `node server/stats.ts [events.db] [--days N] [--json]`.
 * In production, from the container terminal: `node server/stats.ts /data/events.db --days 7`.
 */
import { EventStore } from "./events.ts";

type Row = Record<string, unknown>;

const median = (xs: number[]): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0) || 0);

export interface Report {
  since: number;
  devices: number;
  sessions: number;
  playMinutes: number;
  medianSessionMinutes: number;
  inputs: { touch: number; mouse: number; gamepad: number };
  missions: { id: string; players: number; medianMinutes: number; medianDeaths: number }[];
  deathsByZone: { zone: string; deaths: number }[];
  deathsByCause: { by: string; deaths: number }[];
  bosses: { name: string; spawns: number; kills: number; medianSeconds: number }[];
  levels: { level: number; players: number }[];
  errors: { msg: string; count: number }[];
  cloud: Record<string, number>;
  /** Days with events (UTC day number = ms / 86 400 000), oldest first. */
  daily: { day: number; devices: number; sessions: number }[];
  /** Game versions, by sessions. */
  versions: { version: string; sessions: number }[];
  /** Frame-rate samples (`perf` events) and resolution drops. */
  perf: { samples: number; medianFps: number; slowShare: number; qualityDown: number };
}

/** Everything the report shows, for events received from `since` to before `until` (ms). */
export function report(db: EventStore, since: number, until = Number.MAX_SAFE_INTEGER): Report {
  const q = (sql: string): Row[] => db.all(sql, since, until);
  const one = (sql: string): number => num(Object.values(q(sql)[0] ?? {})[0]);
  const sessionPlay = q(
    `SELECT session, MAX(CAST(json_extract(data, '$.play') AS REAL)) AS play FROM events
     WHERE received_at >= ? AND received_at < ? AND type IN ('heartbeat', 'session_end') GROUP BY session`,
  ).map((r) => num(r.play));
  const starts = q(
    `SELECT json_extract(data, '$.touch') AS touch FROM events WHERE received_at >= ? AND received_at < ? AND type = 'session_start'`,
  );
  const missions = q(
    `SELECT json_extract(data, '$.id') AS id, device, json_extract(data, '$.secs') AS secs,
            json_extract(data, '$.deaths') AS deaths
     FROM events WHERE received_at >= ? AND received_at < ? AND type = 'mission_done'`,
  );
  const byMission = new Map<string, { devices: Set<string>; secs: number[]; deaths: number[] }>();
  for (const r of missions) {
    const id = String(r.id);
    const m = byMission.get(id) ?? { devices: new Set(), secs: [], deaths: [] };
    m.devices.add(String(r.device));
    m.secs.push(num(r.secs));
    m.deaths.push(num(r.deaths));
    byMission.set(id, m);
  }
  const bossRows = q(
    `SELECT type, json_extract(data, '$.name') AS name, json_extract(data, '$.secs') AS secs FROM events
     WHERE received_at >= ? AND received_at < ? AND type IN ('boss_spawn', 'boss_kill')`,
  );
  const bosses = new Map<string, { spawns: number; kills: number; secs: number[] }>();
  for (const r of bossRows) {
    const b = bosses.get(String(r.name)) ?? { spawns: 0, kills: 0, secs: [] };
    if (r.type === "boss_spawn") b.spawns++;
    else {
      b.kills++;
      b.secs.push(num(r.secs));
    }
    bosses.set(String(r.name), b);
  }
  const fps = q(
    `SELECT json_extract(data, '$.fps') AS fps FROM events WHERE received_at >= ? AND received_at < ? AND type = 'perf'`,
  )
    .map((r) => num(r.fps))
    .filter((f) => f > 0);
  const cloud: Record<string, number> = {};
  for (const r of q(
    `SELECT type, COUNT(*) AS n FROM events WHERE received_at >= ? AND received_at < ? AND type LIKE 'cloud_%' GROUP BY type`,
  ))
    cloud[String(r.type)] = num(r.n);
  return {
    since,
    devices: one(`SELECT COUNT(DISTINCT device) FROM events WHERE received_at >= ? AND received_at < ?`),
    sessions: one(`SELECT COUNT(DISTINCT session) FROM events WHERE received_at >= ? AND received_at < ?`),
    playMinutes: Math.round(sessionPlay.reduce((a, b) => a + b, 0) / 60),
    medianSessionMinutes: Math.round(median(sessionPlay) / 6) / 10,
    inputs: {
      touch: starts.filter((r) => num(r.touch) === 1).length,
      mouse: starts.filter((r) => num(r.touch) !== 1).length,
      gamepad: one(
        `SELECT COUNT(DISTINCT session) FROM events WHERE received_at >= ? AND received_at < ? AND type = 'gamepad'`,
      ),
    },
    missions: [...byMission]
      .map(([id, m]) => ({
        id,
        players: m.devices.size,
        medianMinutes: Math.round(median(m.secs) / 6) / 10,
        medianDeaths: median(m.deaths),
      }))
      .sort((a, b) => a.id.localeCompare(b.id, "fr", { numeric: true })),
    deathsByZone: q(
      `SELECT json_extract(data, '$.zone') AS zone, COUNT(*) AS n FROM events
       WHERE received_at >= ? AND received_at < ? AND type = 'death' GROUP BY zone ORDER BY n DESC`,
    ).map((r) => ({ zone: String(r.zone), deaths: num(r.n) })),
    deathsByCause: q(
      `SELECT json_extract(data, '$.by') AS by, COUNT(*) AS n FROM events
       WHERE received_at >= ? AND received_at < ? AND type = 'death' GROUP BY by ORDER BY n DESC`,
    ).map((r) => ({ by: String(r.by), deaths: num(r.n) })),
    bosses: [...bosses].map(([name, b]) => ({
      name,
      spawns: b.spawns,
      kills: b.kills,
      medianSeconds: Math.round(median(b.secs)),
    })),
    levels: q(
      `SELECT level, COUNT(*) AS n FROM (
         SELECT device, MAX(CAST(json_extract(data, '$.level') AS INTEGER)) AS level FROM events
         WHERE received_at >= ? AND received_at < ? AND json_extract(data, '$.level') IS NOT NULL GROUP BY device)
       GROUP BY level ORDER BY level`,
    ).map((r) => ({ level: num(r.level), players: num(r.n) })),
    errors: q(
      `SELECT json_extract(data, '$.msg') AS msg, COUNT(*) AS n FROM events
       WHERE received_at >= ? AND received_at < ? AND type = 'error' GROUP BY msg ORDER BY n DESC LIMIT 10`,
    ).map((r) => ({ msg: String(r.msg), count: num(r.n) })),
    cloud,
    daily: q(
      `SELECT CAST(received_at / 86400000 AS INTEGER) AS day, COUNT(DISTINCT device) AS devices,
              COUNT(DISTINCT session) AS sessions
       FROM events WHERE received_at >= ? AND received_at < ? GROUP BY day ORDER BY day`,
    ).map((r) => ({ day: num(r.day), devices: num(r.devices), sessions: num(r.sessions) })),
    versions: q(
      `SELECT version, COUNT(DISTINCT session) AS n FROM events WHERE received_at >= ? AND received_at < ?
       GROUP BY version ORDER BY n DESC, version DESC`,
    ).map((r) => ({ version: String(r.version), sessions: num(r.n) })),
    perf: {
      samples: fps.length,
      medianFps: Math.round(median(fps)),
      slowShare: fps.length ? Math.round((fps.filter((f) => f < 40).length / fps.length) * 100) / 100 : 0,
      qualityDown: one(
        `SELECT COUNT(*) FROM events WHERE received_at >= ? AND received_at < ? AND type = 'quality_down'`,
      ),
    },
  };
}

/** The report as plain text, French labels. */
export function format(r: Report): string {
  const out: string[] = [];
  const line = (s = "") => out.push(s);
  const table = (rows: (string | number)[][]) => {
    const w = rows[0].map((_, i) => Math.max(...rows.map((row) => String(row[i]).length)));
    for (const row of rows) line(row.map((c, i) => String(c).padEnd(w[i])).join("  "));
  };
  line(`Statistiques depuis le ${new Date(r.since).toISOString().slice(0, 10)}`);
  line();
  line(`Appareils : ${r.devices} · sessions : ${r.sessions} · temps de jeu : ${r.playMinutes} min`);
  line(`Session médiane : ${r.medianSessionMinutes} min`);
  line(`Entrées : tactile ${r.inputs.touch} · souris ${r.inputs.mouse} · manette ${r.inputs.gamepad}`);
  if (r.versions.length) line(`Versions : ${r.versions.map((v) => `${v.version} ${v.sessions}`).join(" · ")}`);
  if (r.perf.samples)
    line(
      `Images par seconde : ${r.perf.medianFps} en médiane · ${Math.round(r.perf.slowShare * 100)} % des mesures sous 40 · ` +
        `${r.perf.qualityDown} baisses de résolution`,
    );
  if (r.missions.length) {
    line();
    line("Missions terminées");
    table([
      ["mission", "joueurs", "durée méd. (min)", "morts méd."],
      ...r.missions.map((m) => [m.id, m.players, m.medianMinutes, m.medianDeaths]),
    ]);
  }
  if (r.deathsByZone.length) {
    line();
    line("Morts par zone");
    table(r.deathsByZone.map((d) => [d.zone, d.deaths]));
    line();
    line("Morts par cause");
    table(r.deathsByCause.map((d) => [d.by, d.deaths]));
  }
  if (r.bosses.length) {
    line();
    line("Boss");
    table([
      ["boss", "apparitions", "victoires", "combat méd. (s)"],
      ...r.bosses.map((b) => [b.name, b.spawns, b.kills, b.medianSeconds]),
    ]);
  }
  if (r.levels.length) {
    line();
    line("Niveau atteint");
    table(r.levels.map((l) => [`niv. ${l.level}`, l.players]));
  }
  if (Object.keys(r.cloud).length) {
    line();
    line(
      `Sauvegarde en ligne : ${Object.entries(r.cloud)
        .map(([k, v]) => `${k} ${v}`)
        .join(" · ")}`,
    );
  }
  if (r.errors.length) {
    line();
    line("Erreurs");
    table(r.errors.map((e) => [e.count, e.msg]));
  }
  return out.join("\n");
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const days = Number(args[args.indexOf("--days") + 1]) || 30;
  const path = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--days") ?? "data/events.db";
  const db = new EventStore(path);
  const r = report(db, Date.now() - days * 86_400_000);
  console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : format(r));
  db.close();
}
