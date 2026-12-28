import type { Storage } from "../save/save.ts";
import type { EventBatch, EventRecord, EventValue } from "./protocol.ts";

export const DEVICE_KEY = "starfall.device";
/** Seconds between two sends while the game runs. */
export const FLUSH_EVERY = 30;
/** Events kept while the server cannot be reached; the oldest go first. */
export const MAX_QUEUE = 600;
/** Events per request, under the server's limit and the 64 KB of a request sent while the page closes. */
export const BATCH = 150;

const ID = /^[A-Za-z0-9_-]{6,40}$/;

/** Random id from the browser's generator (available on plain http too, unlike randomUUID). */
export function randomId(bytes: (n: number) => Uint8Array, n = 15): string {
  const A = "0123456789abcdefghijklmnopqrstuvwxyz";
  return [...bytes(n)].map((b) => A[b % 36]).join("");
}

export interface TelemetryHooks {
  fetch: (input: string, init: RequestInit) => Promise<Response>;
  now: () => number;
  /** Base of the API (the one the online save found), or null when no server answers. */
  base: () => Promise<string | null>;
  /** Online save id, when the device has one. */
  save: () => string | undefined;
  /** The player's setting: when off, nothing is recorded nor sent. */
  enabled: () => boolean;
  id: () => string;
  /** Told of every event recorded. */
  tracked?: (type: string, data?: Record<string, EventValue>) => void;
}

/** Anonymous game statistics: a queue of events, sent in batches to POST /api/events. */
export class Telemetry {
  readonly device: string;
  readonly session: string;
  private hooks: TelemetryHooks;
  private version: string;
  private queue: EventRecord[] = [];
  private sending = false;
  /** API base once found; undefined until the first lookup. */
  private api: string | null | undefined = undefined;

  constructor(storage: Storage, hooks: TelemetryHooks, version: string) {
    this.hooks = hooks;
    this.version = version;
    let d = storage.getItem(DEVICE_KEY);
    if (!d || !ID.test(d)) {
      d = hooks.id();
      storage.setItem(DEVICE_KEY, d);
    }
    this.device = d;
    this.session = hooks.id();
  }

  get pending(): number {
    return this.queue.length;
  }

  track(type: string, data?: Record<string, EventValue>): void {
    if (!this.hooks.enabled()) return;
    this.hooks.tracked?.(type, data);
    this.queue.push(data ? { t: this.hooks.now(), type, data } : { t: this.hooks.now(), type });
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
  }

  /** Statistics switched off: what waits is dropped. */
  clear(): void {
    this.queue = [];
  }

  /**
   * Sends what waits, one batch per request. `closing`: the page is going away, so the request must survive it
   * and nothing can wait for the API lookup.
   */
  async flush(closing = false): Promise<void> {
    if (!this.hooks.enabled()) return this.clear();
    if (!this.queue.length || (this.sending && !closing)) return;
    if (this.api === undefined) {
      if (closing) return;
      this.api = await this.hooks.base();
      if (this.api === null) this.api = undefined;
    }
    const api = this.api;
    if (!api) return;
    this.sending = true;
    try {
      while (this.queue.length) {
        const events = this.queue.splice(0, BATCH);
        const save = this.hooks.save();
        const batch: EventBatch = {
          device: this.device,
          session: this.session,
          version: this.version,
          ...(save ? { save } : {}),
          events,
        };
        let res: Response | null = null;
        try {
          res = await this.hooks.fetch(`${api}/events`, {
            method: "POST",
            // text/plain keeps the request simple: no CORS preflight from a page served elsewhere.
            headers: { "Content-Type": "text/plain;charset=UTF-8" },
            body: JSON.stringify(batch),
            keepalive: closing,
          });
        } catch {
          res = null;
        }
        if (res && (res.ok || res.status === 400)) continue;
        // Unreachable or busy: keep the events for the next round.
        this.queue.unshift(...events);
        if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
        if (!res) this.api = undefined;
        break;
      }
    } finally {
      this.sending = false;
    }
  }
}
