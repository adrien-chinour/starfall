import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { adminCreds, checkBasic, esc, parseDays, renderAdmin } from "./admin.ts";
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

describe("dashboard page", () => {
  const empty = report(new EventStore(":memory:"), 0);

  it("escapes what players' browsers sent", () => {
    const html = renderAdmin({
      report: {
        ...empty,
        errors: [{ msg: '<script>alert("x")</script>', count: 2 }],
        bosses: [{ name: "<img src=x onerror=alert(1)>", spawns: 1, kills: 0, medianSeconds: 0 }],
        versions: [{ version: '"><b>', sessions: 1 }],
      },
      saves: { saves: 0, active: 0, devices: 0, shared: 0 },
      days: 7,
      now: NOW,
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain('"><b>');
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    expect(esc(`a&b<'`)).toBe("a&amp;b&lt;&#39;");
  });

  it("shows every day of the period, empty days included, and the chosen period", () => {
    const html = renderAdmin({
      report: { ...empty, daily: [{ day: 20_000, devices: 4, sessions: 6 }] },
      saves: { saves: 3, active: 1, devices: 4, shared: 1 },
      days: 30,
      now: NOW,
    });
    expect(html.match(/class="col"/g)).toHaveLength(30);
    expect(html).toContain('href="/admin?days=30" aria-current="page"');
    expect(html).toContain("Pic : 4 joueurs le 04/10");
    expect(html).toContain("Aucune erreur sur la période.");
  });
});

describe("GET /admin", () => {
  let server: Server;
  let base: string;
  let store: SaveStore;
  let events: EventStore;

  async function start(admin?: typeof creds): Promise<void> {
    store = new SaveStore(":memory:");
    events = new EventStore(":memory:");
    server = createServer(createApp({ store, events, admin, now: () => NOW }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    store.close();
    events.close();
  });

  describe("without credentials configured", () => {
    beforeEach(() => start());
    it("does not exist", async () => {
      expect((await fetch(`${base}/admin`)).status).toBe(404);
      expect((await fetch(`${base}/admin`, { headers: { Authorization: basic("pilote", "x") } })).status).toBe(404);
    });
  });

  describe("with credentials configured", () => {
    beforeEach(() => start(creds));

    it("asks the browser for credentials, then shows the dashboard", async () => {
      const ask = await fetch(`${base}/admin`);
      expect(ask.status).toBe(401);
      expect(ask.headers.get("www-authenticate")).toBe('Basic realm="Starfall admin", charset="UTF-8"');
      const ok = await fetch(`${base}/admin?days=30`, {
        headers: { Authorization: basic(creds.user, creds.password) },
      });
      expect(ok.status).toBe(200);
      expect(ok.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(ok.headers.get("cache-control")).toBe("no-store");
      expect(ok.headers.get("content-security-policy")).toContain("default-src 'none'");
      expect(ok.headers.get("x-robots-tag")).toBe("noindex");
      const html = await ok.text();
      expect(html).toContain("Starfall <span>· tableau de bord</span>");
      expect(html).toContain('href="/admin?days=30" aria-current="page"');
      expect(
        (await fetch(`${base}/admin/`, { headers: { Authorization: basic(creds.user, creds.password) } })).status,
      ).toBe(200);
    });

    it("refuses a wrong password, and every attempt after ten wrong ones", async () => {
      const wrong = { headers: { Authorization: basic(creds.user, "devine") } };
      for (let i = 0; i < 10; i++) expect((await fetch(`${base}/admin`, wrong)).status).toBe(401);
      expect((await fetch(`${base}/admin`, wrong)).status).toBe(429);
      const right = await fetch(`${base}/admin`, { headers: { Authorization: basic(creds.user, creds.password) } });
      expect(right.status).toBe(429);
    });

    it("answers only GET and HEAD", async () => {
      const auth = { Authorization: basic(creds.user, creds.password) };
      expect((await fetch(`${base}/admin`, { method: "POST", headers: auth })).status).toBe(404);
      const head = await fetch(`${base}/admin`, { method: "HEAD", headers: auth });
      expect(head.status).toBe(200);
      expect(await head.text()).toBe("");
    });
  });
});
