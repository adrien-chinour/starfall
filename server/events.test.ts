import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { EventBatch } from "../src/telemetry/protocol.ts";
import { createApp } from "./app.ts";
import { EVENT_LIMITS, EventStore, parseBatch } from "./events.ts";
import { format, report } from "./stats.ts";
import { SaveStore } from "./store.ts";

const batch = (events: EventBatch["events"], extra: Partial<EventBatch> = {}): EventBatch => ({
  device: "device-1",
  session: "session-1",
  version: "0.2.1",
  events,
  ...extra,
});

describe("event batches", () => {
  it("keeps well-formed events, drops the others, and bounds the data", () => {
    const b = parseBatch(
      batch([
        { t: 1.4, type: "death", data: { by: "drone", x: 12.34567, boss: false } },
        { t: 2, type: "Bad Type" },
        { t: Number.NaN, type: "level_up" },
        { t: 3, type: "error", data: { msg: "x".repeat(500), nested: { a: 1 } as unknown as string } },
      ]),
    );
    expect(b.events.map((e) => e.type)).toEqual(["death", "error"]);
    expect(b.events[0]).toEqual({ t: 1, type: "death", data: { by: "drone", x: 12.346, boss: false } });
    expect(String(b.events[1].data?.msg)).toHaveLength(EVENT_LIMITS.text);
    expect(b.events[1].data?.nested).toBeUndefined();
  });

  it("refuses a malformed envelope", () => {
    expect(() => parseBatch(batch([], { device: "x" }))).toThrow();
    expect(() => parseBatch({ ...batch([]), events: "nope" })).toThrow();
    expect(() =>
      parseBatch(batch(Array.from({ length: EVENT_LIMITS.events + 1 }, (_, t) => ({ t, type: "a" })))),
    ).toThrow();
  });

  it("stores events and purges them after their retention", () => {
    const db = new EventStore(":memory:");
    expect(db.add(parseBatch(batch([{ t: 1, type: "a" }])), 1000)).toBe(1);
    db.add(parseBatch(batch([{ t: 2, type: "b" }])), 400 * 86_400_000);
    expect(db.purge(400 * 86_400_000, 365)).toBe(1);
    expect(db.all("SELECT type FROM events WHERE received_at >= ?", 0)).toEqual([{ type: "b" }]);
    db.close();
  });
});

describe("POST /api/events", () => {
  let saves: SaveStore;
  let events: EventStore;
  let server: Server;
  let base: string;
  let t = 0;

  beforeEach(async () => {
    saves = new SaveStore(":memory:");
    events = new EventStore(":memory:");
    server = createServer(createApp({ store: saves, events, now: () => t }));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise((r) => server.close(r));
    saves.close();
    events.close();
  });

  const post = (body: unknown) =>
    fetch(`${base}/api/events`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8", Origin: "http://192.168.1.10:5181" },
      body: JSON.stringify(body),
    });

  it("takes a batch sent as plain text from another origin", async () => {
    t = 5000;
    const r = await post(batch([{ t: 1, type: "session_start", data: { touch: true } }], { save: "save-123" }));
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(events.all("SELECT received_at, device, save, type, data FROM events WHERE received_at >= ?", 0)).toEqual([
      { received_at: 5000, device: "device-1", save: "save-123", type: "session_start", data: '{"touch":true}' },
    ]);
  });

  it("answers 400 to a malformed batch and limits the rate per client", async () => {
    expect((await post({ device: "x" })).status).toBe(400);
    let last = 0;
    for (let i = 0; i < 125; i++) last = (await post(batch([{ t: i, type: "heartbeat" }]))).status;
    expect(last).toBe(429);
  });

  it("is absent when the server keeps no statistics", async () => {
    const bare = createServer(createApp({ store: saves }));
    await new Promise<void>((r) => bare.listen(0, "127.0.0.1", r));
    const port = (bare.address() as AddressInfo).port;
    const r = await fetch(`http://127.0.0.1:${port}/api/events`, { method: "POST", body: JSON.stringify(batch([])) });
    expect(r.status).toBe(404);
    await new Promise((r2) => bare.close(r2));
  });
});

describe("statistics report", () => {
  it("sums players, missions, deaths and bosses", () => {
    const db = new EventStore(":memory:");
    const add = (device: string, session: string, events: EventBatch["events"]) =>
      db.add(parseBatch(batch(events, { device, session })), 1000);
    add("device-a", "session-a", [
      { t: 1, type: "session_start", data: { touch: true, level: 3 } },
      { t: 2, type: "mission_done", data: { id: "1.1", secs: 120, deaths: 0, level: 2 } },
      { t: 3, type: "death", data: { zone: "Champ de débris", by: "swarm", level: 6 } },
      { t: 4, type: "heartbeat", data: { play: 600, level: 6 } },
    ]);
    add("device-b", "session-b", [
      { t: 1, type: "session_start", data: { touch: false, level: 1 } },
      { t: 2, type: "mission_done", data: { id: "1.1", secs: 240, deaths: 2, level: 2 } },
      { t: 3, type: "boss_spawn", data: { name: "Croc" } },
      { t: 4, type: "boss_kill", data: { name: "Croc", secs: 45 } },
      { t: 5, type: "session_end", data: { play: 300, secs: 400 } },
    ]);
    const r = report(db, 0);
    expect(r.devices).toBe(2);
    expect(r.sessions).toBe(2);
    expect(r.playMinutes).toBe(15);
    expect(r.inputs).toEqual({ touch: 1, mouse: 1, gamepad: 0 });
    expect(r.missions).toEqual([{ id: "1.1", players: 2, medianMinutes: 3, medianDeaths: 1 }]);
    expect(r.deathsByCause).toEqual([{ by: "swarm", deaths: 1 }]);
    expect(r.bosses).toEqual([{ name: "Croc", spawns: 1, kills: 1, medianSeconds: 45 }]);
    expect(r.levels).toEqual([
      { level: 2, players: 1 },
      { level: 6, players: 1 },
    ]);
    expect(format(r)).toContain("Missions terminées");
    db.close();
  });

  it("counts players per day, versions and frame rates", () => {
    const DAY = 86_400_000;
    const NOW = 20_000 * DAY + 15 * 3_600_000;
    const db = new EventStore(":memory:");
    db.add(
      batch([{ t: 1, type: "session_start", data: { touch: 1 } }], {
        device: "dev-aaaaaa",
        session: "ses-111111",
        version: "0.12.0",
      }),
      NOW - DAY,
    );
    db.add(
      batch(
        [
          { t: 2, type: "perf", data: { fps: 60 } },
          { t: 3, type: "perf", data: { fps: 30 } },
          { t: 4, type: "quality_down", data: { dpr: 1, fps: 30 } },
        ],
        { device: "dev-aaaaaa", session: "ses-222222", version: "0.12.0" },
      ),
      NOW,
    );
    db.add(
      batch([{ t: 5, type: "perf", data: { fps: 58 } }], {
        device: "dev-bbbbbb",
        session: "ses-333333",
        version: "0.11.0",
      }),
      NOW,
    );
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

  it("reports a period that ends in the past", () => {
    const db = new EventStore(":memory:");
    const add = (at: number, device: string, events: EventBatch["events"]) => db.add(batch(events, { device }), at);
    add(1000, "player-a", [{ t: 1, type: "heartbeat", data: {} }]);
    add(5000, "player-b", [{ t: 1, type: "heartbeat", data: {} }]);
    add(5000, "player-c", [{ t: 1, type: "heartbeat", data: {} }]);
    expect(report(db, 0, 5000).devices).toBe(1);
    expect(report(db, 5000).devices).toBe(2);
    db.close();
  });
});
