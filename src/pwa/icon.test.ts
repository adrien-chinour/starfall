import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { iconPixels, iconPng } from "./icon.ts";

const at = (px: Uint8Array, size: number, x: number, y: number) => [
  ...px.subarray((y * size + x) * 4, (y * size + x) * 4 + 4),
];

describe("app icons", () => {
  it("draw the favicon: transparent corners, gold rim, blue lower chevron", () => {
    const s = 64;
    const px = iconPixels(s, false);
    expect(at(px, s, 0, 0)[3]).toBe(0);
    expect(at(px, s, 32, 10)).toEqual([0xe9, 0xb6, 0x5a, 255]);
    expect(at(px, s, 32, 32)).toEqual([0x4f, 0xc3, 0xf7, 255]);
  });

  it("are opaque when maskable, the emblem inside the safe zone", () => {
    const s = 100;
    const px = iconPixels(s, true);
    expect(at(px, s, 0, 0)).toEqual([0x06, 0x0b, 0x13, 255]);
    // The rim stays within the central 80 % circle a launcher may keep.
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const [r, g, b] = at(px, s, x, y);
        if (r === 0xe9 && g === 0xb6 && b === 0x5a) expect(Math.hypot(x - 50, y - 50)).toBeLessThan(40);
      }
  });

  it("encode a valid PNG whose pixels decode back", () => {
    const png = iconPng(32, false);
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBe(32);
    const idat = png.indexOf("IDAT");
    const len = png.readUInt32BE(idat - 4);
    const raw = inflateSync(png.subarray(idat + 4, idat + 4 + len));
    expect(raw.length).toBe(32 * (32 * 4 + 1));
    expect([...raw.subarray(1, 5)]).toEqual([...iconPixels(32, false).subarray(0, 4)]);
  });
});
