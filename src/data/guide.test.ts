import { describe, expect, it } from "vite-plus/test";
import pkg from "../../package.json";
import { parseChangelog, RELEASES, releaseDate } from "./changelog.ts";
import { BESTIARY, FAQ } from "./guide.ts";
import { VERSION } from "./version.ts";
import { ZONES } from "./zones.ts";

const semver = (v: string): number[] => v.split(".").map(Number);
const newer = (a: string, b: string): boolean => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

describe("changelog", () => {
  it("reads headings, items and their continuation lines", () => {
    const r = parseChangelog(
      "# Titre\n\nPréambule.\n\n## À venir\n\n- a\n\n## 1.2.0 · 2026-12-26 · Nom · suite\n\n- b\n  c\n- d\n",
    );
    expect(r).toEqual([
      { version: null, date: "", title: "", items: ["a"] },
      { version: "1.2.0", date: "2026-12-26", title: "Nom · suite", items: ["b c", "d"] },
    ]);
  });

  it("opens on the version the game carries: every version change writes its entry", () => {
    const numbered = RELEASES.filter((r) => r.version);
    expect(numbered[0]?.version).toBe(VERSION);
    expect(pkg.version).toBe(VERSION);
  });

  it("lists versions newest first, dated, titled, with at least one line each", () => {
    const numbered = RELEASES.filter((r) => r.version);
    numbered.forEach((r, i) => {
      expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.title).not.toBe("");
      expect(r.items.length).toBeGreaterThan(0);
      if (i > 0) {
        expect(newer(numbered[i - 1].version ?? "", r.version ?? "")).toBe(true);
        expect(numbered[i - 1].date >= r.date).toBe(true);
      }
    });
  });

  it("keeps pending changes in one section, at the top", () => {
    const pending = RELEASES.map((r, i) => (r.version === null ? i : -1)).filter((i) => i >= 0);
    expect(pending.length <= 1 && (pending.length === 0 || pending[0] === 0)).toBe(true);
  });

  it("writes dates the French way", () => {
    expect(releaseDate("2026-12-26")).toBe("26 décembre 2026");
  });
});

describe("guide", () => {
  it("places every kind of foe in a zone", () => {
    for (const f of Object.values(BESTIARY)) {
      expect(f.zone).toBeGreaterThanOrEqual(0);
      expect(f.zone).toBeLessThan(ZONES.length);
      expect(f.text).not.toBe("");
    }
  });

  it("asks each question once", () => {
    expect(new Set(FAQ.map((f) => f.q)).size).toBe(FAQ.length);
  });
});
