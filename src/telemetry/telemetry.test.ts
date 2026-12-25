import { describe, expect, it } from "vite-plus/test";
import { QUEST } from "../data/quest.ts";
import { makeFoe } from "../game/combat.ts";
import { drainEvents, step } from "../game/sim.ts";
import { createState, newProgress } from "../game/state.ts";
import type { Storage } from "../save/save.ts";
import type { EventBatch } from "./protocol.ts";
import { BATCH, DEVICE_KEY, randomId, Telemetry, type TelemetryHooks } from "./telemetry.ts";
import { GameTracker } from "./tracker.ts";

class Memory implements Storage {
  m = new Map<string, string>();
  getItem = (k: string) => this.m.get(k) ?? null;
  setItem = (k: string, v: string) => void this.m.set(k, v);
  removeItem = (k: string) => void this.m.delete(k);
}

let n = 0;
function setup(over: Partial<TelemetryHooks> = {}, storage = new Memory()) {
  const sent: { url: string; batch: EventBatch; keepalive: boolean }[] = [];
  let status = 204;
  let on = true;
  const hooks: TelemetryHooks = {
    fetch: async (url, init) => {
      if (status === 0) throw new TypeError("network");
      sent.push({ url, batch: JSON.parse(init.body as string) as EventBatch, keepalive: !!init.keepalive });
      return new Response(null, { status });
    },
    now: () => 1000,
    base: async () => "/api",
    save: () => undefined,
    enabled: () => on,
    id: () => `id-${String(++n).padStart(4, "0")}`,
    ...over,
  };
  const t = new Telemetry(storage, hooks, "0.2.1");
  return {
    t,
    sent,
    storage,
    setStatus: (s: number) => (status = s),
    setOn: (v: boolean) => (on = v),
  };
}

describe("telemetry", () => {
  it("keeps one device id per browser and a new session id per page load", () => {
    const storage = new Memory();
    const a = setup({}, storage).t;
    const b = setup({}, storage).t;
    expect(a.device).toBe(b.device);
    expect(storage.getItem(DEVICE_KEY)).toBe(a.device);
    expect(a.session).not.toBe(b.session);
    expect(randomId((k) => new Uint8Array(k).fill(37))).toBe("111111111111111");
  });

  it("sends events in batches and keeps them while the server is away", async () => {
    const { t, sent, setStatus } = setup({ save: () => "save-1" });
    for (let i = 0; i < BATCH + 10; i++) t.track("heartbeat", { i });
    setStatus(0);
    await t.flush();
    expect(t.pending).toBe(BATCH + 10);
    setStatus(204);
    await t.flush();
    expect(sent.map((s) => s.batch.events.length)).toEqual([BATCH, 10]);
    expect(sent[0].url).toBe("/api/events");
    expect(sent[0].batch).toMatchObject({ version: "0.2.1", save: "save-1" });
    expect(t.pending).toBe(0);
  });

  it("drops a batch the server refuses as malformed, and retries one it is too busy for", async () => {
    const { t, setStatus } = setup();
    t.track("a");
    setStatus(400);
    await t.flush();
    expect(t.pending).toBe(0);
    t.track("b");
    setStatus(429);
    await t.flush();
    expect(t.pending).toBe(1);
  });

  it("records and sends nothing once switched off", async () => {
    const { t, sent, setOn } = setup();
    t.track("a");
    setOn(false);
    t.track("b");
    await t.flush();
    expect(sent).toHaveLength(0);
    expect(t.pending).toBe(0);
  });

  it("sends on page close only to an API already found, with a request that outlives the page", async () => {
    const { t, sent } = setup();
    t.track("a");
    await t.flush(true);
    expect(sent).toHaveLength(0);
    await t.flush();
    t.track("session_end");
    await t.flush(true);
    expect(sent.at(-1)?.keepalive).toBe(true);
  });
});

describe("game tracker", () => {
  const tracked = () => {
    const { t } = setup();
    const events: { type: string; data?: Record<string, unknown> }[] = [];
    t.track = (type, data) => void events.push({ type, data });
    return { tracker: new GameTracker(t), events };
  };

  it("times a mission and counts the deaths it took, with the cause of each death", () => {
    const { tracker, events } = tracked();
    const s = createState({ ...newProgress() });
    s.rocks = [];
    tracker.begin(true);
    tracker.update(s, [], 0, true);
    expect(events[0]).toEqual({ type: "mission_start", data: { id: "1.1", level: 1, resumed: false } });
    s.player.x = 0;
    s.player.y = 1200;
    s.player.hull = 1;
    s.player.shield = 0;
    const d = makeFoe(s, "drone", 0, 1215, 1, false);
    d.aggro = true;
    s.foes.push(d);
    step(s, {}, 1 / 60);
    tracker.update(s, drainEvents(s), 90, true);
    expect(events.find((e) => e.type === "death")?.data).toMatchObject({ by: "drone", mission: "1.1", boss: false });
    s.progress.deaths = 1;
    tracker.update(s, [{ type: "questDone", index: 0 }], 30, true);
    expect(events.find((e) => e.type === "mission_done")?.data).toMatchObject({
      id: QUEST[0].id,
      secs: 120,
      whole: true,
    });
  });

  it("marks the mission found under way as resumed, and summarises kills every minute", () => {
    const { tracker, events } = tracked();
    const s = createState({ ...newProgress(), level: 3, questIndex: 2 });
    tracker.begin(false);
    tracker.update(s, [{ type: "kill", foe: "drone", elite: false, boss: false, name: "" }], 30, true);
    tracker.update(s, [{ type: "kill", foe: "raider", elite: true, boss: false, name: "" }], 31, true);
    expect(events[0].data).toMatchObject({ id: "1.3", resumed: true });
    expect(events.find((e) => e.type === "heartbeat")?.data).toMatchObject({ k_drone: 1, k_raider: 1, k_elite: 1 });
  });

  it("times a boss fight from its arrival to its end", () => {
    const { tracker, events } = tracked();
    const s = createState({ ...newProgress(), level: 4, questIndex: 3 });
    const croc = makeFoe(s, "raider", 0, 0, 5, true);
    croc.boss = true;
    croc.name = "Croc";
    s.foes.push(croc);
    tracker.update(s, [{ type: "bossSpawn", id: croc.id }], 0, true);
    tracker.update(s, [{ type: "kill", foe: "raider", elite: true, boss: true, name: "Croc" }], 42, true);
    expect(events.find((e) => e.type === "boss_kill")?.data).toMatchObject({ name: "Croc", secs: 42 });
  });
});
