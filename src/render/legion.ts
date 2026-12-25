import type { Texture } from "three";
import { TAU } from "../core/math.ts";
import { FOES } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2 } from "./kit.ts";
import type { ShipModel } from "./ships.ts";
import { hullTextures } from "./textures.ts";

/** The Black Fleet of the Frontier: lancer, bomber, jammer, mine and the cruiser « Hurlant ». */

const CRIMSON = 0xff2d6f;

const seams = (c: CanvasRenderingContext2D, pts: readonly P2[], w = 0.6) => {
  c.lineWidth = w;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, -y) : c.moveTo(x, -y)));
  c.stroke();
};

const legionMats = (seed: number, elite: boolean, stripes = true) =>
  shipMaterials({
    ...hullTextures("legion", seed, (c) => {
      if (!stripes) return;
      c.fillStyle = elite ? "rgba(255,45,111,.75)" : "rgba(154,164,184,.6)";
      for (const s of [-1, 1]) c.fillRect(-34, s * 11 - 0.7, 52, 1.4);
    }),
    accent: elite ? 0x8a1a3a : 0x2a2c38,
    glow: CRIMSON,
    hot: 0xff9ab8,
    glass: 0x5a0a24,
  });

const flame = (tex: Texture) => flameMaterial(tex, CRIMSON);

/** Lancer: a forward-swept arrowhead with two blade wings and twin engines. */
export function buildLancer(flameTex: Texture, elite: boolean): ShipModel {
  const mats = legionMats(elite ? 409 : 401, elite);
  const k = new Kit();
  k.slab(
    sym([
      [54, 0],
      [22, 7],
      [-28, 9],
      [-46, 6],
      [-48, 0],
    ]),
    0,
    4,
    "dark",
    0.7,
  );
  k.pair(
    [
      [-4, 8],
      [18, 40],
      [10, 42],
      [-30, 9],
    ],
    1,
    1.6,
    "hull",
    0.4,
  );
  k.pair(
    [
      [18, 40],
      [24, 44],
      [12, 44],
    ],
    1.2,
    1,
    "accent",
    0.2,
  );
  k.slab(
    sym([
      [32, 0],
      [16, 3],
      [-4, 3.4],
      [-8, 0],
    ]),
    4.5,
    1.6,
    "glass",
    0.5,
  );
  for (const s of [-1, 1]) {
    k.box(-20, 10, s * 22, 1, 3, 0.5, "glow");
    k.engine(-54, -42, s * 5, 2.6, 3.4);
  }
  const root = k.build(mats, flame(flameTex), (FOES.lancer.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

/** Bomber: a heavy flat-iron hull, a torpedo bay under a raised spine, four engines. */
export function buildBomber(flameTex: Texture, elite: boolean): ShipModel {
  const mats = legionMats(elite ? 419 : 413, elite);
  const k = new Kit();
  k.slab(
    sym([
      [50, 0],
      [40, 14],
      [-30, 22],
      [-46, 18],
      [-50, 0],
    ]),
    0,
    6,
    "dark",
    1,
  );
  k.slab(
    sym([
      [36, 0],
      [28, 8],
      [-34, 10],
      [-40, 0],
    ]),
    6,
    4,
    "hull",
    0.8,
  );
  for (const s of [-1, 1]) {
    k.box(-20, 30, s * 16, 6, 1, 3, "accent");
    for (let i = 0; i < 3; i++) k.tube(10 - i * 14, 22 - i * 14, s * 16, 3.5, 2.2, "metal", 8);
    k.engine(-56, -44, s * 8, 3.5, 4);
    k.engine(-54, -44, s * 18, 3, 3.4);
  }
  k.slab(
    sym([
      [20, 0],
      [12, 4],
      [-2, 4],
      [-6, 0],
    ]),
    10,
    2,
    "glass",
    0.5,
  );
  k.ball(-34, 0, 10.5, 1.8, "glow");
  const root = k.build(mats, flame(flameTex), (FOES.bomber.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

/** Jammer: a disc of emitters around a mast, with a slowly turning dish ring. */
export function buildJammer(flameTex: Texture, elite: boolean): ShipModel {
  const mats = legionMats(elite ? 427 : 421, elite, false);
  const k = new Kit();
  const ring: P2[] = Array.from({ length: 12 }, (_, i) => [
    Math.cos((i / 12) * TAU) * 30,
    Math.sin((i / 12) * TAU) * 30,
  ]);
  k.slab(ring, 0, 4, "dark", 0.8);
  k.post(0, 0, 0, 14, 10, "hull", 16, 7);
  k.post(0, 0, 14, 10, 2, "metal", 8, 1.4);
  k.ball(0, 0, 25, 3, "glow");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.slab(
      rotate(
        [
          [28, -4],
          [44, -6],
          [46, 0],
          [44, 6],
          [28, 4],
        ],
        a,
      ),
      1,
      2,
      "accent",
      0.4,
    );
    const [x, y] = rotate([[44, 0]], a)[0];
    k.ball(x, y, 3.5, 1.6, "glow");
  }
  k.engine(-30, -22, 0, 2, 3);
  const root = k.build(mats, flame(flameTex), (FOES.jammer.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

/** Mine: a dark spiked ball with a red eye. */
export function buildMine(flameTex: Texture): ShipModel {
  const mats = legionMats(431, false, false);
  const k = new Kit();
  k.ball(0, 0, 0, 30, "dark");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const [x, y] = rotate([[30, 0]], a)[0];
    k.post(x, y, -4, 8, 4, "metal", 6, 1);
    k.ball(x * 1.45, y * 1.45, 0, 4, "accent");
  }
  k.ball(0, 0, 26, 7, "red");
  const root = k.build(mats, flame(flameTex), FOES.mine.length / 100);
  return { root };
}

/** Cruiser « Hurlant »: a long dagger hull, two gun decks, a raised bridge and a crimson keel. */
export function buildHurlant(flameTex: Texture): ShipModel {
  const tx = hullTextures(
    "legion",
    439,
    (c) => {
      c.fillStyle = "rgba(255,45,111,.8)";
      for (const s of [-1, 1]) c.fillRect(-44, s * 18 - 1, 88, 2);
    },
    (c) => {
      c.strokeStyle = "rgba(255,45,111,.9)";
      for (const s of [-1, 1])
        seams(c, [
          [46, 0],
          [10, s * 14],
          [-40, s * 20],
        ]);
    },
  );
  const mats = shipMaterials({ ...tx, accent: 0x6a0f2a, glow: CRIMSON, hot: 0xffc0d4, glass: 0x5a0a24 });
  const k = new Kit();
  k.slab(
    sym([
      [56, 0],
      [44, 7],
      [10, 15],
      [-36, 18],
      [-50, 14],
      [-54, 0],
    ]),
    0,
    7,
    "dark",
    1,
  );
  k.slab(
    sym([
      [44, 0],
      [30, 7],
      [-36, 12],
      [-44, 0],
    ]),
    7,
    4,
    "hull",
    0.8,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = 20 - i * 9;
      k.box(x - 3, x + 3, s * 15, 4, 7, 3, "metal");
      k.tube(x, x + 1, s * 20, 8.5, 1, "metal", 6);
    }
    k.box(-40, 30, s * 9, 1.2, 11, 0.8, "glow");
    k.engine(-60, -48, s * 7, 4, 4.5);
    k.engine(-58, -48, s * 15, 3.5, 3.6);
  }
  k.slab(
    sym([
      [-6, 0],
      [-10, 6],
      [-24, 7],
      [-28, 0],
    ]),
    11,
    7,
    "accent",
    0.6,
  );
  k.slab(
    sym([
      [-10, 0],
      [-12, 4],
      [-20, 4],
      [-22, 0],
    ]),
    18,
    1.4,
    "glass",
    0.4,
  );
  k.ball(50, 0, 3.5, 2.4, "glow");
  const root = k.build(mats, flame(flameTex), FOES.hurlant.length / 100);
  return { root };
}
