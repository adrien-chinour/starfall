import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { adminCreds, checkBasic, parseDays, type AdminReport } from "./admin.ts";
import { createApp } from "./app.ts";
import type { EventBatch } from "../src/telemetry/protocol.ts";
import { EventStore } from "./events.ts";
import { report } from "./stats.ts";
import { SaveStore } from "./store.ts";

const DAY = 86_400_000;
const NOW = 20_000 * DAY + 15 * 3_600_000;
const creds = { user: "pilote", password: "un mot de passe long" };
const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`, "utf8").toString("base64")}`;

const batch = (device: string, session: string, version: string, events: EventBatch["events"]): EventBatch => ({
  device,
  session,
  version,
  events,
});

describe("admin access", () => {
  it("needs both variables, non-empty", () => {
    expect(adminCreds({ ADMIN_USER: "a", ADMIN_PASSWORD: "b" })).toEqual({ user: "a", password: "b" });
    expect(adminCreds({ ADMIN_USER: "a" })).toBeNull();
    expect(adminCreds({ ADMIN_USER: "", ADMIN_PASSWORD: "b" })).toBeNull();
    expect(adminCreds({})).toBeNull();
  });

  it("accepts exactly the configured user and password", () => {
    expect(checkBasic(basic("pilote", "un mot de passe long"), creds)).toBe(true);
    expect(checkBasic(basic("pilote", "un mot de passe lon"), creds)).toBe(false);
    expect(checkBasic(basic("Pilote", "un mot de passe long"), creds)).toBe(false);
    expect(checkBasic(undefined, creds)).toBe(false);
    expect(checkBasic("Bearer abc", creds)).toBe(false);
    expect(checkBasic(`Basic ${Buffer.from("pas-de-deux-points").toString("base64")}`, creds)).toBe(false);
    // A password may hold a colon: only the first one separates the user.
    expect(checkBasic(basic("a", "b:c"), { user: "a", password: "b:c" })).toBe(true);
  });

  it("offers fixed periods, 7 days otherwise", () => {
    expect(parseDays("30")).toBe(30);
    expect(parseDays("1")).toBe(1);
    expect(parseDays("12")).toBe(7);
    expect(parseDays(null)).toBe(7);
    expect(parseDays("abc")).toBe(7);
  });
});

describe("statistics report, dashboard figures", () => {
  it("counts players per day, versions and frame rates", () => {
    const db = new EventStore(":memory:");
    db.add(
      batch("dev-aaaaaa", "ses-111111", "0.12.0", [{ t: 1, type: "session_start", data: { touch: 1 } }]),
      NOW - DAY,
    );
    db.add(
      batch("dev-aaaaaa", "ses-222222", "0.12.0", [
        { t: 2, type: "perf", data: { fps: 60 } },
        { t: 3, type: "perf", data: { fps: 30 } },
        { t: 4, type: "quality_down", data: { dpr: 1, fps: 30 } },
      ]),
      NOW,
    );
    db.add(batch("dev-bbbbbb", "ses-333333", "0.11.0", [{ t: 5, type: "perf", data: { fps: 58 } }]), NOW);
    const r = report(db, 0);
    expect(r.daily).toEqual([
      { day: 19_999, devices: 1, sessions: 1 },
      { day: 20_000, devices: 2, sessions: 2 },
    ]);
    expect(r.versions).toEqual([
      { version: "0.12.0", sessions: 2 },
      { version: "0.11.0", sessions: 1 },
    ]);
    expect(r.perf).toEqual({ samples: 3, medianFps: 58, slowShare: 0.33, qualityDown: 1 });
    db.close();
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

describe("/admin", () => {
  let server: Server;
  let base: string;
  let store: SaveStore;
  let events: EventStore;
  let dist: string;
  const auth = { Authorization: basic(creds.user, creds.password) };

  /** A built site: the game's page, and the admin page with one hashed script (unless `admin` is false). */
  function site(admin = true): string {
    const dir = mkdtempSync(join(tmpdir(), "starfall-admin-"));
    writeFileSync(join(dir, "index.html"), "<title>Starfall</title>");
    if (admin) {
      mkdirSync(join(dir, "admin", "assets"), { recursive: true });
      writeFileSync(join(dir, "admin", "index.html"), "<title>Starfall admin</title>");
      writeFileSync(join(dir, "admin", "assets", "index-abc123.js"), "console.log(1)");
    }
    return dir;
  }

  async function start(admin?: typeof creds, built = true): Promise<void> {
    store = new SaveStore(":memory:");
    events = new EventStore(":memory:");
    dist = site(built);
    server = createServer(createApp({ store, events, admin, staticDir: dist, now: () => NOW }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    store.close();
    events.close();
    rmSync(dist, { recursive: true, force: true });
  });

  describe("without credentials configured", () => {
    beforeEach(() => start());
    it("does not exist, page, data or files", async () => {
      for (const path of ["/admin", "/admin/", "/admin/api/report", "/admin/assets/index-abc123.js"]) {
        expect((await fetch(`${base}${path}`)).status).toBe(404);
        expect((await fetch(`${base}${path}`, { headers: auth })).status).toBe(404);
      }
    });
  });

  describe("with credentials configured", () => {
    beforeEach(() => start(creds));

    it("asks the browser for credentials before the page, its files and its data", async () => {
      for (const path of [
        "/admin",
        "/admin/",
        "/admin/index.html",
        "/admin/assets/index-abc123.js",
        "/admin/api/report",
      ]) {
        const ask = await fetch(`${base}${path}`, { redirect: "manual" });
        expect(ask.status).toBe(401);
        expect(ask.headers.get("www-authenticate")).toBe('Basic realm="Starfall admin", charset="UTF-8"');
        expect(await ask.text()).not.toContain("Starfall admin");
      }
    });

    it("serves the page from dist/admin/, never kept, scripts from its own origin only", async () => {
      const moved = await fetch(`${base}/admin?days=30`, { headers: auth, redirect: "manual" });
      expect(moved.status).toBe(301);
      expect(moved.headers.get("location")).toBe("/admin/?days=30");
      const page = await fetch(`${base}/admin/`, { headers: auth });
      expect(page.status).toBe(200);
      expect(await page.text()).toContain("Starfall admin");
      expect(page.headers.get("cache-control")).toBe("no-store");
      expect(page.headers.get("content-security-policy")).toContain("script-src 'self'");
      expect(page.headers.get("content-security-policy")).toContain("connect-src 'self'");
      expect(page.headers.get("x-robots-tag")).toBe("noindex");
      const script = await fetch(`${base}/admin/assets/index-abc123.js`, { headers: auth });
      expect(script.status).toBe(200);
      expect(script.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
      expect(script.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    });

    it("answers the figures of the period as JSON", async () => {
      events.add(
        batch("dev-aaaaaa", "ses-111111", "0.12.1", [
          { t: 1, type: "session_start", data: { touch: 1 } },
          { t: 2, type: "mission_done", data: { id: "1.1", secs: 300, deaths: 1 } },
        ]),
        NOW - DAY,
      );
      store.create({ v: 8, progress: { level: 2 }, hullRatio: 1, savedAt: 0 }, NOW);
      const res = await fetch(`${base}/admin/api/report?days=30`, { headers: auth });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/json");
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = (await res.json()) as AdminReport;
      expect(body.days).toBe(30);
      expect(body.periods).toEqual([1, 7, 30, 90, 365]);
      expect(body.now).toBe(NOW);
      expect(body.report?.devices).toBe(1);
      expect(body.report?.missions).toEqual([{ id: "1.1", players: 1, medianMinutes: 5, medianDeaths: 1 }]);
      expect(body.saves).toEqual({ saves: 1, active: 1, devices: 1, shared: 0 });
      // The 30 days before hold nothing: no change to show. The new player's mission counts in how far they got.
      expect(body.previous?.devices).toBe(0);
      expect(body.insights?.funnel).toEqual({ players: 1, flew: 1, missions: [{ id: "1.1", players: 1 }] });
      expect(body.insights?.live).toBe(0);
      const fallback = (await (
        await fetch(`${base}/admin/api/report?days=12`, { headers: auth })
      ).json()) as AdminReport;
      expect(fallback.days).toBe(7);
      expect((await fetch(`${base}/admin/api/other`, { headers: auth })).status).toBe(404);
    });

    it("keeps the admin files out of the public route, however the path is written", async () => {
      // %61 is "a": decoded on disk, it would be dist/admin/ without the password.
      for (const path of [
        "/%61dmin/index.html",
        "/%61dmin/",
        "/x/..%2fadmin/index.html",
        "/%61dmin/assets/index-abc123.js",
      ]) {
        expect((await fetch(`${base}${path}`)).status).toBe(404);
        expect((await fetch(`${base}${path}`, { headers: auth })).status).toBe(404);
      }
      // ..%2f after /admin/ leaves the admin folder: not served under the password either.
      expect((await fetch(`${base}/admin/..%2findex.html`, { headers: auth })).status).toBe(404);
      expect(await (await fetch(`${base}/index.html`)).text()).toBe("<title>Starfall</title>");
    });

    it("refuses a wrong password, and every attempt after ten wrong ones", async () => {
      const wrong = { headers: { Authorization: basic(creds.user, "devine") } };
      for (let i = 0; i < 10; i++) expect((await fetch(`${base}/admin/api/report`, wrong)).status).toBe(401);
      expect((await fetch(`${base}/admin/api/report`, wrong)).status).toBe(429);
      expect((await fetch(`${base}/admin/api/report`, { headers: auth })).status).toBe(429);
    });

    it("answers only GET and HEAD", async () => {
      expect((await fetch(`${base}/admin/api/report`, { method: "POST", headers: auth })).status).toBe(404);
      const head = await fetch(`${base}/admin/api/report`, { method: "HEAD", headers: auth });
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
    });
  });

  describe("admin page not built", () => {
    beforeEach(() => start(creds, false));
    it("still answers the data, and 404 for the page", async () => {
      expect((await fetch(`${base}/admin/`, { headers: auth })).status).toBe(404);
      expect((await fetch(`${base}/admin/api/report`, { headers: auth })).status).toBe(200);
    });
  });
});
