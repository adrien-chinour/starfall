import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  Claimed,
  CloudDoc,
  Conflict,
  CreatedSave,
  LinkCode,
  PutResult,
  RemoteSave,
} from "../src/save/protocol.ts";

/** Crockford base32: no I, L, O, U, so a code read aloud or typed on a phone stays unambiguous. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const LINK_LENGTH = 8;
export const RECOVERY_LENGTH = 16;
export const LINK_TTL = 10 * 60 * 1000;
/** Revisions kept per save, to restore one after a bad write. */
export const HISTORY = 20;

const hash = (s: string): string => createHash("sha256").update(s).digest("hex");

/** Random code of `n` symbols: 256 is a multiple of 32, so every symbol is equally likely. */
function code(n: number): string {
  return [...randomBytes(n)].map((b) => ALPHABET[b % 32]).join("");
}

/** Upper case, separators dropped, look-alike letters folded to their digit. */
export function normalizeCode(s: string): string {
  return s
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

export interface SaveSummary {
  saves: number;
  active: number;
  devices: number;
  shared: number;
}

interface SaveRow {
  id: string;
  rev: number;
  doc: string;
  updated_at: number;
}

/** Saves, device tokens, link codes and revision history in one SQLite file. Every method takes the time. */
export class SaveStore {
  private db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS saves (
        id TEXT PRIMARY KEY,
        rev INTEGER NOT NULL,
        doc TEXT NOT NULL,
        recovery_hash TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tokens (
        hash TEXT PRIMARY KEY,
        save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        used_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS revisions (
        save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
        rev INTEGER NOT NULL,
        doc TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (save_id, rev)
      );
      CREATE TABLE IF NOT EXISTS links (
        code_hash TEXT PRIMARY KEY,
        save_id TEXT NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  private newToken(saveId: string, now: number): string {
    const token = randomBytes(32).toString("base64url");
    this.db
      .prepare("INSERT INTO tokens (hash, save_id, created_at, used_at) VALUES (?, ?, ?, ?)")
      .run(hash(token), saveId, now, now);
    return token;
  }

  private record(saveId: string, rev: number, doc: string, now: number): void {
    this.db
      .prepare("INSERT INTO revisions (save_id, rev, doc, created_at) VALUES (?, ?, ?, ?)")
      .run(saveId, rev, doc, now);
    this.db.prepare("DELETE FROM revisions WHERE save_id = ? AND rev <= ?").run(saveId, rev - HISTORY);
  }

  private row(saveId: string): SaveRow | undefined {
    return this.db.prepare("SELECT id, rev, doc, updated_at FROM saves WHERE id = ?").get(saveId) as
      | SaveRow
      | undefined;
  }

  create(doc: CloudDoc, now: number): CreatedSave {
    const id = randomBytes(9).toString("base64url");
    const recovery = code(RECOVERY_LENGTH);
    const text = JSON.stringify(doc);
    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("INSERT INTO saves (id, rev, doc, recovery_hash, created_at, updated_at) VALUES (?, 1, ?, ?, ?, ?)")
        .run(id, text, hash(recovery), now, now);
      this.record(id, 1, text, now);
      const token = this.newToken(id, now);
      this.db.exec("COMMIT");
      return { id, token, recovery, rev: 1 };
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** Save id of a device token, or null. */
  auth(token: string, now: number): string | null {
    const h = hash(token);
    const row = this.db.prepare("SELECT save_id FROM tokens WHERE hash = ?").get(h) as { save_id: string } | undefined;
    if (!row) return null;
    this.db.prepare("UPDATE tokens SET used_at = ? WHERE hash = ?").run(now, h);
    return row.save_id;
  }

  get(saveId: string): RemoteSave | null {
    const r = this.row(saveId);
    return r ? { rev: r.rev, doc: JSON.parse(r.doc) as CloudDoc, updatedAt: r.updated_at } : null;
  }

  /** Writes a new revision when `baseRev` is the current one; otherwise returns the current save (conflict). */
  put(
    saveId: string,
    doc: CloudDoc,
    baseRev: number,
    now: number,
  ): { ok: true; value: PutResult } | { ok: false; value: Conflict } {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const r = this.row(saveId);
      if (!r) throw new Error("unknown save");
      if (r.rev !== baseRev) {
        this.db.exec("COMMIT");
        return { ok: false, value: { rev: r.rev, doc: JSON.parse(r.doc) as CloudDoc } };
      }
      const rev = r.rev + 1;
      const text = JSON.stringify(doc);
      this.db.prepare("UPDATE saves SET rev = ?, doc = ?, updated_at = ? WHERE id = ?").run(rev, text, now, saveId);
      this.record(saveId, rev, text, now);
      this.db.exec("COMMIT");
      return { ok: true, value: { rev } };
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** Short single-use code that hands the save to another device for ten minutes. */
  link(saveId: string, now: number): LinkCode {
    this.db.prepare("DELETE FROM links WHERE expires_at < ?").run(now);
    const c = code(LINK_LENGTH);
    const expiresAt = now + LINK_TTL;
    this.db
      .prepare("INSERT INTO links (code_hash, save_id, expires_at) VALUES (?, ?, ?)")
      .run(hash(c), saveId, expiresAt);
    return { code: c, expiresAt };
  }

  /** Replaces the recovery code; the old one stops working. */
  renewRecovery(saveId: string): string {
    const recovery = code(RECOVERY_LENGTH);
    this.db.prepare("UPDATE saves SET recovery_hash = ? WHERE id = ?").run(hash(recovery), saveId);
    return recovery;
  }

  /** Link code (consumed) or recovery code (kept): a new device token and the save. Null when the code is unknown. */
  claim(input: string, now: number): Claimed | null {
    const c = normalizeCode(input);
    let saveId: string | null = null;
    let recovery: string | undefined;
    if (c.length === LINK_LENGTH) {
      const link = this.db
        .prepare("SELECT save_id FROM links WHERE code_hash = ? AND expires_at >= ?")
        .get(hash(c), now) as { save_id: string } | undefined;
      if (link) {
        saveId = link.save_id;
        this.db.prepare("DELETE FROM links WHERE code_hash = ?").run(hash(c));
      }
    } else if (c.length === RECOVERY_LENGTH) {
      const s = this.db.prepare("SELECT id FROM saves WHERE recovery_hash = ?").get(hash(c)) as
        | { id: string }
        | undefined;
      if (s) {
        saveId = s.id;
        recovery = c;
      }
    }
    if (!saveId) return null;
    const r = this.row(saveId);
    if (!r) return null;
    const token = this.newToken(saveId, now);
    return { id: saveId, token, rev: r.rev, doc: JSON.parse(r.doc) as CloudDoc, ...(recovery ? { recovery } : {}) };
  }

  /** Revisions kept for a save, newest first. */
  history(saveId: string): { rev: number; createdAt: number }[] {
    const rows = this.db
      .prepare("SELECT rev, created_at FROM revisions WHERE save_id = ? ORDER BY rev DESC")
      .all(saveId) as { rev: number; created_at: number }[];
    return rows.map((r) => ({ rev: r.rev, createdAt: r.created_at }));
  }

  /** Counts for the admin dashboard: saves, saves written since `since` (ms), device tokens, saves on 2+ devices. */
  summary(since: number): SaveSummary {
    const n = (sql: string, ...p: number[]): number =>
      Number(Object.values((this.db.prepare(sql).get(...p) ?? {}) as Record<string, unknown>)[0] ?? 0);
    return {
      saves: n("SELECT COUNT(*) FROM saves"),
      active: n("SELECT COUNT(*) FROM saves WHERE updated_at >= ?", since),
      devices: n("SELECT COUNT(*) FROM tokens"),
      shared: n("SELECT COUNT(*) FROM (SELECT save_id FROM tokens GROUP BY save_id HAVING COUNT(*) > 1)"),
    };
  }

  /** Consistent copy of the whole database to a new file. */
  backup(path: string): void {
    this.db.prepare("VACUUM INTO ?").run(path);
  }
}
