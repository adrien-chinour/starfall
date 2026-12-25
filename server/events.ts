import { DatabaseSync } from "node:sqlite";
import type { EventBatch, EventRecord, EventValue } from "../src/telemetry/protocol.ts";

/** Bounds of a batch: anything past them is cut or dropped, never stored. */
export const EVENT_LIMITS = { events: 200, keys: 24, text: 160 } as const;
/** Days an event is kept. */
export const RETENTION_DAYS = 365;

const ID = /^[A-Za-z0-9_-]{6,40}$/;
const VERSION = /^[0-9A-Za-z.+-]{1,20}$/;
const TYPE = /^[a-z][a-z0-9_]{0,31}$/;
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

export class InvalidBatch extends Error {}

function parseData(x: unknown): Record<string, EventValue> | null {
  if (x === undefined) return {};
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const out: Record<string, EventValue> = {};
  let n = 0;
  for (const [k, v] of Object.entries(x)) {
    if (!KEY.test(k) || ++n > EVENT_LIMITS.keys) continue;
    if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 1000) / 1000;
    else if (typeof v === "string") out[k] = v.slice(0, EVENT_LIMITS.text);
  }
  return out;
}

/**
 * Checks a batch from the client. A malformed envelope is refused; a malformed event is dropped, so that an older
 * or newer client never loses the rest of its batch.
 */
export function parseBatch(x: unknown): EventBatch {
  const b = x as Partial<EventBatch> | null;
  if (
    !b ||
    typeof b !== "object" ||
    typeof b.device !== "string" ||
    !ID.test(b.device) ||
    typeof b.session !== "string" ||
    !ID.test(b.session) ||
    typeof b.version !== "string" ||
    !VERSION.test(b.version) ||
    (b.save !== undefined && (typeof b.save !== "string" || !ID.test(b.save))) ||
    !Array.isArray(b.events) ||
    b.events.length > EVENT_LIMITS.events
  )
    throw new InvalidBatch("invalid event batch");
  const events: EventRecord[] = [];
  for (const e of b.events as unknown[]) {
    const r = e as Partial<EventRecord> | null;
    if (!r || typeof r !== "object" || typeof r.type !== "string" || !TYPE.test(r.type)) continue;
    if (typeof r.t !== "number" || !Number.isFinite(r.t)) continue;
    const data = parseData(r.data);
    if (data) events.push({ t: Math.round(r.t), type: r.type, data });
  }
  return { device: b.device, session: b.session, version: b.version, save: b.save, events };
}

/** Game statistics in their own SQLite file: one row per event, data as JSON. */
export class EventStore {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY,
        received_at INTEGER NOT NULL,
        t INTEGER NOT NULL,
        device TEXT NOT NULL,
        session TEXT NOT NULL,
        save TEXT,
        version TEXT NOT NULL,
        type TEXT NOT NULL,
        data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS events_type_t ON events(type, t);
      CREATE INDEX IF NOT EXISTS events_device_t ON events(device, t);
      CREATE INDEX IF NOT EXISTS events_session_t ON events(session, t);
      CREATE INDEX IF NOT EXISTS events_received ON events(received_at);
    `);
  }

  /** Stores the events of a checked batch. Returns how many were stored. */
  add(b: EventBatch, now: number): number {
    const ins = this.db.prepare(
      "INSERT INTO events (received_at, t, device, session, save, version, type, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    this.db.exec("BEGIN");
    try {
      for (const e of b.events)
        ins.run(now, e.t, b.device, b.session, b.save ?? null, b.version, e.type, JSON.stringify(e.data ?? {}));
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return b.events.length;
  }

  /** Drops events received more than `days` ago. Returns how many. */
  purge(now: number, days = RETENTION_DAYS): number {
    const r = this.db.prepare("DELETE FROM events WHERE received_at < ?").run(now - days * 86_400_000);
    return Number(r.changes);
  }

  /** Read-only query, for the statistics script and the tests. */
  all(sql: string, ...params: (string | number | null)[]): Record<string, unknown>[] {
    return this.db.prepare(sql).all(...params) as Record<string, unknown>[];
  }

  backup(path: string): void {
    this.db.prepare("VACUUM INTO ?").run(path);
  }

  close(): void {
    this.db.close();
  }
}
