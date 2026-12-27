import { describe, expect, it } from "vite-plus/test";
import type { EventBatch } from "../src/telemetry/protocol.ts";
import { EventStore, parseBatch } from "./events.ts";
import { insights, LIVE_MS, signature } from "./insights.ts";
import { report } from "./stats.ts";

const DAY = 86_400_000;

/** A store and a way to add events as a device and session sent them, received at `at`. */
function store() {
  const db = new EventStore(":memory:");
  const add = (at: number, device: string, events: EventBatch["events"], session = `${device}-s`, version = "0.12.1") =>
    db.add(parseBatch({ device, session, version, events })!, at);
  return { db, add };
}

describe("admin insights", () => {
  it("follows each day's new players: back the next day, back on the seventh", () => {
    const { db, add } = store();
    const d0 = 20_000 * DAY;
    add(d0 - 5 * DAY, "veteran-1", [{ t: 1, type: "heartbeat", data: {} }]);
    add(d0 + 3600_000, "player-a", [{ t: 1, type: "heartbeat", data: {} }]);
    add(d0 + 7200_000, "player-b", [{ t: 1, type: "heartbeat", data: {} }]);
    add(d0 + DAY, "player-a", [{ t: 2, type: "heartbeat", data: {} }]);
    add(d0 + 7 * DAY, "player-b", [{ t: 3, type: "heartbeat", data: {} }]);
    add(d0 + 7 * DAY, "veteran-1", [{ t: 2, type: "heartbeat", data: {} }]);
    add(d0 + 7 * DAY + 60_000, "player-c", [{ t: 1, type: "heartbeat", data: {} }]);
    const now = d0 + 7 * DAY + 120_000;
    const i = insights(db, d0, Number.MAX_SAFE_INTEGER, now);
    expect(i.cohorts).toEqual([
      { day: 20_000, players: 2, d1: 1, d7: 1 },
      { day: 20_007, players: 1, d1: null, d7: null },
    ]);
    expect(i.live).toBe(3);
    expect(insights(db, d0, Number.MAX_SAFE_INTEGER, now + LIVE_MS).live).toBe(0);
    db.close();
  });

  it("counts how far the period's new players got, missions done after it included", () => {
    const { db, add } = store();
    add(1000, "veteran-1", [{ t: 1, type: "mission_done", data: { id: "1.1" } }]);
    const since = 2000;
    add(3000, "player-a", [
      { t: 1, type: "session_start", data: {} },
      { t: 2, type: "heartbeat", data: {} },
      { t: 3, type: "mission_done", data: { id: "1.1" } },
    ]);
    add(3000, "player-b", [{ t: 1, type: "session_start", data: {} }]);
    add(4000, "veteran-1", [{ t: 2, type: "mission_done", data: { id: "1.2" } }]);
    add(9000, "player-a", [{ t: 4, type: "mission_done", data: { id: "1.2" } }]);
    const i = insights(db, since, 5000, 10_000);
    expect(i.funnel.players).toBe(2);
    expect(i.funnel.flew).toBe(1);
    expect(i.funnel.missions.sort((a, b) => a.id.localeCompare(b.id))).toEqual([
      { id: "1.1", players: 1 },
      { id: "1.2", players: 1 },
    ]);
    db.close();
  });

  it("places deaths and sums the side content", () => {
    const { db, add } = store();
    add(1000, "player-a", [
      { t: 1, type: "death", data: { x: 120.4, y: -3000.6, by: "swarm", zone: "Champ de débris" } },
      { t: 2, type: "death", data: { zone: "Ceinture d'Origine" } },
      { t: 3, type: "contract_accept", data: { kind: "bounty" } },
      { t: 4, type: "contract_accept", data: { kind: "bounty" } },
      { t: 5, type: "contract_done", data: { kind: "bounty" } },
      { t: 6, type: "contract_abandon", data: { kind: "survey" } },
      { t: 7, type: "incident", data: { kind: "ambush" } },
      { t: 8, type: "incident_end", data: { kind: "ambush", ok: true } },
      { t: 9, type: "incident", data: { kind: "ambush" } },
      { t: 10, type: "incident_end", data: { kind: "ambush", ok: false } },
      { t: 11, type: "item_use", data: { id: "emp" } },
      { t: 12, type: "mine", data: { ore: "ferrite", n: 4 } },
      { t: 13, type: "mine", data: { ore: "ferrite", n: 2 } },
      { t: 14, type: "rover_spawn", data: { name: "Vorace" } },
      { t: 15, type: "site_done", data: { kind: "relic" } },
      { t: 16, type: "ship_buy", data: { ship: "lance" } },
      { t: 17, type: "daily_done", data: { kind: "hunt" } },
      { t: 18, type: "daily_all", data: { streak: 3 } },
    ]);
    const c = insights(db, 0, Number.MAX_SAFE_INTEGER, 1000);
    expect(c.deaths).toEqual([{ x: 120, y: -3001, by: "swarm" }]);
    expect(c.content.contracts).toEqual([
      { kind: "bounty", accepted: 2, done: 1, abandoned: 0 },
      { kind: "survey", accepted: 0, done: 0, abandoned: 1 },
    ]);
    expect(c.content.incidents).toEqual([{ kind: "ambush", started: 2, ok: 1 }]);
    expect(c.content.items).toEqual([{ id: "emp", used: 1 }]);
    expect(c.content.ores).toEqual([{ ore: "ferrite", units: 6 }]);
    expect(c.content.rovers).toEqual([{ name: "Vorace", spawns: 1, kills: 0 }]);
    expect(c.content.sites).toEqual([{ kind: "relic", done: 1 }]);
    expect(c.content.ships).toEqual([{ ship: "lance", bought: 1 }]);
    expect(c.content.dailies).toEqual({ done: 1, all: 1, bestStreak: 3 });
    db.close();
  });

  it("groups errors that differ only by numbers or file hashes, with their versions and screens", () => {
    expect(signature("Cannot read 'x' at index-AbC12345.js:12:40")).toBe("Cannot read 'x' at index-<hash>.js:#:#");
    expect(signature("fetch https://a.b/c?d=1 failed 503")).toBe("fetch <url> failed #");
    const { db, add } = store();
    add(1000, "player-a", [
      { t: 1, type: "session_start", data: { touch: true } },
      { t: 2, type: "error", data: { msg: "Boom at line 12", src: "index-AbC12345.js" } },
    ]);
    add(2000, "player-b", [{ t: 1, type: "error", data: { msg: "Boom at line 40" } }], "player-b-s", "0.12.0");
    add(2000, "player-b", [{ t: 2, type: "error", data: { msg: "Other" } }], "player-b-s", "0.12.0");
    const [g, other] = insights(db, 0, Number.MAX_SAFE_INTEGER, 3000).errors;
    expect(g).toMatchObject({
      signature: "Boom at line #",
      example: "Boom at line 40",
      src: "index-AbC12345.js",
      count: 2,
      sessions: 2,
      devices: 2,
      touch: 1,
      first: 1000,
      last: 2000,
    });
    expect(g.versions).toEqual([
      { version: "0.12.1", count: 1 },
      { version: "0.12.0", count: 1 },
    ]);
    expect(other.count).toBe(1);
    db.close();
  });

  it("reports a period that ends in the past, for the comparison", () => {
    const { db, add } = store();
    add(1000, "player-a", [{ t: 1, type: "heartbeat", data: {} }]);
    add(5000, "player-b", [{ t: 1, type: "heartbeat", data: {} }]);
    add(5000, "player-c", [{ t: 1, type: "heartbeat", data: {} }]);
    expect(report(db, 0, 5000).devices).toBe(1);
    expect(report(db, 5000).devices).toBe(2);
    db.close();
  });
});
