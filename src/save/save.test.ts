import { describe, expect, it } from "vite-plus/test";
import { newProgress } from "../game/state.ts";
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
    expect(m.v).toBe(2);
    expect(m.progress.level).toBe(5);
    expect(m.progress.credits).toBe(900);
    expect(m.progress.questIndex).toBe(5);
    expect(m.progress.known).toEqual({ origin: true, sigma: true, kappa: false, vigilant: false });
    expect(m.progress.parts).toBe(0);
    expect(m.progress.beam).toBe(false);
    expect(m.progress.home).toBe("origin");
    expect(m.hullRatio).toBe(0.8);
  });

  it("ignores a corrupted save", () => {
    const st = memory();
    st.setItem(SAVE_KEY, "{oops");
    expect(load(st)).toBeNull();
  });
});
