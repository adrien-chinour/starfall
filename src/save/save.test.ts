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

  it("ignores a corrupted save", () => {
    const st = memory();
    st.setItem(SAVE_KEY, "{oops");
    expect(load(st)).toBeNull();
  });
});
