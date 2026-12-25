import type { Texture } from "three";
import { FOES } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2 } from "./kit.ts";
import type { ShipModel } from "./ships.ts";
import { hullTextures } from "./textures.ts";

/** The Rust's fleet of the ash nebula: stalker, frigate, the Forge's pylons and Varek's flagship. */

const seams = (c: CanvasRenderingContext2D, pts: readonly P2[], w = 0.6) => {
  c.lineWidth = w;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, -y) : c.moveTo(x, -y)));
  c.stroke();
};

/** Stalker: a flat graphite dagger, swept blades, violet seams, one hidden engine. */
export function buildStalker(flameTex: Texture, elite: boolean): ShipModel {
  const tx = hullTextures("stealth", elite ? 211 : 207, undefined, (c) => {
    for (const s of [-1, 1]) {
      seams(c, [
        [40, 0],
        [10, s * 6],
        [-30, s * 8],
      ]);
      seams(c, [
        [6, s * 10],
        [-26, s * 36],
      ]);
    }
  });
  const mats = shipMaterials({
    ...tx,
    accent: elite ? 0x8a5ac8 : 0x30283e,
    glow: 0xb07aff,
    hot: 0xd8a8ff,
    glass: 0x3a1a6a,
  });
  const k = new Kit();
  k.slab(
    sym([
      [52, 0],
      [20, 6],
      [-20, 9],
      [-44, 7],
      [-48, 0],
    ]),
    0,
    3.5,
    "dark",
    0.6,
  );
  k.pair(
    [
      [10, 7],
      [-34, 44],
      [-44, 44],
      [-30, 8],
    ],
    1,
    1.6,
    "hull",
    0.4,
  );
  k.pair(
    [
      [-34, 44],
      [-20, 50],
      [-44, 47],
    ],
    1.4,
    1,
    "accent",
    0.2,
  );
  k.slab(
    sym([
      [30, 0],
      [14, 3],
      [-8, 3.4],
      [-12, 0],
    ]),
    4,
    1.6,
    "glass",
    0.5,
  );
  for (const s of [-1, 1]) k.box(-26, 6, s * 20, 1.2, 3.2, 0.5, "glow");
  k.engine(-52, -40, 0, 2.4, 3.6);
  const root = k.build(mats, flameMaterial(flameTex, 0xb07aff), (FOES.stalker.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

/** Rust frigate: long armoured hull, two broadside gun decks, a drone bay aft, bridge tower. */
export function buildFrigate(flameTex: Texture, elite: boolean): ShipModel {
  const tx = hullTextures("rust", elite ? 233 : 229, (c) => {
    c.fillStyle = "rgba(217,164,65,.7)";
    for (const s of [-1, 1]) c.fillRect(-40, s * 14 - 0.8, 70, 1.6);
  });
  const mats = shipMaterials({
    ...tx,
    accent: elite ? 0xc8902e : 0x6a1c14,
    glow: 0xff4a2a,
    hot: 0xff6a2a,
    glass: 0x6a1408,
  });
  const k = new Kit();
  k.slab(
    sym([
      [52, 0],
      [42, 8],
      [20, 16],
      [-40, 18],
      [-50, 14],
      [-52, 0],
    ]),
    0,
    8,
    "dark",
    1,
  );
  k.slab(
    sym([
      [44, 0],
      [30, 9],
      [-36, 12],
      [-46, 0],
    ]),
    7.5,
    5,
    "hull",
    1,
  );
  for (const s of [-1, 1]) {
    k.box(-30, 24, s * 19, 6, 2, 6, "hull");
    for (let i = 0; i < 6; i++) {
      k.tube(-26 + i * 9, -18 + i * 9, s * 22.5, 5, 1.1, "metal", 8);
      k.ball(-22 + i * 9, s * 22.6, 8.4, 0.9, "glow");
    }
    k.engine(-58, -46, s * 9, 5, 5);
  }
  k.box(-46, -30, 0, 14, 12, 4, "accent");
  k.box(-44, -32, 0, 10, 16.2, 0.6, "glow");
  k.post(-6, 0, 12, 8, 7, "dark", 10, 5.5);
  k.slab(
    sym([
      [4, 0],
      [0, 5],
      [-12, 5],
      [-14, 0],
    ]),
    19,
    3,
    "hull",
    0.6,
  );
  k.box(-2, 3, 0, 8, 21.5, 1.2, "glass");
  k.tube(44, 60, 0, 8, 1.6, "metal", 10);
  const root = k.build(mats, flameMaterial(flameTex, 0xff6a2a), (FOES.frigate.length / 100) * (elite ? 1.2 : 1));
  return { root };
}

/** Shield pylon of the Forge: tripod base, iron spire, a burning crown. */
export function buildPylon(flameTex: Texture): ShipModel {
  const tx = hullTextures("cinder", 241);
  const mats = shipMaterials({ ...tx, accent: 0x5a2a1a, glow: 0xff8a2a, hot: 0xffc46a, glass: 0x5a1a08 });
  const k = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    k.slab(
      rotate(
        [
          [10, -6],
          [50, -3],
          [54, 0],
          [50, 3],
          [10, 6],
        ],
        a,
      ),
      -10,
      6,
      "dark",
      0.8,
    );
    const [x, y] = rotate([[46, 0]], a)[0];
    k.ball(x, y, -2, 3, "glow");
  }
  k.post(0, 0, -6, 12, 24, "hull", 12, 20);
  k.post(0, 0, 6, 36, 12, "dark", 8, 7);
  for (let i = 0; i < 4; i++) k.post(0, 0, 10 + i * 8, 2, 13 - i, "accent", 8, 13 - i);
  k.ball(0, 0, 46, 9, "hot", 0.8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.ball(Math.cos(a) * 14, Math.sin(a) * 14, 40, 2.2, "glow");
  }
  const root = k.build(mats, flameMaterial(flameTex, 0xff8a2a), FOES.pylon.length / 100);
  return { root };
}

/** Varek's flagship « Brasier »: hammerhead prow, soot-black armour, ember vents, a ring of guns. */
export function buildVarek(flameTex: Texture): ShipModel {
  const tx = hullTextures(
    "cinder",
    251,
    (c) => {
      c.fillStyle = "rgba(233,182,90,.8)";
      for (const s of [-1, 1]) c.fillRect(-36, s * 18 - 1, 60, 2);
      c.fillStyle = "rgba(255,230,200,.3)";
      c.font = "bold 7px sans-serif";
      c.save();
      c.rotate(Math.PI / 2);
      c.fillText("VAREK", -12, 4);
      c.restore();
    },
    (c) => {
      for (const s of [-1, 1]) {
        seams(c, [
          [40, s * 20],
          [0, s * 14],
          [-40, s * 18],
        ]);
        for (let i = 0; i < 5; i++)
          seams(c, [
            [-30 + i * 10, s * 22],
            [-26 + i * 10, s * 30],
          ]);
      }
    },
  );
  const mats = shipMaterials({ ...tx, accent: 0x8a3a1a, glow: 0xff7a2a, hot: 0xffb04a, glass: 0x6a2a08 });
  const k = new Kit();
  k.slab(
    sym([
      [56, 0],
      [56, 30],
      [44, 36],
      [30, 20],
      [-10, 22],
      [-40, 30],
      [-56, 24],
      [-60, 0],
    ]),
    0,
    8,
    "dark",
    1.4,
  );
  k.slab(
    sym([
      [48, 0],
      [46, 22],
      [28, 14],
      [-36, 18],
      [-52, 10],
      [-54, 0],
    ]),
    8,
    6,
    "hull",
    1.2,
  );
  k.pair(
    [
      [50, 26],
      [62, 34],
      [48, 38],
    ],
    3,
    3,
    "metal",
    0.5,
  );
  k.slab(
    sym([
      [10, 0],
      [4, 8],
      [-14, 9],
      [-20, 0],
    ]),
    14,
    6,
    "accent",
    0.8,
  );
  k.box(4, 9, 0, 12, 18, 1.6, "glass");
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      k.post(-30 + i * 14, s * 20, 13, 3, 3.6, "metal", 10);
      k.tube(-30 + i * 14, -18 + i * 14, s * 20, 16.5, 1, "metal", 8);
    }
    for (let i = 0; i < 5; i++) k.box(-34 + i * 9, -30 + i * 9, s * 27, 3, 6, 0.8, "glow");
    k.engine(-64, -48, s * 12, 6, 6.5);
  }
  k.engine(-66, -50, 0, 9, 5);
  k.ball(0, 0, 22, 4, "hot");
  const root = k.build(mats, flameMaterial(flameTex, 0xff8a2a), FOES.varek.length / 100);
  return { root };
}
