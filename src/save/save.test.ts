import { describe, expect, it } from "vite-plus/test";
import { newProgress } from "../game/state.ts";
import { QUEST } from "../data/quest.ts";
import { activeMission } from "../game/progress.ts";
import { load, migrate, save, SAVE_KEY, SAVE_VERSION, type Storage } from "./save.ts";

const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe("save", () => {
  it("round-trips the progress", () => {
    const st = memory();
    save(st, { ...newProgress(), level: 4, credits: 321 }, 0.5, 1000);
    const back = load(st);
    expect(back?.progress.level).toBe(4);
    expect(back?.progress.credits).toBe(321);
    expect(back?.hullRatio).toBe(0.5);
    expect(back?.v).toBe(SAVE_VERSION);
  });

  it("migrates the prototype snapshot", () => {
    const m = migrate({ lv: 3, xp: 12, scrap: 7, qi: 2, qp: 0, sigma: true });
    expect(m.progress.level).toBe(3);
    expect(m.progress.questIndex).toBe(2);
    expect(m.progress.known.sigma).toBe(true);
  });

  it("migrates a version 1 save to chapter 2 without losing progress", () => {
    const v1 = {
      v: 1,
      hullRatio: 0.8,
      savedAt: 5,
      progress: { ...newProgress(), level: 5, questIndex: 5, credits: 900, known: { origin: true, sigma: true } },
    };
    const m = migrate(JSON.parse(JSON.stringify(v1)) as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.level).toBe(5);
    expect(m.progress.credits).toBe(900);
    expect(m.progress.questIndex).toBe(5);
    expect(m.progress.known).toEqual({
      origin: true,
      sigma: true,
      kappa: false,
      vigilant: false,
      lumen: false,
      forge: false,
      citadel: false,
      phare: false,
      envers: false,
      carrieres: false,
      cimetiere: false,
      fiefs: false,
      orage: false,
      ecluse: false,
      grandclou: false,
      scorie: false,
      briselame: false,
    });
    expect(m.progress.parts).toBe(0);
    expect(m.progress.beam).toBe(false);
    expect(m.progress.home).toBe("origin");
    expect(m.hullRatio).toBe(0.8);
  });

  it("migrates a chapter 3 save: drone Mk I, its clock not started yet", () => {
    const v3 = { v: 3, hullRatio: 1, savedAt: 9, progress: { ...newProgress(), level: 14, credits: 300 } };
    const raw = JSON.parse(JSON.stringify(v3)) as { progress: Record<string, unknown> };
    delete raw.progress.drone;
    delete raw.progress.droneSince;
    const m = migrate(raw as unknown as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.level).toBe(14);
    expect(m.progress.drone).toBe(0);
    expect(m.progress.droneSince).toBe(0);
  });

  it("migrates a version 7 save: empty hold, no workshop order", () => {
    const v7 = { v: 7, hullRatio: 1, savedAt: 9, progress: { ...newProgress(), level: 30, sites: 4 } };
    const raw = JSON.parse(JSON.stringify(v7)) as { progress: Record<string, unknown> };
    for (const k of ["ore", "items", "plans", "craft", "mined", "crafted"]) delete raw.progress[k];
    const m = migrate(raw as unknown as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.sites).toBe(4);
    expect(m.progress.ore).toEqual({ ferrite: 0, cendrite: 0, iridium: 0, abyssite: 0 });
    expect(m.progress.items).toEqual({ nanites: 0, cell: 0, overcharge: 0, emp: 0 });
    expect(m.progress.plans).toEqual([]);
    expect(m.progress.craft).toBeNull();
  });

  it("migrates a version 6 save: nothing explored yet", () => {
    const v6 = { v: 6, hullRatio: 1, savedAt: 9, progress: { ...newProgress(), level: 30, rovers: 3 } };
    const raw = JSON.parse(JSON.stringify(v6)) as { progress: Record<string, unknown> };
    delete raw.progress.explored;
    delete raw.progress.sites;
    delete raw.progress.archives;
    const m = migrate(raw as unknown as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.rovers).toBe(3);
    expect(m.progress.explored).toEqual({ day: 0, done: [] });
    expect(m.progress.sites).toBe(0);
    expect(m.progress.archives).toBe(0);
  });

  it("migrates a version 5 save: dailies not drawn yet, no roaming boss down", () => {
    const v5 = { v: 5, hullRatio: 1, savedAt: 9, progress: { ...newProgress(), level: 30, contractsDone: 4 } };
    const raw = JSON.parse(JSON.stringify(v5)) as { progress: Record<string, unknown> };
    delete raw.progress.dailies;
    delete raw.progress.rovers;
    const m = migrate(raw as unknown as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.contractsDone).toBe(4);
    expect(m.progress.dailies).toEqual({ day: 0, list: [], streak: 0, lastFull: 0 });
    expect(m.progress.rovers).toBe(0);
  });

  it("migrates a version 4 save: no contract yet, the boards at their first offers", () => {
    const v4 = { v: 4, hullRatio: 1, savedAt: 9, progress: { ...newProgress(), level: 22, credits: 900 } };
    const raw = JSON.parse(JSON.stringify(v4)) as { progress: Record<string, unknown> };
    delete raw.progress.contract;
    delete raw.progress.boardSeed;
    delete raw.progress.contractsDone;
    const m = migrate(raw as unknown as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.level).toBe(22);
    expect(m.progress.contract).toBeNull();
    expect(m.progress.boardSeed).toBe(0);
    expect(m.progress.contractsDone).toBe(0);
  });

  it("migrates a chapter 2 save to chapter 3: Moucheron, gear Mk I, Lumen and the Forge unknown", () => {
    const { ship: _s, ships: _ss, gear: _g, ...rest } = newProgress();
    const v2 = { v: 2, hullRatio: 1, savedAt: 9, progress: { ...rest, level: 11, questIndex: 11, insignes: 26 } };
    const m = migrate(JSON.parse(JSON.stringify(v2)) as Record<string, unknown>);
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.ship).toBe("moucheron");
    expect(m.progress.ships).toEqual(["moucheron"]);
    expect(m.progress.gear).toEqual({ weapon: 0, shield: 0, engine: 0, armor: 0 });
    expect(m.progress.known.lumen).toBe(false);
    expect(m.progress.insignes).toBe(26);
  });

  it("keeps the ship and gear of a chapter 3 save that an older version marked as version 2", () => {
    const p = { ...newProgress(), ship: "faucon", ships: ["moucheron", "faucon"], gear: { weapon: 2, armor: 1 } };
    const m = migrate(JSON.parse(JSON.stringify({ v: 2, progress: p })) as Record<string, unknown>);
    expect(m.progress.ship).toBe("faucon");
    expect(m.progress.ships).toEqual(["moucheron", "faucon"]);
    expect(m.progress.gear).toEqual({ weapon: 2, shield: 0, engine: 0, armor: 1 });
  });

  it("ignores a corrupted save", () => {
    const st = memory();
    st.setItem(SAVE_KEY, "{oops");
    expect(load(st)).toBeNull();
  });

  it("migrates a version 8 save: the west's relays start dead, no wreck of the week searched", () => {
    const progress = JSON.parse(
      JSON.stringify({ ...newProgress(), level: 14, ore: { ...newProgress().ore, ferrite: 9 } }),
    );
    delete progress.known.carrieres;
    delete progress.known.cimetiere;
    delete progress.weekly;
    progress.known.lumen = true;
    const m = migrate({ v: 8, progress, hullRatio: 0.5, savedAt: 3 });
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.known).toMatchObject({ lumen: true, carrieres: false, cimetiere: false });
    expect(m.progress.weekly).toBe(0);
    expect(m.progress.ore.ferrite).toBe(9);
    // Back from an older client, marked v8 with its v9 fields: they stay.
    const back = migrate({
      v: 8,
      progress: { ...progress, known: { ...progress.known, carrieres: true }, weekly: 12 },
    });
    expect(back.progress.known.carrieres).toBe(true);
    expect(back.progress.weekly).toBe(12);
  });

  it("migrates a version 9 save: every fief in the Rust's hands, no tribute, no relic decoded", () => {
    const progress = JSON.parse(JSON.stringify({ ...newProgress(), level: 22, weekly: 7 }));
    for (const k of ["fiefs", "orage", "ecluse", "grandclou", "scorie", "briselame"]) delete progress.known[k];
    delete progress.fiefs;
    delete progress.storm;
    progress.known.carrieres = true;
    const m = migrate({ v: 9, progress, hullRatio: 1, savedAt: 3 });
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.known).toMatchObject({ carrieres: true, fiefs: false, orage: false, ecluse: false });
    expect(m.progress.fiefs).toEqual({ stock: 0, since: 0, calm: 0 });
    expect(m.progress.storm).toEqual({ day: 0, done: [] });
    expect(m.progress.weekly).toBe(7);
    // Back from an older client, marked v9 with its v10 fields: they stay.
    const back = migrate({
      v: 9,
      progress: { ...progress, known: { ...progress.known, scorie: true }, fiefs: { stock: 40, since: 5, calm: 9 } },
    });
    expect(back.progress.known.scorie).toBe(true);
    expect(back.progress.fiefs).toEqual({ stock: 40, since: 5, calm: 9 });
  });

  it("migrates a version 10 save: a pilot who had finished the quest gets chapter 6", () => {
    const done = QUEST.findIndex((m) => m.id === "5.7") + 1;
    const progress = JSON.parse(JSON.stringify({ ...newProgress(), level: 35, questIndex: done }));
    delete progress.known.envers;
    const m = migrate({ v: 10, progress, hullRatio: 1, savedAt: 3 });
    expect(m.v).toBe(SAVE_VERSION);
    expect(m.progress.known.envers).toBe(false);
    expect(activeMission(m.progress)?.id).toBe("6.1");
  });
});
