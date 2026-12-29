import { mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createVigie, type Catalog, type NodeVigie } from "@adrien-chinour/vigie/node";
import type { CloudDoc } from "../src/save/protocol.ts";
import { createApp } from "./app.ts";
import { measureSaves } from "./measures.ts";
import { HISTORY, LINK_TTL, normalizeCode, SaveStore } from "./store.ts";

const doc = (level: number): CloudDoc => ({ v: 2, progress: { level, questIndex: 3 }, hullRatio: 1, savedAt: level });

describe("SaveStore", () => {
  let s: SaveStore;
  beforeEach(() => {
    s = new SaveStore(":memory:");
  });
  afterEach(() => s.close());

  it("creates a save readable with its device token", () => {
    const c = s.create(doc(4), 1000);
    expect(c.rev).toBe(1);
    expect(c.recovery).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
    const id = s.auth(c.token, 2000);
    expect(id).toBe(c.id);
    expect(s.get(c.id)?.doc.progress.level).toBe(4);
    expect(s.auth("nope", 2000)).toBeNull();
  });

  it("writes on the current revision and refuses an outdated one", () => {
    const c = s.create(doc(4), 1000);
    const ok = s.put(c.id, doc(5), 1, 2000);
    expect(ok).toEqual({ ok: true, value: { rev: 2 } });
    const stale = s.put(c.id, doc(9), 1, 3000);
    expect(stale.ok).toBe(false);
    expect(stale.value.rev).toBe(2);
    expect((stale.value as { doc: CloudDoc }).doc.progress.level).toBe(5);
    expect(s.get(c.id)?.doc.progress.level).toBe(5);
  });

  it("keeps the last revisions only", () => {
    const c = s.create(doc(1), 0);
    for (let i = 1; i <= HISTORY + 5; i++) s.put(c.id, doc(i + 1), i, i);
    const h = s.history(c.id);
    expect(h.length).toBe(HISTORY);
    expect(h[0].rev).toBe(HISTORY + 6);
  });

  it("hands the save over with a single-use link code that expires", () => {
    const c = s.create(doc(7), 0);
    const l = s.link(c.id, 1000);
    expect(l.code).toHaveLength(8);
    const claimed = s.claim(`${l.code.slice(0, 4).toLowerCase()}-${l.code.slice(4)}`, 2000);
    expect(claimed?.id).toBe(c.id);
    expect(claimed?.doc.progress.level).toBe(7);
    expect(claimed?.token).not.toBe(c.token);
    expect(s.auth(claimed?.token ?? "", 3000)).toBe(c.id);
    expect(s.claim(l.code, 2500)).toBeNull();
    const late = s.link(c.id, 10_000);
    expect(s.claim(late.code, 10_000 + LINK_TTL + 1)).toBeNull();
  });

  it("restores with the recovery code, which a renewal replaces", () => {
    const c = s.create(doc(8), 0);
    const r = s.claim(c.recovery, 100);
    expect(r?.id).toBe(c.id);
    expect(r?.recovery).toBe(c.recovery);
    expect(s.claim(c.recovery, 200)?.id).toBe(c.id);
    const fresh = s.renewRecovery(c.id);
    expect(s.claim(c.recovery, 300)).toBeNull();
    expect(s.claim(fresh, 300)?.id).toBe(c.id);
  });

  it("folds look-alike letters when reading a code", () => {
    expect(normalizeCode(" ab1o-il2z ")).toBe("AB10112Z");
  });
});

describe("HTTP API", () => {
  let s: SaveStore;
  let server: Server;
  let base: string;
  let dir: string;
  let t = 0;

  beforeEach(async () => {
    s = new SaveStore(":memory:");
    dir = mkdtempSync(join(tmpdir(), "starfall-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "index.html"), "<title>Starfall</title>");
    writeFileSync(join(dir, "assets", "app-1.js"), "console.log(1)");
    mkdirSync(join(dir, "design", "assets"), { recursive: true });
    writeFileSync(join(dir, "design", "index.html"), "<title>Starfall, système de design</title>");
    writeFileSync(join(dir, "design", "assets", "board-1.js"), "console.log(2)");
    server = createServer(createApp({ store: s, staticDir: dir, now: () => t }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    s.close();
    rmSync(dir, { recursive: true });
  });

  const call = (method: string, path: string, body?: unknown, token?: string) =>
    fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it("answers an uptime probe, with GET as with HEAD", async () => {
    const get = await call("GET", "/api/health");
    expect(get.status).toBe(200);
    expect(await get.json()).toEqual({ ok: true });
    const head = await call("HEAD", "/api/health");
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });

  it("syncs a save between two devices and reports conflicts", async () => {
    const created = (await (await call("POST", "/api/saves", { doc: doc(5) })).json()) as { token: string };
    let r = await call("PUT", "/api/saves/me", { doc: doc(6), baseRev: 1 }, created.token);
    expect(r.status).toBe(200);
    const link = (await (await call("POST", "/api/saves/me/link", {}, created.token)).json()) as { code: string };
    const other = (await (await call("POST", "/api/claim", { code: link.code })).json()) as {
      token: string;
      rev: number;
      doc: CloudDoc;
    };
    expect(other.rev).toBe(2);
    expect(other.doc.progress.level).toBe(6);
    r = await call("PUT", "/api/saves/me", { doc: doc(7), baseRev: 2 }, other.token);
    expect(r.status).toBe(200);
    r = await call("PUT", "/api/saves/me", { doc: doc(9), baseRev: 2 }, created.token);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { rev: number }).rev).toBe(3);
    const got = (await (await call("GET", "/api/saves/me", undefined, created.token)).json()) as { doc: CloudDoc };
    expect(got.doc.progress.level).toBe(7);
  });

  it("rejects bad documents, unknown tokens and unknown codes", async () => {
    expect((await call("POST", "/api/saves", { doc: { v: "x" } })).status).toBe(400);
    expect((await call("POST", "/api/saves", { doc: { ...doc(1), progress: [] } })).status).toBe(400);
    expect((await call("GET", "/api/saves/me", undefined, "forged")).status).toBe(401);
    expect((await call("GET", "/api/saves/me")).status).toBe(401);
    expect((await call("POST", "/api/claim", { code: "ABCD-EFGH" })).status).toBe(404);
    const big = { doc: { ...doc(1), progress: { pad: "x".repeat(70_000) } } };
    expect((await call("POST", "/api/saves", big)).status).toBe(413);
  });

  it("answers CORS preflights and limits the creation rate", async () => {
    const pre = await fetch(`${base}/api/saves/me`, { method: "OPTIONS" });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("*");
    expect(pre.headers.get("access-control-allow-headers")).toContain("Authorization");
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await call("POST", "/api/saves", { doc: doc(1) })).status;
    expect(last).toBe(429);
    t += 3600_001;
    expect((await call("POST", "/api/saves", { doc: doc(1) })).status).toBe(201);
  });

  it("serves the game with cache rules and never leaves the static folder", async () => {
    const index = await fetch(`${base}/`);
    expect(index.status).toBe(200);
    expect(index.headers.get("cache-control")).toBe("no-cache");
    expect(await index.text()).toContain("Starfall");
    const asset = await fetch(`${base}/assets/app-1.js`);
    expect(asset.headers.get("cache-control")).toContain("immutable");
    expect(asset.headers.get("content-type")).toContain("javascript");
    expect((await fetch(`${base}/%2e%2e/%2e%2e/etc/passwd`)).status).toBe(404);
    expect((await fetch(`${base}/missing.js`)).status).toBe(404);
    expect((await fetch(`${base}/%E0%A4%A`)).status).toBe(404);
  });

  it("serves the design board under /design/, with the trailing slash its relative links need", async () => {
    const bare = await fetch(`${base}/design`, { redirect: "manual" });
    expect(bare.status).toBe(301);
    expect(bare.headers.get("location")).toBe("/design/");
    const page = await fetch(`${base}/design/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("système de design");
    const asset = await fetch(`${base}/design/assets/board-1.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get("cache-control")).toContain("immutable");
  });

  it("copies the database to a backup file", () => {
    const c = s.create(doc(3), 0);
    const target = join(dir, "backup.db");
    s.backup(target);
    expect(existsSync(target)).toBe(true);
    const copy = new SaveStore(target);
    expect(copy.get(c.id)?.doc.progress.level).toBe(3);
    copy.close();
  });

  it("counts saves, recent writes, devices and saves on several devices", () => {
    const s = new SaveStore(":memory:");
    const doc = { v: 8, progress: { level: 3 }, hullRatio: 1, savedAt: 0 };
    const a = s.create(doc, 1000);
    s.create(doc, 1000);
    s.put(a.id, doc, 1, 5000);
    const link = s.link(a.id, 5000);
    s.claim(link.code, 5000);
    expect(s.summary(4000)).toEqual({ saves: 2, active: 1, devices: 3, shared: 1 });
    s.close();
  });
});

describe("Vigie", () => {
  const start = async (vigie?: NodeVigie<Catalog>) => {
    const store = new SaveStore(":memory:");
    const server = createServer(createApp({ store, vigie }));
    await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return { base, stop: () => (server.close(), store.close()) };
  };

  it("relays the player's batch, and ties its own timings to the visit", async () => {
    const sent: { source: string; signals: { name: string; session?: string }[] }[] = [];
    const vigie = createVigie({
      release: "1",
      endpoint: "http://vigie.test",
      key: "secret",
      fetch: ((_url: string, init: RequestInit) => {
        sent.push(JSON.parse(init.body as string));
        return Promise.resolve(new Response(null, { status: 202 }));
      }) as unknown as typeof fetch,
    });
    const { base, stop } = await start(vigie);
    const body = JSON.stringify({ id: "batch-1", signals: [] });
    expect((await fetch(`${base}/api/vigie`, { method: "POST", body })).status).toBe(202);
    await fetch(`${base}/api/saves/me`, { headers: { "x-vigie-session": "session-1" } });
    await fetch(`${base}/api/invented`);
    await vigie.flush();
    stop();
    expect(sent[0].source).toBe("browser");
    expect(sent[1].signals).toMatchObject([{ name: "GET /api/saves/me", session: "session-1" }]);
  });

  it("does not report a request the player interrupted, but still reports a failure", async () => {
    const reported: string[] = [];
    const vigie = createVigie({ release: "1" });
    vigie.error = (e) => void reported.push((e as Error).message);
    const { base, stop } = await start(vigie);
    const socket = connect(Number(new URL(base).port), "127.0.0.1");
    socket.write('POST /api/vigie HTTP/1.1\r\nHost: x\r\nContent-Length: 500\r\n\r\n{"id"');
    await new Promise((r) => setTimeout(r, 100));
    socket.destroy();
    await new Promise((r) => setTimeout(r, 100));
    expect(reported).toEqual([]);
    vigie.relay = () => Promise.reject(new Error("broken"));
    expect((await fetch(`${base}/api/vigie`, { method: "POST", body: "{}" })).status).toBe(500);
    expect(reported).toEqual(["broken"]);
    stop();
  });

  it("counts what the server keeps", () => {
    const store = new SaveStore(":memory:");
    const day = 24 * 3600_000;
    store.create(doc(1), 0);
    const recent = store.create(doc(2), 2 * day);
    store.claim(store.link(recent.id, 2 * day).code, 2 * day);
    const sent: Record<string, number> = {};
    measureSaves(store, { metric: (name, value) => void (sent[name] = value) }, 2 * day + 1000);
    store.close();
    expect(sent).toEqual({ cloud_saves: 2, cloud_saves_day: 1, cloud_devices: 3, cloud_shared: 1 });
  });

  it("drops the batches when Vigie is not configured", async () => {
    const { base, stop } = await start();
    expect((await fetch(`${base}/api/vigie`, { method: "POST", body: "{}" })).status).toBe(204);
    stop();
  });
});
