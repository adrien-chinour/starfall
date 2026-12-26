import { describe, expect, it } from "vite-plus/test";
import { clearRadius } from "./hud.ts";

describe("edge pointers", () => {
  // Phone in landscape: BOOST button on the left edge, halfway down.
  const W = 844;
  const H = 390;
  const boost = { x: 16, y: 170, w: 60, h: 60 };

  it("keep their place on the edge when nothing covers it", () => {
    expect(clearRadius(372, 0, W, H, [boost])).toBe(372);
  });

  it("slide toward the centre, along their direction, off a button", () => {
    const r = W / 2 - 50;
    const d = clearRadius(r, Math.PI, W, H, [boost]);
    expect(d).toBeLessThan(r);
    const x = W / 2 - d;
    expect(x - 26).toBeGreaterThanOrEqual(boost.x + boost.w);
  });

  it("never land on the ship in the middle of the screen", () => {
    const wall = { x: 0, y: 0, w: W, h: H };
    expect(clearRadius(300, 0, W, H, [wall])).toBe(300);
  });
});
