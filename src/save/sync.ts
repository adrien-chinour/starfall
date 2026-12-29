import {
  asConflict,
  CloudApi,
  CloudError,
  contentKey,
  decide,
  isOwnWrite,
  readCreds,
  REMOTE_API,
  writeCreds,
  type CloudCreds,
} from "./cloud.ts";
import type { CloudDoc, LinkCode, RemoteSave } from "./protocol.ts";
import type { SaveData, Storage } from "./save.ts";

export type CloudStatus = "off" | "connecting" | "idle" | "syncing" | "offline" | "conflict";

/** What the screens show about the online save. */
export interface CloudView {
  status: CloudStatus;
  /** An online save exists for this device. */
  active: boolean;
  rev: number;
  dirty: boolean;
  recovery?: string;
  link?: LinkCode;
  conflict?: { local: SaveData; remote: RemoteSave };
  error?: string;
}

export interface SyncHooks {
  fetch: typeof fetch;
  now: () => number;
  /** Replace the running game with a save received from the server. */
  adopt: (doc: Record<string, unknown>) => void;
  /** True when a received save may replace the game now (title or station screen). */
  canAdopt: () => boolean;
  changed: () => void;
}

/** Sends at most one ordinary save per minute; docking, missions and level-ups go at once. */
export const PUSH_GAP = 60_000;
/** Sends of a hidden page remembered until an ordinary one succeeds. */
const FLUSHES = 10;
/** The first completed mission creates the online save: no rows for visitors who only look. */
export const CREATE_AT_QUEST = 1;

const toCloud = (d: SaveData): CloudDoc => d as unknown as CloudDoc;

/** Keeps the local save and the online save in step. Lives outside the simulation; every network error is soft. */
export class CloudSync {
  view: CloudView = { status: "off", active: false, rev: 0, dirty: false };
  private storage: Storage;
  private hooks: SyncHooks;
  private bases: string[];
  private api: CloudApi | null = null;
  private creds: CloudCreds | null;
  private latest: SaveData | null = null;
  private lastPush = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy: Promise<unknown> | null = null;
  private again = false;
  private lastCheck = 0;
  private lastCreate = -Infinity;
  private resolving: Promise<CloudApi | null> | null = null;
  /** Content of the last document sent while the page was closing. */
  private flushedKey: string | null = null;

  constructor(storage: Storage, hooks: SyncHooks, bases = ["/api", REMOTE_API]) {
    this.storage = storage;
    this.hooks = hooks;
    this.bases = [...new Set(bases)];
    this.creds = readCreds(storage);
    this.refresh();
  }

  private refresh(patch: Partial<CloudView> = {}): void {
    const c = this.creds;
    this.view = {
      ...this.view,
      active: !!c,
      rev: c?.rev ?? 0,
      dirty: c?.dirty ?? false,
      recovery: c?.recovery,
      ...patch,
    };
    this.hooks.changed();
  }

  private save(c: CloudCreds | null): void {
    this.creds = c;
    writeCreds(this.storage, c);
  }

  /**
   * The page's own server when it has the API, the production server otherwise. A base that does not answer at all
   * (slow network, server restarting) stops the search: we retry later rather than fall back to another server.
   */
  private resolve(): Promise<CloudApi | null> {
    if (this.api) return Promise.resolve(this.api);
    this.resolving ??= (async () => {
      for (const b of this.bases) {
        const api = new CloudApi(b, this.hooks.fetch);
        const r = await api.probe();
        if (r === "api") return (this.api = api);
        if (r === "down") return null;
      }
      return null;
    })().finally(() => {
      this.resolving = null;
    });
    return this.resolving;
  }

  /** Base of the API once found (statistics use the same server), or null when none answers. */
  async base(): Promise<string | null> {
    return (await this.resolve())?.base ?? null;
  }

  /** The server holds exactly what this device has: not a conflict, whatever the revisions say. */
  private sameAsLocal(remote: { progress: unknown; hullRatio: number }): boolean {
    return !!this.latest && contentKey(this.latest) === contentKey(remote);
  }

  /** Takes the server's revision of a save whose content this device already has. */
  private alreadySynced(rev: number, remote: { progress: unknown; hullRatio: number }): void {
    if (!this.creds) return;
    this.save({ ...this.creds, rev, dirty: false, flushed: undefined, synced: contentKey(remote) });
    this.refresh({ status: "idle", conflict: undefined, error: undefined });
  }

  /** Id of the online save, when this device has one. */
  get saveId(): string | undefined {
    return this.creds?.id;
  }

  private fail(e: unknown): void {
    if (e instanceof CloudError && e.status === 401) {
      // The server no longer knows this device: start a new online save at the next write.
      this.save(null);
      this.refresh({ status: "off", error: undefined });
      return;
    }
    this.refresh({ status: "offline" });
  }

  /** At launch, and when the player is back at a station: compare with the server and act. */
  async check(local: SaveData | null, force = false): Promise<void> {
    const t = this.hooks.now();
    if (!force && t - this.lastCheck < 20_000) return;
    this.lastCheck = t;
    if (local) this.latest = local;
    if (!this.creds) {
      this.refresh({ status: "connecting" });
      this.refresh({ status: (await this.resolve()) ? "off" : "offline" });
      return;
    }
    if (this.view.status === "conflict") return;
    this.refresh({ status: "connecting" });
    const api = await this.resolve();
    if (!api || !this.creds) return this.refresh({ status: "offline" });
    try {
      const remote = await api.get(this.creds.token);
      const { action, rev } = decide(this.creds, { rev: remote.rev, savedAt: remote.doc.savedAt });
      if (action === "conflict" && this.sameAsLocal(remote.doc)) {
        this.alreadySynced(remote.rev, remote.doc);
      } else if (action === "none") {
        // Same revision, or this device's own closing write: the server holds `remote`, so only a different local
        // content is still to send.
        const dirty = this.latest ? !this.sameAsLocal(remote.doc) : this.creds.dirty;
        this.save({ ...this.creds, rev, dirty, flushed: undefined, synced: contentKey(remote.doc) });
        this.refresh({ status: "idle" });
      } else if (action === "push") {
        this.save({ ...this.creds, rev, dirty: true, flushed: undefined });
        if (this.latest) await this.push(true);
        else this.refresh({ status: "idle" });
      } else if (action === "pull" || !this.latest) {
        if (!this.hooks.canAdopt()) return this.refresh({ status: "idle" });
        this.hooks.adopt(remote.doc as unknown as Record<string, unknown>);
        this.save({
          ...this.creds,
          rev: remote.rev,
          dirty: false,
          flushed: undefined,
          synced: contentKey(remote.doc),
        });
        this.refresh({ status: "idle" });
      } else {
        this.refresh({ status: "conflict", conflict: { local: this.latest, remote } });
      }
    } catch (e) {
      this.fail(e);
    }
  }

  /** After every local save. `important`: docking, take-off, mission, level. */
  saved(doc: SaveData, important: boolean): void {
    this.latest = doc;
    if (!this.creds) {
      if (doc.progress.questIndex >= CREATE_AT_QUEST && this.hooks.now() - this.lastCreate > PUSH_GAP)
        void this.enable();
      return;
    }
    if (!this.creds.dirty) {
      // Periodic saves repeat the same content: only a real change has to reach the server.
      if (contentKey(doc) === this.creds.synced) return;
      this.save({ ...this.creds, dirty: true });
      this.refresh();
    }
    if (this.view.status === "conflict") return;
    const wait = this.lastPush + PUSH_GAP - this.hooks.now();
    if (important || wait <= 0) void this.push();
    else if (!this.timer) this.timer = setTimeout(() => void this.push(), wait);
  }

  /** Creates the online save from the current game (automatic after the first mission, or asked from the station). */
  async enable(): Promise<void> {
    if (this.creds || this.busy || !this.latest) return;
    this.lastCreate = this.hooks.now();
    const doc = this.latest;
    const job = (async () => {
      const api = await this.resolve();
      if (!api) return this.refresh({ status: "offline" });
      try {
        const c = await api.create(toCloud(doc));
        this.save({
          id: c.id,
          token: c.token,
          rev: c.rev,
          dirty: this.latest !== doc,
          recovery: c.recovery,
          synced: contentKey(doc),
        });
        this.lastPush = this.hooks.now();
        this.refresh({ status: "idle", error: undefined });
      } catch (e) {
        this.fail(e);
      }
    })();
    this.busy = job;
    await job;
    this.busy = null;
  }

  private async push(force = false): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.busy) {
      this.again = true;
      return;
    }
    const c = this.creds;
    const doc = this.latest;
    if (!c || !doc || (!c.dirty && !force)) return;
    const job = (async () => {
      const api = await this.resolve();
      if (!api) return this.refresh({ status: "offline" });
      this.refresh({ status: "syncing" });
      this.lastPush = this.hooks.now();
      try {
        const r = await api.put(c.token, toCloud(doc), c.rev);
        if (!this.creds) return;
        this.save({
          ...this.creds,
          rev: r.rev,
          dirty: this.latest !== doc,
          flushed: undefined,
          synced: contentKey(doc),
        });
        this.refresh({ status: "idle", error: undefined });
      } catch (e) {
        const conflict = asConflict(e);
        if (conflict && this.sameAsLocal(conflict.doc)) this.alreadySynced(conflict.rev, conflict.doc);
        else if (
          conflict &&
          this.creds &&
          isOwnWrite({ ...this.creds, rev: c.rev }, { rev: conflict.rev, savedAt: conflict.doc.savedAt })
        ) {
          // The tab was hidden, then the player went on: send the rest on top of what was sent then.
          this.save({ ...this.creds, rev: conflict.rev, dirty: true, synced: contentKey(conflict.doc) });
          this.again = true;
        } else if (conflict && this.latest)
          this.refresh({ status: "conflict", conflict: { local: this.latest, remote: { ...conflict, updatedAt: 0 } } });
        else this.fail(e);
      }
    })();
    this.busy = job;
    await job;
    this.busy = null;
    if (this.again) {
      this.again = false;
      if (this.creds?.dirty) void this.push();
    }
  }

  /** The page is hidden or closing: last chance to send. The answer is read only if the page is still there. */
  flush(doc: SaveData): void {
    const c = this.creds;
    if (!c || !this.api || this.view.status === "conflict" || !c.dirty) return;
    // Hidden, then closed: the page saves twice with the same content. A second write on the same revision would be
    // refused, and remembering its time would hide the first one from the next launch (a false conflict).
    const key = contentKey(doc);
    if (c.flushed?.length && key === this.flushedKey) return;
    this.flushedKey = key;
    this.save({ ...c, flushed: [...(c.flushed ?? []), doc.savedAt].slice(-FLUSHES) });
    void this.api
      .put(c.token, toCloud(doc), c.rev, true)
      .then(({ rev }) => {
        const now = this.creds;
        if (!now || now.id !== c.id || now.rev !== c.rev) return;
        this.save({ ...now, rev, dirty: !this.latest || contentKey(this.latest) !== key, synced: key });
        this.refresh();
      })
      .catch(() => undefined);
  }

  /** Conflict answered by the player. */
  async resolveConflict(keep: "local" | "remote"): Promise<void> {
    const cf = this.view.conflict;
    const c = this.creds;
    if (!cf || !c) return;
    if (keep === "remote") {
      this.hooks.adopt(cf.remote.doc as unknown as Record<string, unknown>);
      this.save({ ...c, rev: cf.remote.rev, dirty: false, flushed: undefined, synced: contentKey(cf.remote.doc) });
      this.refresh({ status: "idle", conflict: undefined });
      return;
    }
    this.latest = cf.local;
    this.save({ ...c, rev: cf.remote.rev, dirty: true, flushed: undefined });
    this.refresh({ status: "idle", conflict: undefined });
    await this.push(true);
  }

  /** Short code for another device, valid ten minutes. */
  async link(): Promise<void> {
    const api = await this.resolve();
    if (!api || !this.creds) return this.refresh({ status: "offline" });
    try {
      this.refresh({ link: await api.link(this.creds.token), error: undefined });
    } catch (e) {
      this.fail(e);
    }
  }

  async renewRecovery(): Promise<void> {
    const api = await this.resolve();
    if (!api || !this.creds) return this.refresh({ status: "offline" });
    try {
      const { recovery } = await api.recovery(this.creds.token);
      this.save({ ...this.creds, recovery });
      this.refresh({ error: undefined });
    } catch (e) {
      this.fail(e);
    }
  }

  /** Takes over an online save with a link or recovery code. Returns an error message, or null when done. */
  async claim(code: string): Promise<string | null> {
    const api = await this.resolve();
    if (!api) return "Serveur de sauvegarde injoignable.";
    try {
      const r = await api.claim(code);
      this.hooks.adopt(r.doc as unknown as Record<string, unknown>);
      this.save({
        id: r.id,
        token: r.token,
        rev: r.rev,
        dirty: false,
        synced: contentKey(r.doc),
        ...(r.recovery ? { recovery: r.recovery } : {}),
      });
      this.refresh({ status: "idle", conflict: undefined, link: undefined, error: undefined });
      return null;
    } catch (e) {
      if (e instanceof CloudError && e.status === 404) return "Code inconnu ou expiré.";
      if (e instanceof CloudError && e.status === 429) return "Trop d'essais : réessayez dans quelques minutes.";
      return "Serveur de sauvegarde injoignable.";
    }
  }

  /** New game on this device: it leaves its online save, still reachable with the recovery code. */
  forget(): void {
    this.save(null);
    this.latest = null;
    this.refresh({ status: this.api ? "off" : this.view.status, link: undefined, conflict: undefined });
  }
}
