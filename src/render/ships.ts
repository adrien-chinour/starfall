import type { Group, Object3D, Texture } from "three";
import type { Rng } from "../core/rng.ts";
import { FOES, PLAYER } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2 } from "./kit.ts";
import { hullTextures } from "./textures.ts";

const line = (c: CanvasRenderingContext2D, pts: readonly P2[], w = 0.6) => {
  c.lineWidth = w;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};

const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
};

const chevrons = (c: CanvasRenderingContext2D, x: number, y: number, n: number, s: number, col: string) => {
  c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const xx = x - i * s * 1.3;
    c.beginPath();
    c.moveTo(xx, y);
    c.lineTo(xx - s, y - s);
    c.lineTo(xx - s * 1.5, y - s);
    c.lineTo(xx - s * 0.5, y);
    c.lineTo(xx - s * 1.5, y + s);
    c.lineTo(xx - s, y + s);
    c.closePath();
    c.fill();
  }
};

const decalText = (
  c: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  size: number,
  a: number,
  col: string,
) => {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.font = `700 ${size}px Rajdhani, "Segoe UI", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(t, 0, 0);
  c.restore();
};

export interface ShipModel {
  root: Group;
  turret?: Object3D;
}

function playerTextures(): { map: Texture; emissive: Texture } {
  return hullTextures(
    "player",
    7,
    (c) => {
      decalText(c, "07", -14, 26, 7, Math.PI / 2, "rgba(20,28,40,.75)");
      decalText(c, "07", -14, -26, 7, -Math.PI / 2, "rgba(20,28,40,.75)");
      chevrons(c, 38, 0, 3, 2.2, "rgba(233,182,90,.85)");
      c.fillStyle = "rgba(15,20,28,.8)";
      for (const s of [-1, 1]) {
        c.fillRect(-46, s * 6.5 - 2.6, 10, 5.2);
        c.fillStyle = "rgba(233,182,90,.9)";
        for (let i = 0; i < 4; i++) c.fillRect(-20 + i * 3, s * 36, 1.4, 2.4);
        c.fillStyle = "rgba(15,20,28,.8)";
      }
      c.strokeStyle = "rgba(10,14,20,.6)";
      line(
        c,
        sym([
          [40, 0],
          [24, 4.2],
          [0, 6.8],
          [-30, 7.8],
        ]),
        0.5,
      );
    },
    (c) => {
      for (const s of [-1, 1]) {
        line(
          c,
          [
            [22, s * 4.6],
            [-6, s * 6.4],
            [-34, s * 7.2],
          ],
          0.55,
        );
        line(
          c,
          [
            [10, s * 9],
            [-14, s * 33],
          ],
          0.45,
        );
        for (let i = 0; i < 4; i++) dot(c, -24 + i * 7, s * 39, 0.8);
      }
      line(
        c,
        [
          [44, 0],
          [30, 0],
        ],
        0.5,
      );
    },
  );
}

export function buildPlayer(flameTex: Texture): ShipModel {
  const tx = playerTextures();
  const mats = shipMaterials({ ...tx, accent: 0x3c5875, glow: 0x4fc3f7, hot: 0x7fd8ff, glass: 0x1a6a9a });
  const k = new Kit();
  k.slab(
    sym([
      [50, 0],
      [36, 3.5],
      [18, 7],
      [-6, 9],
      [-30, 10],
      [-44, 9],
      [-50, 6],
      [-50, 0],
    ]),
    0,
    5,
    "dark",
  );
  k.pair(
    [
      [18, 7],
      [-14, 36],
      [-24, 40],
      [-31, 40],
      [-33, 34],
      [-26, 10],
    ],
    1.5,
    2,
    "hull",
    0.6,
  );
  k.pair(
    [
      [4, 15],
      [-12, 33],
      [-17, 33],
      [-3, 15],
    ],
    4.3,
    0.3,
    "accent",
    0.15,
  );
  k.slab(
    sym([
      [42, 0],
      [26, 4],
      [0, 6.5],
      [-30, 7.5],
      [-42, 6],
      [-46, 0],
    ]),
    4.5,
    3.5,
    "hull",
  );
  k.slab(
    sym([
      [18, 0],
      [8, 2],
      [-30, 2.6],
      [-40, 1.6],
      [-40, 0],
    ]),
    9,
    1.4,
    "dark",
    0.4,
  );
  k.slab(
    sym([
      [31, 0],
      [24, 2.9],
      [12, 4],
      [3, 3.6],
      [1, 0],
    ]),
    8.6,
    1.8,
    "glass",
    0.9,
  );
  k.pair(
    [
      [34, 3.5],
      [26, 13],
      [21, 13],
      [23, 5],
    ],
    3,
    1.2,
    "hull",
    0.4,
  );
  k.pair(
    [
      [-28, 7.5],
      [-44, 13.5],
      [-48, 13.5],
      [-40, 7],
    ],
    8,
    1,
    "accent",
    0.3,
  );
  for (const s of [-1, 1]) {
    k.tube(26, 56, s * 4.5, 3.4, 1.1, "metal", 10);
    k.box(-34, 8, s * 39, 3.4, 2.4, 3, "metal");
    k.tube(8, 24, s * 39, 3.9, 0.95, "metal", 10);
    for (let i = 0; i < 4; i++) k.box(-26 + i * 7, -23.5 + i * 7, s * 39, 3.8, 5.3, 0.6, "glow");
    k.engine(-53, -34, s * 6.5, 4.2, 4.2);
  }
  k.post(-8, 0, 9.5, 1.4, 6.5, "dark", 18);
  k.ball(-31, -40, 3.5, 1.3, "red");
  k.ball(-31, 40, 3.5, 1.3, "green");
  k.ball(-44, 0, 10.6, 0.9, "glow");
  const flame = flameMaterial(flameTex, 0x6fd0ff);
  const root = k.build(mats, flame, PLAYER.length / 100);
  const t = new Kit();
  t.post(0, 0, 0, 2.2, 5.6, "metal", 16, 4.6);
  t.ball(0, 0, 2.1, 4.2, "dark", 0.55);
  t.box(-4, 4, 0, 6, 2, 2.4, "hull");
  for (const s of [-1, 1]) t.tube(1, 15, s * 1.9, 3.3, 0.85, "metal", 8);
  t.box(13.5, 15.5, 0, 5.4, 2.6, 1.4, "dark");
  const turret = t.build(mats, flame, 1);
  turret.position.set(-8, 10.8, 0);
  root.add(turret);
  return { root, turret };
}

function rustTextures(livery: "rust" | "boss", seed: number, raider: boolean): { map: Texture; emissive: Texture } {
  return hullTextures(
    livery,
    seed,
    (c, rng: Rng) => {
      c.fillStyle = "rgba(10,4,3,.55)";
      for (let i = 0; i < 26; i++) dot(c, (rng() - 0.5) * 100, (rng() - 0.5) * 80, 0.6 + rng() * 1.6);
      if (raider) {
        c.fillStyle = livery === "boss" ? "rgba(233,182,90,.85)" : "rgba(217,164,65,.7)";
        for (const s of [-1, 1]) c.fillRect(-30, s * 9 - 0.8, 40, 1.6);
        decalText(
          c,
          livery === "boss" ? "CROC" : "R",
          -4,
          0,
          livery === "boss" ? 6 : 8,
          Math.PI / 2,
          "rgba(255,230,200,.35)",
        );
      }
    },
    (c) => {
      if (raider) {
        for (const s of [-1, 1]) {
          line(
            c,
            [
              [30, s * 5],
              [0, s * 9],
              [-30, s * 11],
            ],
            0.6,
          );
          line(
            c,
            [
              [4, s * 28],
              [-8, s * 38],
            ],
            0.5,
          );
        }
      } else {
        for (let i = 0; i < 3; i++)
          line(
            c,
            rotate(
              [
                [16, 0],
                [44, 0],
              ],
              (i * Math.PI * 2) / 3,
            ),
            0.7,
          );
        c.beginPath();
        c.arc(0, 0, 10, 0, Math.PI * 2);
        c.lineWidth = 0.6;
        c.stroke();
      }
    },
  );
}

const ARM: readonly P2[] = [
  [12, -7],
  [44, -2.5],
  [49, 0],
  [44, 2.5],
  [12, 7],
];

export function buildDrone(flameTex: Texture, elite: boolean): ShipModel {
  const mats = shipMaterials({
    ...rustTextures("rust", elite ? 31 : 13, false),
    accent: elite ? 0xc8902e : 0x8f2a1c,
    glow: 0xff3b2a,
    hot: 0xff5a2a,
    glass: 0x5a0a0a,
  });
  const k = new Kit();
  k.post(0, 0, 0, 7, 13, "dark", 8);
  k.post(0, 0, 7, 3, 9, "hull", 8, 7);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    k.slab(rotate(ARM, a), 2, 3, "hull", 0.6);
    k.slab(
      rotate(
        [
          [20, -1.6],
          [40, -0.8],
          [40, 0.8],
          [20, 1.6],
        ],
        a,
      ),
      6,
      0.4,
      "accent",
      0.15,
    );
    const [tx, ty] = rotate([[47, 0]], a)[0];
    k.ball(tx, ty, 4, 1.7, "glow");
    const [ex, ey] = rotate([[14, 0]], a + Math.PI / 3)[0];
    k.ball(ex, ey, 3, 2.4, "metal");
  }
  k.ball(0, 0, 10.5, 4, "glow", 0.7);
  const root = k.build(mats, flameMaterial(flameTex, 0xff5a2a), (FOES.drone.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

export function buildRaider(flameTex: Texture, variant: "base" | "elite" | "boss"): ShipModel {
  const boss = variant === "boss";
  const mats = shipMaterials({
    ...rustTextures(boss ? "boss" : "rust", boss ? 77 : variant === "elite" ? 53 : 19, true),
    accent: variant === "base" ? 0x6a1c14 : 0xc8902e,
    glow: 0xff4a2a,
    hot: 0xff6a2a,
    glass: 0x6a1408,
  });
  const k = new Kit();
  k.slab(
    sym([
      [50, 0],
      [30, 5],
      [6, 9],
      [-24, 12],
      [-42, 10],
      [-50, 6],
      [-50, 0],
    ]),
    0,
    5,
    "dark",
  );
  k.pair(
    [
      [22, 9],
      [4, 30],
      [-8, 41],
      [-17, 41],
      [-14, 30],
      [-20, 12],
    ],
    1,
    2.5,
    "hull",
    0.6,
  );
  k.pair(
    [
      [-8, 41],
      [10, 46],
      [-14, 43],
    ],
    1.6,
    1.2,
    "metal",
    0.3,
  );
  k.slab(
    sym([
      [40, 0],
      [20, 5],
      [-10, 7],
      [-34, 7],
      [-40, 0],
    ]),
    5,
    3,
    "hull",
  );
  k.pair(
    [
      [12, 6],
      [-14, 9.5],
      [-20, 7],
      [6, 5],
    ],
    8.2,
    0.6,
    "accent",
    0.3,
  );
  k.box(-6, 34, 0, 4.4, 8.8, 2.4, "metal");
  k.tube(34, 54, 0, 10, 1.3, "metal", 10);
  k.slab(
    sym([
      [24, 0],
      [16, 3.2],
      [6, 3.2],
      [4, 0],
    ]),
    8.4,
    1.4,
    "glass",
    0.6,
  );
  for (const s of [-1, 1]) {
    k.tube(-10, 20, s * 31, 2.8, 1.6, "metal", 10);
    k.ball(-6, s * 31, 5, 1.1, "glow");
    k.engine(-54, -38, s * 7.5, 4, 4.5);
    k.slab(
      [
        [50, s * 1],
        [56, s * 3],
        [48, s * 4],
      ],
      1,
      1.5,
      "metal",
      0.2,
    );
  }
  if (boss) {
    k.pair(
      [
        [10, 10],
        [-18, 16],
        [-30, 14],
        [-26, 9],
      ],
      7,
      2.6,
      "accent",
      0.6,
    );
    k.engine(-56, -40, 0, 7, 5);
    k.box(-30, 0, 0, 3, 11.2, 1.6, "glow");
  }
  const scale = (FOES.raider.length / 100) * (variant === "base" ? 1 : 1.3) * (boss ? 1.25 : 1);
  const root = k.build(mats, flameMaterial(flameTex, 0xff6a2a), scale);
  return { root };
}

export type FoeModelKey = "drone" | "droneElite" | "raider" | "raiderElite" | "boss";

export function buildFoeTemplates(flameTex: Texture): Record<FoeModelKey, ShipModel> {
  return {
    drone: buildDrone(flameTex, false),
    droneElite: buildDrone(flameTex, true),
    raider: buildRaider(flameTex, "base"),
    raiderElite: buildRaider(flameTex, "elite"),
    boss: buildRaider(flameTex, "boss"),
  };
}
