import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createApp } from "../../server/app.ts";
import { SaveStore } from "../../server/store.ts";
import { newProgress } from "../game/state.ts";
import { decide, formatCode, readCreds, summary, type CloudCreds } from "./cloud.ts";
import { makeDoc, type SaveData, type Storage } from "./save.ts";
import { CloudSync, type SyncHooks } from "./sync.ts";

const creds = (rev: number, dirty: boolean, flushed?: number[]): CloudCreds => ({
  id: "s",
  token: "t",
  rev,
  dirty,
  ...(flushed ? { flushed } : {}),
});

describe("decide", () => {
  it("does nothing or sends when the revisions match", () => {
    expect(decide(creds(3, false), { rev: 3, savedAt: 0 }).action).toBe("none");
    expect(decide(creds(3, true), { rev: 3, savedAt: 0 }).action).toBe("push");
  });
  it("takes a newer server save, or flags a conflict when this device also changed", () => {
    expect(decide(creds(3, false), { rev: 5, savedAt: 0 }).action).toBe("pull");
    expect(decide(creds(3, true), { rev: 5, savedAt: 0 }).action).toBe("conflict");
  });
  it("recognises its own write sent while the page closed", () => {
    expect(decide(creds(3, false, [70, 77]), { rev: 4, savedAt: 70 })).toEqual({ action: "none", rev: 4 });
    expect(decide(creds(3, false, [70, 77]), { rev: 4, savedAt: 78 }).action).toBe("pull");
  });
  it("sends again when the server lost a write", () => {
    expect(decide(creds(6, false), { rev: 5, savedAt: 0 })).toEqual({ action: "push", rev: 5 });
  });
});

describe("summary and codes", () => {
  it("names grade, level and mission", () => {
    const p = { ...newProgress(), level: 7, questIndex: 6 };
    expect(summary(makeDoc(p, 1, 0))).toBe("Lieutenant · niv. 7 · mission 2.2");
    expect(summary({ progress: { level: 12, questIndex: 99 } })).toContain("quête terminée");
    expect(formatCode("ABCDEFGH")).toBe("ABCD-EFGH");
    expect(formatCode("0123456789ABCDEF")).toBe("0123-4567-89AB-CDEF");
  });
});

class Memory implements Storage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}

describe("CloudSync against the real server", () => {
  let store: SaveStore;
  let server: Server;
  let api: string;
  let clock = 1_000_000;

  beforeEach(async () => {
    store = new SaveStore(":memory:");
    server = createServer(createApp({ store }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    store.close();
  });

  /** A device: its own storage, its own sync, and the saves it was asked to adopt. */
  function device(storage = new Memory()) {
    const adopted: Record<string, unknown>[] = [];
    const hooks: SyncHooks = {
      fetch,
      now: () => clock,
      adopt: (d) => void adopted.push(d),
      canAdopt: () => true,
      changed: () => undefined,
    };
    return { storage, adopted, hooks, sync: new CloudSync(storage, hooks, [api]) };
  }

  const doc = (level: number, questIndex: number): SaveData =>
    makeDoc({ ...newProgress(), level, questIndex }, 1, (clock += 1000));

  // Generous: the whole suite runs in parallel and a round trip to the test server can take a while.
  const settle = () => new Promise((r) => setTimeout(r, 150));

  it("creates the online save after the first mission only", async () => {
    const a = device();
    a.sync.saved(doc(1, 0), true);
    await settle();
    expect(readCreds(a.storage)).toBeNull();
    a.sync.saved(doc(2, 1), true);
    await settle();
    const c = readCreds(a.storage);
    expect(c?.rev).toBe(1);
    expect(c?.recovery).toHaveLength(16);
    expect(a.sync.view.active).toBe(true);
  });

  it("moves a save to a second device with a link code, then keeps both in step", async () => {
    const a = device();
    await a.sync.check(doc(11, 10), true);
    a.sync.saved(doc(11, 11), true);
    await settle();
    await a.sync.link();
    const code = a.sync.view.link?.code ?? "";
    const b = device();
    expect(await b.sync.claim(formatCode(code).toLowerCase())).toBeNull();
    expect(b.adopted.at(-1)?.progress).toMatchObject({ level: 11, questIndex: 11 });
    expect(await device().sync.claim(code)).toBe("Code inconnu ou expiré.");

    b.sync.saved(doc(12, 11), true);
    await settle();
    clock += 30_000;
    await a.sync.check(null, true);
    expect(a.adopted.at(-1)?.progress).toMatchObject({ level: 12 });
    expect(readCreds(a.storage)?.rev).toBe(readCreds(b.storage)?.rev);
  });

  it("asks the player when two devices changed the same save", async () => {
    const a = device();
    a.sync.saved(doc(5, 5), true);
    await settle();
    await a.sync.link();
    const b = device();
    await b.sync.claim(a.sync.view.link?.code ?? "");
    b.sync.saved(doc(6, 6), true);
    await settle();
    a.sync.saved(doc(7, 7), true);
    await settle();
    expect(a.sync.view.status).toBe("conflict");
    expect(a.sync.view.conflict?.remote.doc.progress).toMatchObject({ level: 6 });
    await a.sync.resolveConflict("local");
    expect(a.sync.view.status).toBe("idle");
    const id = readCreds(a.storage)?.id ?? "";
    expect(store.get(id)?.doc.progress).toMatchObject({ level: 7 });
  });

  it("takes the other device's progress when this one only repeated periodic saves", async () => {
    const a = device();
    const base = doc(10, 9);
    a.sync.saved(base, true);
    await settle();
    await a.sync.link();
    const b = device();
    await b.sync.claim(a.sync.view.link?.code ?? "");
    b.sync.saved(doc(11, 10), true);
    await settle();
    clock += 120_000;
    a.sync.saved({ ...base, savedAt: (clock += 10_000) }, false);
    a.sync.saved({ ...base, savedAt: (clock += 10_000) }, true);
    await settle();
    expect(a.sync.view.dirty).toBe(false);
    await a.sync.check(null, true);
    expect(a.sync.view.status).toBe("idle");
    expect(a.adopted.at(-1)?.progress).toMatchObject({ level: 11 });
  });

  it("restores with the recovery code on a new device", async () => {
    const a = device();
    a.sync.saved(doc(9, 8), true);
    await settle();
    const recovery = readCreds(a.storage)?.recovery ?? "";
    const b = device();
    expect(await b.sync.claim(recovery)).toBeNull();
    expect(b.adopted.at(-1)?.progress).toMatchObject({ level: 9 });
    expect(readCreds(b.storage)?.recovery).toBe(recovery);
  });

  it("does not see a conflict after its own write sent while the page closed", async () => {
    const a = device();
    a.sync.saved(doc(4, 3), true);
    await settle();
    const last = doc(4, 4);
    a.sync.saved(last, false);
    a.sync.flush(last);
    await settle();
    const reloaded = device(a.storage);
    clock += 60_000;
    await reloaded.sync.check(last, true);
    expect(reloaded.sync.view.status).toBe("idle");
    expect(reloaded.adopted).toHaveLength(0);
    expect(readCreds(a.storage)?.rev).toBe(2);
  });

  for (const answered of [true, false])
    it(`keeps syncing when the player hides the tab twice and plays on, answers ${answered ? "read" : "lost"}`, async () => {
      const a = device();
      if (!answered)
        a.hooks.fetch = async (url, init) => {
          const res = await fetch(url, init);
          if (init?.keepalive) throw new TypeError("page frozen");
          return res;
        };
      a.sync.saved(doc(4, 3), true);
      await settle();
      for (const quest of [4, 5]) {
        const hidden = doc(4, quest);
        a.sync.saved(hidden, false);
        a.sync.flush(hidden);
        await settle();
      }
      a.sync.saved(doc(5, 6), true);
      await settle();
      expect(a.sync.view.status).toBe("idle");
      const c = readCreds(a.storage);
      expect(c?.dirty).toBe(false);
      expect(store.get(c?.id ?? "")?.doc.progress).toMatchObject({ level: 5, questIndex: 6 });
    });

  it("still asks the player when another device wrote after the hidden tab", async () => {
    const a = device();
    a.sync.saved(doc(4, 3), true);
    await settle();
    await a.sync.link();
    const hidden = doc(4, 4);
    a.sync.saved(hidden, false);
    a.sync.flush(hidden);
    await settle();
    const b = device();
    await b.sync.claim(a.sync.view.link?.code ?? "");
    b.sync.saved(doc(6, 6), true);
    await settle();
    a.sync.saved(doc(5, 5), true);
    await settle();
    expect(a.sync.view.status).toBe("conflict");
  });

  it("reads what the previous versions of the game kept", () => {
    const storage = new Memory();
    storage.setItem("starfall.cloud", JSON.stringify({ ...creds(3, true), flushedAt: 77 }));
    expect(readCreds(storage)).toEqual(creds(3, true, [77]));
  });

  it("does not see a conflict after the two writes of a closing page (hidden, then pagehide)", async () => {
    const a = device();
    a.sync.saved(doc(4, 3), true);
    await settle();
    const p = { ...newProgress(), level: 4, questIndex: 4 };
    // The page is hidden, then closed: the game saves and sends twice, the same content a few ms apart.
    const hidden = makeDoc(p, 1, (clock += 1000));
    a.sync.saved(hidden, false);
    a.sync.flush(hidden);
    const closed = makeDoc(p, 1, (clock += 5));
    a.sync.saved(closed, false);
    a.sync.flush(closed);
    await settle();
    const reloaded = device(a.storage);
    clock += 60_000;
    await reloaded.sync.check(closed, true);
    expect(reloaded.sync.view.status).toBe("idle");
    expect(reloaded.sync.view.conflict).toBeUndefined();
    expect(reloaded.adopted).toHaveLength(0);
    expect(readCreds(a.storage)?.dirty).toBe(false);
  });

  it("does not see a conflict when an ordinary send and the closing send race with the same content", async () => {
    const a = device();
    a.sync.saved(doc(4, 3), true);
    await settle();
    clock += 120_000;
    const last = doc(4, 4);
    // Past the minute between sends: this save goes at once, and the page closes at the same moment.
    a.sync.saved(last, false);
    a.sync.flush(last);
    await settle();
    expect(a.sync.view.status).toBe("idle");
    expect(a.sync.view.conflict).toBeUndefined();
    const reloaded = device(a.storage);
    clock += 60_000;
    await reloaded.sync.check(last, true);
    expect(reloaded.sync.view.status).toBe("idle");
    expect(reloaded.sync.view.conflict).toBeUndefined();
  });

  it("starts a new online save when the server forgot the device", async () => {
    const storage = new Memory();
    storage.setItem("starfall.cloud", JSON.stringify(creds(3, false)));
    const a = device(storage);
    await a.sync.check(doc(3, 2), true);
    expect(readCreds(storage)).toBeNull();
    expect(a.sync.view.active).toBe(false);
  });
});

describe("API discovery", () => {
  const hooks = (f: typeof fetch): SyncHooks => ({
    fetch: f,
    now: () => 0,
    adopt: () => undefined,
    canAdopt: () => true,
    changed: () => undefined,
  });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("falls back to the remote API when the page's server is not the API", async () => {
    const seen: string[] = [];
    const f = (async (url: string) => {
      seen.push(url);
      return url.startsWith("/api") ? new Response("<html>", { status: 404 }) : json({ ok: true });
    }) as unknown as typeof fetch;
    const s = new CloudSync(new Memory(), hooks(f), ["/api", "https://remote/api"]);
    await s.check(null, true);
    expect(seen).toEqual(["/api/health", "https://remote/api/health"]);
    expect(s.view.status).toBe("off");
  });

  it("stays offline, without trying another server, when the page's server does not answer", async () => {
    const seen: string[] = [];
    const f = (async (url: string) => {
      seen.push(url);
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    const s = new CloudSync(new Memory(), hooks(f), ["/api", "https://remote/api"]);
    await s.check(null, true);
    expect(seen).toEqual(["/api/health"]);
    expect(s.view.status).toBe("offline");
  });
});
