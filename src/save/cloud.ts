import { gradeAt, GRADES } from "../data/grades.ts";
import { QUEST } from "../data/quest.ts";
import type { Claimed, CloudDoc, Conflict, CreatedSave, LinkCode, PutResult, RemoteSave } from "./protocol.ts";
import type { SaveData, Storage } from "./save.ts";

export const CLOUD_KEY = "starfall.cloud";
/** Production API, used by builds served elsewhere (local network, other host). */
export const REMOTE_API: string = import.meta.env.VITE_STARFALL_API ?? "https://starfall.chinour.fr/api";

/** What this device knows about its online save. */
export interface CloudCreds {
  id: string;
  token: string;
  /** Last revision this device wrote or read. */
  rev: number;
  /** Local changes not yet on the server. */
  dirty: boolean;
  recovery?: string;
  /** `savedAt` of the documents sent while the page was hidden or closing: the server may hold any of them. */
  flushed?: number[];
  /** Content of the save as the server holds it, to tell a real change from a periodic save. */
  synced?: string;
}

/** What a save holds, time of saving left out. */
export const contentKey = (doc: { progress: unknown; hullRatio: number }): string =>
  JSON.stringify([doc.progress, Math.round(doc.hullRatio * 1000)]);

export function readCreds(storage: Storage): CloudCreds | null {
  try {
    const c = JSON.parse(storage.getItem(CLOUD_KEY) ?? "null") as (CloudCreds & { flushedAt?: number }) | null;
    if (!c || typeof c.token !== "string" || typeof c.id !== "string" || !Number.isInteger(c.rev)) return null;
    // Up to 0.18.2, only the last one was kept.
    const { flushedAt, ...rest } = c;
    return flushedAt === undefined ? rest : { ...rest, flushed: [flushedAt] };
  } catch {
    return null;
  }
}

export function writeCreds(storage: Storage, c: CloudCreds | null): void {
  if (c) storage.setItem(CLOUD_KEY, JSON.stringify(c));
  else storage.removeItem(CLOUD_KEY);
}

export type SyncAction = "none" | "push" | "pull" | "conflict";

/** The server is ahead of us because of our own write, whose answer we did not read: no other device played. */
export const isOwnWrite = (local: CloudCreds, remote: { rev: number; savedAt: number }): boolean =>
  remote.rev > local.rev && !!local.flushed?.includes(remote.savedAt);

/**
 * What to do once the server's revision is known. A server ahead of us means another device wrote: take it, unless
 * we also have unsent changes (conflict, the player chooses). A server behind us lost our last write: send it again.
 */
export function decide(
  local: CloudCreds,
  remote: { rev: number; savedAt: number },
): { action: SyncAction; rev: number } {
  if (isOwnWrite(local, remote)) return { action: "none", rev: remote.rev };
  if (remote.rev === local.rev) return { action: local.dirty ? "push" : "none", rev: remote.rev };
  if (remote.rev < local.rev) return { action: "push", rev: remote.rev };
  return { action: local.dirty ? "conflict" : "pull", rev: remote.rev };
}

/** One line to recognise a save: grade, level, mission. */
export function summary(doc: { progress: Record<string, unknown> } | SaveData): string {
  const p = doc.progress as Record<string, unknown>;
  const level = Number(p.level) || 1;
  const q = QUEST[Number(p.questIndex) || 0];
  return `${GRADES[gradeAt(level)].name} · niv. ${level} · ${q ? `mission ${q.id}` : "quête terminée"}`;
}

/** Codes are shown in groups of four. */
export const formatCode = (c: string): string => c.replace(/(.{4})(?=.)/g, "$1-");

export class CloudError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(`cloud ${status}`);
    this.status = status;
    this.body = body;
  }
}

/** Thin client of the save API. `status` 0 means the server could not be reached. */
export class CloudApi {
  base: string;
  private fetchFn: typeof fetch;

  constructor(base: string, fetchFn: typeof fetch) {
    this.base = base;
    this.fetchFn = fetchFn;
  }

  private async call<T>(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
    keepalive = false,
    timeout = 10_000,
  ): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(this.base + path, {
        method,
        keepalive,
        headers: {
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: keepalive ? undefined : AbortSignal.timeout(timeout),
      });
    } catch {
      throw new CloudError(0, null);
    }
    let text: string;
    try {
      text = await res.text();
    } catch {
      // Body cut short (timeout, network): the server is not known to be anything else.
      throw new CloudError(0, null);
    }
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
    if (!res.ok) throw new CloudError(res.status, data ?? null);
    // A page server that answers HTML (single-page fallback) is not the API.
    if (data === undefined || data === null) throw new CloudError(-1, null);
    return data as T;
  }

  /** "api" when the base answers as the save API, "other" when something else answers, "down" when nothing does. */
  probe = async (): Promise<"api" | "other" | "down"> => {
    try {
      const r = await this.call<{ ok?: boolean }>("GET", "/health", undefined, undefined, false, 20_000);
      return r?.ok === true ? "api" : "other";
    } catch (e) {
      return e instanceof CloudError && e.status !== 0 ? "other" : "down";
    }
  };
  create = (doc: CloudDoc) => this.call<CreatedSave>("POST", "/saves", { doc });
  get = (token: string) => this.call<RemoteSave>("GET", "/saves/me", undefined, token);
  put = (token: string, doc: CloudDoc, baseRev: number, keepalive = false) =>
    this.call<PutResult>("PUT", "/saves/me", { doc, baseRev }, token, keepalive);
  link = (token: string) => this.call<LinkCode>("POST", "/saves/me/link", {}, token);
  recovery = (token: string) => this.call<{ recovery: string }>("POST", "/saves/me/recovery", {}, token);
  claim = (code: string) => this.call<Claimed>("POST", "/claim", { code });
}

/** The 409 answer of a stale write. */
export const asConflict = (e: unknown): Conflict | null =>
  e instanceof CloudError && e.status === 409 ? (e.body as Conflict) : null;
