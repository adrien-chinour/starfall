import { Color, Group, type Material, type MeshStandardMaterial, type Object3D, type Texture } from "three";
import type { Rng } from "../core/rng.ts";
import { shipClass, type ShipId } from "../data/ships.ts";
import { ESCORT, FOES } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2 } from "./kit.ts";
import { buildSentinel, buildShard, buildWatcher, buildWraith } from "./abyss.ts";
import { buildBomber, buildHurlant, buildJammer, buildLancer, buildMine } from "./legion.ts";
import { buildFrigate, buildPylon, buildStalker, buildVarek } from "./rust.ts";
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
  /** Player ships: every turret, all aimed together. */
  turrets?: Object3D[];
  /** Player ships: shield bubble half-sizes (length, height, width), u. */
  shield?: [number, number, number];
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

let playerTex: { map: Texture; emissive: Texture } | null = null;

const GOLD_LINES = new Color(4, 0.7, 0.12);

/** The pilot's materials: steel blue and cyan, or the gold livery of an Amiral. */
const playerMats = (gold = false) => {
  playerTex ??= playerTextures();
  return gold
    ? shipMaterials({
        ...playerTex,
        tint: 0xf2d79c,
        accent: 0x8a6a2e,
        glow: 0xffc45a,
        hot: 0xffdc8a,
        glass: 0x7a5414,
        lines: GOLD_LINES,
      })
    : shipMaterials({ ...playerTex, accent: 0x3c5875, glow: 0x4fc3f7, hot: 0x7fd8ff, glass: 0x1a6a9a });
};

/** Twin-barrel turret of the player's ships, barrels along +x, in ship units. */
function playerTurret(mats: ReturnType<typeof shipMaterials>, flame: Material, size: number): Object3D {
  const t = new Kit();
  t.post(0, 0, 0, 2.2, 5.6, "metal", 16, 4.6);
  t.ball(0, 0, 2.1, 4.2, "dark", 0.55);
  t.box(-4, 4, 0, 6, 2, 2.4, "hull");
  for (const s of [-1, 1]) t.tube(1, 15, s * 1.9, 3.3, 0.85, "metal", 8);
  t.box(13.5, 15.5, 0, 5.4, 2.6, 1.4, "dark");
  return t.build(mats, flame, size);
}

/** The ship the pilot flies. */
export function buildPlayer(flameTex: Texture, ship: ShipId = "moucheron", gold = false): ShipModel {
  if (ship === "faucon") return buildFaucon(flameTex, gold);
  if (ship === "bastion") return buildBastion(flameTex, gold);
  if (ship === "heron") return buildHeron(flameTex, gold);
  if (ship === "leviathan") return buildLeviathan(flameTex, gold);
  return buildMoucheron(flameTex, gold);
}

/** Escort drone of the pilot: a small arrowhead with a glowing core, swept fins and one engine. */
export function buildEscort(flameTex: Texture, gold = false): ShipModel {
  const mats = playerMats(gold);
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x7fd8ff);
  // Body: a round hull, its glowing equator, dark poles, an antenna, and the eye it fires from, forward (+x).
  const k = new Kit();
  k.ball(0, 0, 0, 24, "hull", 0.86);
  k.ring(0, 0, 0, 23.6, 1.7, "glow", 48);
  k.ball(0, 0, 17.5, 10, "dark", 0.45);
  k.ball(0, 0, -17.5, 10, "dark", 0.45);
  k.post(0, 0, 19, 9, 1.1, "metal", 8);
  k.ball(0, 0, 29, 2.8, "glow");
  k.ball(17.5, 0, 3, 9, "metal", 0.9);
  k.ball(21.5, 0, 3, 6.4, "glass");
  k.ball(25.6, 0, 3, 3.2, "glow");
  const root = k.build(mats, flame, ESCORT.size / 100);
  // Halo: a ring with four lights, tilted, that the view spins while the drone orbits.
  const h = new Kit();
  h.ring(0, 0, 0, 36, 2.4, "accent", 56);
  for (let i = 0; i < 4; i++)
    h.ball(Math.cos((i * Math.PI) / 2) * 36, Math.sin((i * Math.PI) / 2) * 36, 0, 3.6, "glow");
  const spin = h.build(mats, flame, 1);
  spin.name = "spin";
  const tilt = new Group();
  tilt.rotation.z = 0.32;
  tilt.add(spin);
  root.add(tilt);
  return { root };
}

function buildMoucheron(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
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
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const root = k.build(mats, flame, shipClass("moucheron").length / 100);
  const turret = playerTurret(mats, flame, 1);
  turret.position.set(-8, 10.8, 0);
  root.add(turret);
  return { root, turret, turrets: [turret], shield: [34, 14, 30] };
}

/** Faucon, heavy fighter: broad arrowhead, forward canards, a heavy twin turret on the nose, three engines. */
function buildFaucon(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  k.slab(
    sym([
      [50, 0],
      [40, 5],
      [22, 10],
      [0, 13],
      [-28, 14],
      [-44, 12],
      [-50, 8],
      [-50, 0],
    ]),
    0,
    6,
    "dark",
  );
  k.pair(
    [
      [14, 12],
      [-16, 44],
      [-30, 47],
      [-38, 44],
      [-34, 14],
    ],
    1.5,
    2.4,
    "hull",
    0.7,
  );
  k.pair(
    [
      [-16, 44],
      [-6, 48],
      [-30, 49],
    ],
    2,
    1.4,
    "accent",
    0.3,
  );
  k.pair(
    [
      [36, 6],
      [28, 18],
      [20, 18],
      [24, 7],
    ],
    3.5,
    1.4,
    "accent",
    0.4,
  );
  k.slab(
    sym([
      [44, 0],
      [30, 6],
      [4, 9.5],
      [-30, 10],
      [-44, 8],
      [-48, 0],
    ]),
    5.5,
    4,
    "hull",
  );
  k.slab(
    sym([
      [8, 0],
      [0, 3.2],
      [-22, 3.4],
      [-30, 0],
    ]),
    10.5,
    1.8,
    "glass",
    0.8,
  );
  k.slab(
    sym([
      [-6, 0],
      [-14, 5],
      [-40, 6],
      [-46, 0],
    ]),
    10,
    2.2,
    "dark",
    0.6,
  );
  for (const s of [-1, 1]) {
    k.tube(-6, 30, s * 26, 3.4, 2.4, "dark", 12);
    k.tube(30, 44, s * 26, 3.4, 1.1, "metal", 8);
    for (let i = 0; i < 3; i++) k.box(-22 + i * 8, -17 + i * 8, s * 41, 3.4, 5, 0.6, "glow");
    k.engine(-55, -36, s * 9, 4.6, 4.8);
  }
  k.engine(-57, -40, 0, 8, 4);
  k.ball(-36, -47, 3.8, 1.4, "red");
  k.ball(-36, 47, 3.8, 1.4, "green");
  k.ball(-46, 0, 12.5, 1, "glow");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const root = k.build(mats, flame, shipClass("faucon").length / 100);
  const turret = playerTurret(mats, flame, 1.25);
  turret.position.set(8, 11.2, 0);
  root.add(turret);
  return { root, turret, turrets: [turret], shield: [40, 15, 36] };
}

/**
 * Bastion, gunboat: an armoured hull between two round wings welded to its flanks from the stern to past midships,
 * each carried forward by an armed mandible (rounded outside, straight inside), two turrets fore and aft, four engines.
 */
function buildBastion(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  // Hull: narrower than the wings, a raised armoured deck on top.
  k.slab(
    sym([
      [50, 0],
      [44, 7],
      [30, 11],
      [-36, 13],
      [-48, 11],
      [-52, 7],
      [-52, 0],
    ]),
    0,
    8,
    "dark",
    1,
  );
  k.slab(
    sym([
      [42, 0],
      [34, 8],
      [18, 10],
      [-38, 10],
      [-46, 8],
      [-48, 0],
    ]),
    7.5,
    5,
    "hull",
    1,
  );
  // Wings: a round body on each side, welded to the hull's flank from the stern to past midships, carried forward
  // by a straight mandible parallel to the hull, a slot between mandible and prow.
  const at = (r: number, deg: number): P2 => [
    -12 + r * Math.cos((deg * Math.PI) / 180),
    r * Math.sin((deg * Math.PI) / 180),
  ];
  /** Band of the wing's round body, from radius r0 out to r1, between two angles in degrees. */
  const ring = (r0: number, r1: number, from: number, to: number, n = 14): P2[] => {
    const outer: P2[] = [];
    const inner: P2[] = [];
    for (let i = 0; i <= n; i++) {
      const d = from + ((to - from) * i) / n;
      outer.push(at(r1, d));
      inner.push(at(r0, d));
    }
    return [...outer, ...inner.reverse()];
  };
  // Outer edge of the mandible: a gentle curve from the round body down to the tip (quadratic, tangent to both);
  // its inner edge stays straight along the slot.
  const curve = (t: number, dy = 0): P2 => {
    const u = 1 - t;
    return [u * u * 10 + 2 * u * t * 29.3 + t * t * 49, u * u * 38.1 + 2 * u * t * 26.95 + t * t * 24 - dy];
  };
  const rim: P2[] = [];
  for (let i = 0; i <= 10; i++) rim.push(curve(1 - i / 10));
  for (let d = 66; d <= 165; d += 6) rim.push(at(44, d));
  k.pair([...rim, [-54, 10], [6, 11.5], [9, 16.5], [48, 17.5], [50.2, 18.8], [50.8, 21.5]], 1.5, 4.4, "hull", 0.8);
  k.pair(ring(39.5, 42.5, 62, 162), 6.5, 0.8, "dark", 0.3);
  k.pair(ring(29, 32, 62, 150, 10), 6.3, 0.9, "dark", 0.3);
  // Mandible: armour strip along its outer edge, a darker slot lining on its inner edge.
  const strip: P2[] = [];
  for (let i = 0; i <= 8; i++) strip.push(curve(0.25 + (0.7 * i) / 8, 1.6));
  for (let i = 8; i >= 0; i--) strip.push(curve(0.25 + (0.7 * i) / 8, 3.6));
  k.pair(strip, 6.4, 0.8, "dark", 0.3);
  k.pair(
    [
      [10, 17],
      [47, 18],
      [47, 19.6],
      [10, 18.8],
    ],
    6.2,
    0.6,
    "accent",
    0.2,
  );
  // Weld seam along the hull, and a root spar at the stern.
  k.pair(
    [
      [-52, 10.5],
      [6, 11.2],
      [4, 14],
      [-50, 14],
    ],
    5.9,
    0.9,
    "dark",
    0.3,
  );
  k.pair(
    [
      [-34, 12],
      [-38, 24],
      [-47, 24],
      [-50, 12],
    ],
    6.4,
    1.4,
    "accent",
    0.4,
  );
  for (const s of [-1, 1]) {
    // Lights along each arm, and a forward gun in each claw.
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(35.5, 72 + i * 22);
      k.box(x - 1.4, x + 1.4, s * y, 2.6, 7, 0.5, "glow");
    }
    k.box(-30, 16, s * 11, 2, 12.5, 1, "accent");
    k.tube(30, 41, s * 21.5, 4.5, 2.6, "dark", 10);
    k.tube(40, 55, s * 21.5, 4.5, 1.2, "metal", 8);
    k.engine(-57, -40, s * 7, 5, 5);
    k.engine(-56, -42, s * 18, 4, 4);
  }
  k.ball(46.5, -24.8, 5.5, 1.4, "red");
  k.ball(46.5, 24.8, 5.5, 1.4, "green");
  k.ball(-48, 0, 13.5, 1.1, "glow");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const scale = shipClass("bastion").length / 100;
  const root = k.build(mats, flame, scale);
  const turrets = shipClass("bastion").guns.map((g) => {
    const t = playerTurret(mats, flame, 1.35);
    t.position.set(g / scale, 13, 0);
    root.add(t);
    return t;
  });
  return { root, turret: turrets[0], turrets, shield: [52, 18, 56] };
}

/** Point of a circle around (cx, 0), angle in degrees. */
const polar = (cx: number, r: number, deg: number): P2 => [
  cx + r * Math.cos((deg * Math.PI) / 180),
  r * Math.sin((deg * Math.PI) / 180),
];

/** Band of a ring around (cx, 0), from radius r0 out to r1, between two angles in degrees. */
const arcBand = (cx: number, r0: number, r1: number, from: number, to: number, n = 18): P2[] => {
  const outer: P2[] = [];
  const inner: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const d = from + ((to - from) * i) / n;
    outer.push(polar(cx, r1, d));
    inner.push(polar(cx, r0, d));
  }
  return [...outer, ...inner.reverse()];
};

/**
 * Héron, escort cruiser: a spear through a hoop. A long thin hull ending in a forked beak, a rail of light between its
 * prongs, runs through an open ring made of two armoured half-moons held away from it by struts: space shows between
 * the ring and the hull. Three turrets on the spear, engines at its tail and at the stern end of each half-moon.
 */
function buildHeron(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  const C = -14;
  // The spear: a narrow hull, swollen at the ring's hub, and the raised spine that carries the turrets.
  k.slab(
    sym([
      [36, 0],
      [35, 6.5],
      [14, 7.5],
      [0, 9.5],
      [-28, 9.5],
      [-46, 7],
      [-54, 5],
      [-54, 0],
    ]),
    0,
    7,
    "dark",
    1,
  );
  k.slab(
    sym([
      [34, 0],
      [32, 4.6],
      [-40, 6.6],
      [-48, 0],
    ]),
    7,
    4,
    "hull",
    0.9,
  );
  // The beak: two prongs, a rail of light in the slot between them.
  k.pair(
    [
      [28, 1.8],
      [59, 1.3],
      [62, 2.4],
      [50, 5.2],
      [34, 7.4],
      [28, 7],
    ],
    1.5,
    6,
    "hull",
    0.6,
  );
  k.pair(
    [
      [36, 3.4],
      [55, 2.6],
      [48, 4.4],
      [36, 6],
    ],
    7.8,
    0.9,
    "accent",
    0.3,
  );
  k.box(34, 56, 0, 1.1, 3.4, 1, "glow");
  // The ring: a dark half-moon on each side, a pale armoured crest on it, a track of light along its inner edge.
  k.pair(arcBand(C, 29, 38, 24, 158), 1, 5, "dark", 0.8);
  k.pair(arcBand(C, 31.5, 37, 30, 88), 6.4, 1.8, "hull", 0.6);
  k.pair(arcBand(C, 31.5, 37, 93, 150), 6.4, 1.8, "hull", 0.6);
  k.pair(arcBand(C, 28.2, 29, 34, 148), 3.6, 0.9, "glow", 0);
  // Forward ends of the half-moons, drawn out into short horns along the spear.
  k.pair(
    [polar(C, 38, 25), polar(C, 38, 38), polar(C, 29, 36), polar(C, 29, 25), [22, 11.5], [31, 12.5]],
    2,
    4.6,
    "accent",
    0.6,
  );
  for (const s of [-1, 1]) {
    // Struts from the hub to the ring: two raked ones, dark, and a conduit.
    for (const [x0, x1] of [
      [2, 9],
      [-26, -34],
    ])
      k.slab(
        [
          [x0 - 2.6, s * 8],
          [x0 + 2.6, s * 8],
          [x1 + 1.8, s * 30],
          [x1 - 1.8, s * 30],
        ],
        2.4,
        3,
        "metal",
        0.4,
      );
    k.box(C - 1, C + 1, s * 19, 20, 3, 1.6, "accent");
    k.ball(C, s * 29.5, 5, 2.2, "metal");
    // Engines: a pair at the tail of the spear, one at the stern end of each half-moon.
    k.engine(-62, -46, s * 4.4, 4.4, 4.2);
    k.engine(-55, -40, s * 21, 4, 3.8);
    // Running lights over the crest.
    for (const d of [52, 74, 108, 130]) {
      const [x, y] = polar(C, 34.4, d);
      k.ball(x, s * y, 9, 0.8, "glow");
    }
    k.tube(18, 34, s * 12, 4.4, 1, "metal", 8);
  }
  k.slab(
    sym([
      [13, 0],
      [11, 3],
      [5, 3.4],
      [3, 0],
    ]),
    11.4,
    1.8,
    "glass",
    0.5,
  );
  k.ball(C, -38, 5.5, 1.3, "red");
  k.ball(C, 38, 5.5, 1.3, "green");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const scale = shipClass("heron").length / 100;
  const root = k.build(mats, flame, scale);
  const turrets = shipClass("heron").guns.map((g) => {
    const t = playerTurret(mats, flame, 1.05);
    t.position.set(g / scale, 11.5, 0);
    root.add(t);
    return t;
  });
  return { root, turret: turrets[0], turrets, shield: [62, 18, 44] };
}

/**
 * Léviathan, battleship: a deep-sea beast. A hammerhead prow, a spine of vertebrae carrying four turrets, a carapace
 * of armoured ribs swept back on each side with the reactor's light showing in the gaps, and a tail fluke. Six engines.
 */
function buildLeviathan(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  // Belly, under the ribs, and its furnace light: seen only through the gaps.
  k.slab(
    sym([
      [40, 0],
      [34, 12],
      [6, 20],
      [-24, 17],
      [-46, 8],
      [-50, 0],
    ]),
    0,
    4,
    "dark",
    1,
  );
  k.pair(
    [
      [28, 9],
      [26, 11],
      [4, 16.5],
      [-26, 13],
      [-26, 11],
      [4, 14],
    ],
    4.8,
    0.5,
    "glow",
    0,
  );
  // Hammerhead: a wide swept bar, its armoured brow, an eye and two guns at each end.
  k.slab(
    sym([
      [51, 0],
      [53, 10],
      [49, 24],
      [42, 32],
      [36, 31],
      [38, 20],
      [34, 9],
      [30, 0],
    ]),
    1,
    8,
    "hull",
    1.2,
  );
  k.slab(
    sym([
      [47.5, 0],
      [49.5, 10],
      [46, 22],
      [42.5, 21],
      [43.5, 10],
      [40, 0],
    ]),
    10.4,
    1.6,
    "dark",
    0.5,
  );
  // Ribs: curved blades from the spine, swept back; the longest amidships.
  const reach = [27, 34, 37, 35, 29, 21];
  reach.forEach((tip, i) => {
    const x = 27 - i * 11.5;
    const back = 9 + i * 1.6;
    const edge = (x0: number, y0: number, x1: number, y1: number, bulge: number, n = 7): P2[] =>
      Array.from({ length: n + 1 }, (_, j) => {
        const t = j / n;
        const u = 1 - t;
        // Quadratic curve: leaves the spine square, then bends toward the stern.
        return [u * u * x0 + 2 * u * t * (x0 + bulge) + t * t * x1, u * u * y0 + 2 * u * t * (y1 * 0.72) + t * t * y1];
      });
    const lead = edge(x + 4.4, 5, x - back, tip, 2.5);
    const trail = edge(x - 4.4, 5, x - back - 3, tip - 2.2, 1.5).reverse();
    k.pair([...lead, ...trail], 4 + (i % 2) * 0.5, 4.4, i % 2 ? "accent" : "hull", 0.7);
    for (const s of [-1, 1]) k.ball(x - back - 1.4, s * (tip - 1.6), 7.4, 1, i % 3 === 0 ? "glow" : "metal");
  });
  // Spine: a keel and its vertebrae, the turrets sit between them.
  k.slab(
    sym([
      [36, 0],
      [34, 6],
      [-44, 6.4],
      [-54, 3.6],
      [-54, 0],
    ]),
    4,
    7,
    "dark",
    0.8,
  );
  for (let i = 0; i < 7; i++) {
    const x = 34 - i * 13.6;
    k.slab(
      sym([
        [x + 2.6, 0],
        [x, 8.4],
        [x - 5, 9.4],
        [x - 2.4, 0],
      ]),
      9.6,
      3.2,
      "hull",
      0.6,
    );
  }
  // Fluke: two swept tail fins, with an engine under each and one on its tip.
  k.pair(
    [
      [-38, 5],
      [-46, 16],
      [-60, 30],
      [-65, 29],
      [-57, 14],
      [-55, 4],
    ],
    3,
    3.6,
    "hull",
    0.8,
  );
  k.pair(
    [
      [-46, 13.5],
      [-59, 27.5],
      [-61.5, 27],
      [-51, 13],
    ],
    7.2,
    0.7,
    "accent",
    0.3,
  );
  for (const s of [-1, 1]) {
    k.ball(43, s * 29, 9, 2.6, "metal", 0.7);
    k.ball(44.4, s * 29, 9.8, 1.5, "glow", 0.8);
    for (const y of [14, 20]) {
      k.tube(44, 53, s * y, 5, 2, "dark", 10);
      k.tube(52, 60, s * y, 5, 1.1, "metal", 8);
    }
    k.box(-42, 32, s * 5.6, 0.9, 11, 0.7, "glow");
    k.engine(-64, -50, s * 4.6, 6, 4.6);
    k.engine(-61, -47, s * 13.6, 3.6, 3.8);
    k.engine(-66, -56, s * 23.6, 4, 2.8);
  }
  k.slab(
    sym([
      [44, 0],
      [42, 4],
      [36, 5],
      [34.5, 0],
    ]),
    12,
    2.2,
    "glass",
    0.6,
  );
  k.ball(39, -32, 5, 1.4, "red");
  k.ball(39, 32, 5, 1.4, "green");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const scale = shipClass("leviathan").length / 100;
  const root = k.build(mats, flame, scale);
  const turrets = shipClass("leviathan").guns.map((g) => {
    const t = playerTurret(mats, flame, 1.15);
    t.position.set(g / scale, 12.5, 0);
    root.add(t);
    return t;
  });
  return { root, turret: turrets[0], turrets, shield: [80, 20, 58] };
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

/** Dark chitin of the swarm, spotted, with acid-green veins. */
export function chitinTextures(seed: number): { map: Texture; emissive: Texture } {
  return hullTextures(
    "chitin",
    seed,
    (c, rng: Rng) => {
      c.fillStyle = "rgba(120,60,150,.35)";
      for (let i = 0; i < 40; i++) dot(c, (rng() - 0.5) * 120, (rng() - 0.5) * 120, 0.8 + rng() * 2.4);
      c.fillStyle = "rgba(6,2,10,.5)";
      for (let i = 0; i < 30; i++) dot(c, (rng() - 0.5) * 120, (rng() - 0.5) * 120, 0.5 + rng() * 1.4);
    },
    (c, rng: Rng) => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + rng() * 0.3;
        const pts: P2[] = [];
        for (let j = 0; j < 6; j++) {
          const r = 6 + j * 9;
          pts.push([Math.cos(a + Math.sin(j * 1.7 + i) * 0.25) * r, Math.sin(a + Math.sin(j * 1.7 + i) * 0.25) * r]);
        }
        line(c, pts, 0.5);
      }
    },
  );
}

const chitinMats = (seed: number, elite: boolean) =>
  shipMaterials({
    ...chitinTextures(seed),
    accent: elite ? 0xc8902e : 0x4a2a5a,
    glow: 0xb8ff3a,
    hot: 0xd8ff6a,
    glass: 0x2a4a08,
  });

/** Chitin of the queen's lair, dimmed on purpose: a backdrop, the queen and her swarm must read over it. */
export function lairMaterials(): ReturnType<typeof shipMaterials> {
  const mats = shipMaterials({
    ...chitinTextures(181),
    accent: 0x2a1a32,
    glow: 0x3a6a12,
    hot: 0x4a7a1a,
    glass: 0x1a2a06,
  });
  for (const m of [mats.hull, mats.dark, mats.accent]) (m as MeshStandardMaterial).emissiveIntensity = 0.35;
  return mats;
}

/** Swarm drone: insect-like body, swept wing blades, two acid eyes, a sting. */
export function buildSwarm(flameTex: Texture, elite: boolean): ShipModel {
  const mats = chitinMats(elite ? 141 : 137, elite);
  const k = new Kit();
  k.ball(8, 0, 6, 13, "hull", 0.62);
  k.ball(-16, 0, 5, 15, "dark", 0.55);
  k.ball(27, 0, 6, 8, "accent", 0.7);
  k.ball(33, -4, 8.5, 2.6, "glow");
  k.ball(33, 4, 8.5, 2.6, "glow");
  k.pair(
    [
      [30, 3],
      [50, 10],
      [46, 3.5],
      [34, 1.5],
    ],
    3,
    2,
    "metal",
    0.3,
  );
  k.pair(
    [
      [16, 8],
      [-12, 48],
      [-24, 46],
      [2, 9],
    ],
    9,
    0.8,
    "glass",
    0.3,
  );
  k.pair(
    [
      [4, 8],
      [-30, 36],
      [-40, 31],
      [-8, 8],
    ],
    7,
    0.8,
    "glass",
    0.3,
  );
  k.box(-30, -4, 0, 2.4, 12.5, 1, "glow");
  k.tube(-46, -28, 0, 5, 1.1, "metal", 8, 3);
  const root = k.build(mats, flameMaterial(flameTex, 0xb8ff3a), (FOES.swarm.length / 100) * (elite ? 1.3 : 1));
  return { root };
}

/** Abandoned colonial turret: fixed hexagonal base, turning twin-barrel head (named « head »). */
export function buildTurret(flameTex: Texture): ShipModel {
  const tx = hullTextures(
    "wreck",
    171,
    (c) => {
      c.fillStyle = "rgba(233,182,90,.55)";
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.fillRect(Math.cos(a) * 38 - 2, Math.sin(a) * 38 - 2, 4, 4);
      }
    },
    (c) => {
      c.beginPath();
      c.arc(0, 0, 24, 0, Math.PI * 2);
      c.lineWidth = 0.6;
      c.stroke();
    },
  );
  const mats = shipMaterials({ ...tx, accent: 0x6a5a40, glow: 0xff7832, hot: 0xff9a4a, glass: 0x5a1a08 });
  const flame = flameMaterial(flameTex, 0xff7832);
  const base = new Kit();
  const hex: P2[] = Array.from({ length: 6 }, (_, i) => [
    Math.cos((i * Math.PI) / 3) * 46,
    Math.sin((i * Math.PI) / 3) * 46,
  ]);
  base.slab(hex, -8, 6, "dark", 1.2);
  base.post(0, 0, -2, 9, 30, "hull", 18, 26);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    base.slab(
      rotate(
        [
          [26, -4],
          [52, -3],
          [52, 3],
          [26, 4],
        ],
        a,
      ),
      -12,
      6,
      "metal",
      0.5,
    );
    const [lx, ly] = rotate([[40, 0]], a + Math.PI / 3)[0];
    base.ball(lx, ly, -1, 2.2, "glow");
  }
  const head = new Kit();
  head.post(0, 0, 7, 8, 22, "metal", 14, 20);
  head.slab(
    sym([
      [26, 0],
      [18, 15],
      [-14, 18],
      [-22, 10],
      [-22, 0],
    ]),
    13,
    9,
    "accent",
    1.2,
  );
  for (const y of [-6, 6]) {
    head.tube(18, 66, y, 17.5, 2.8, "metal", 10);
    head.tube(56, 68, y, 17.5, 3.6, "dark", 10);
    head.tube(68, 69, y, 17.5, 2.2, "hot", 10);
  }
  head.box(-12, 8, 0, 5, 22.6, 1.4, "glow");
  head.ball(20, 0, 21, 3, "red");
  const b = base.build(mats, flame, 1);
  const h = head.build(mats, flame, 1);
  h.name = "head";
  const root = new Group();
  root.add(b, h);
  root.scale.setScalar(FOES.turret.length / 100);
  return { root, turret: h };
}

/** Swarm nest: chitin dome among pods, radiating spines, glowing pores and core. */
export function buildNest(flameTex: Texture): ShipModel {
  const mats = chitinMats(151, false);
  const k = new Kit();
  k.ball(0, 0, -4, 40, "dark", 0.5);
  k.ball(0, 0, 6, 27, "hull", 0.6);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = 40 + (i % 2) * 6;
    k.ball(Math.cos(a) * r, Math.sin(a) * r, -4, 13 + (i % 3) * 2, i % 2 ? "hull" : "accent", 0.7);
    k.ball(Math.cos(a) * r, Math.sin(a) * r, 5, 3.6, "glow");
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.slab(
      rotate(
        [
          [34, -4.5],
          [78 + (i % 3) * 6, 0],
          [34, 4.5],
        ],
        a,
      ),
      -8,
      3,
      "metal",
      0.4,
    );
  }
  k.ball(0, 0, 20, 9, "glow", 0.8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.ball(Math.cos(a) * 16, Math.sin(a) * 16, 14, 2.6, "glow");
  }
  const root = k.build(mats, flameMaterial(flameTex, 0xb8ff3a), FOES.nest.length / 100);
  return { root };
}

/** Queen of the swarm: wide manta carapace, mandibles, segmented abdomen, wing blades, burning core. */
export function buildQueen(flameTex: Texture): ShipModel {
  const mats = shipMaterials({
    ...chitinTextures(163),
    accent: 0x7a2e9a,
    glow: 0xb8ff3a,
    hot: 0xff5ad8,
    glass: 0x3a6a10,
  });
  for (const m of [mats.hull, mats.dark, mats.accent]) (m as MeshStandardMaterial).emissiveIntensity = 0.6;
  const k = new Kit();
  k.slab(
    sym([
      [56, 0],
      [44, 10],
      [24, 22],
      [2, 40],
      [-20, 48],
      [-34, 40],
      [-30, 22],
      [-44, 12],
      [-60, 6],
      [-64, 0],
    ]),
    0,
    7,
    "dark",
    1.4,
  );
  k.slab(
    sym([
      [48, 0],
      [36, 8],
      [16, 16],
      [-8, 22],
      [-30, 14],
      [-50, 6],
      [-54, 0],
    ]),
    7,
    6,
    "hull",
    1.2,
  );
  k.ball(46, 0, 10, 12, "accent", 0.7);
  for (const [x, y, r] of [
    [56, -6, 3],
    [56, 6, 3],
    [52, -11, 1.8],
    [52, 11, 1.8],
  ] as const)
    k.ball(x, y, 14, r, "glow");
  k.pair(
    [
      [50, 8],
      [80, 20],
      [76, 10],
      [56, 4],
    ],
    4,
    3,
    "metal",
    0.5,
  );
  for (let i = 0; i < 4; i++) k.ball(-30 - i * 12, 0, 10, 14 - i * 2.5, i % 2 ? "hull" : "dark", 0.6);
  k.ball(0, 0, 17, 9, "glow", 0.6);
  k.box(-52, 30, 0, 3, 14.5, 1.2, "glow");
  k.pair(
    [
      [20, 22],
      [-20, 72],
      [-42, 68],
      [-6, 26],
    ],
    9,
    1.2,
    "glass",
    0.4,
  );
  k.pair(
    [
      [0, 26],
      [-50, 58],
      [-62, 50],
      [-20, 26],
    ],
    8,
    1.2,
    "glass",
    0.4,
  );
  for (let i = 0; i < 5; i++) k.post(-34 + i * 14, 0, 13, 10, 3, "metal", 6, 0);
  for (const y of [-30, 30]) k.ball(-6, y, 8, 4, "hot");
  const root = k.build(mats, flameMaterial(flameTex, 0xb8ff3a), FOES.queen.length / 100);
  return { root };
}

export type FoeModelKey =
  | "drone"
  | "droneElite"
  | "raider"
  | "raiderElite"
  | "boss"
  | "swarm"
  | "swarmElite"
  | "turret"
  | "nest"
  | "queen"
  | "stalker"
  | "stalkerElite"
  | "frigate"
  | "frigateElite"
  | "pylon"
  | "varek"
  | "lancer"
  | "lancerElite"
  | "bomber"
  | "bomberElite"
  | "jammer"
  | "jammerElite"
  | "mine"
  | "hurlant"
  | "shard"
  | "shardElite"
  | "splinter"
  | "wraith"
  | "wraithElite"
  | "sentinel"
  | "watcher";

export function buildFoeTemplates(flameTex: Texture): Record<FoeModelKey, ShipModel> {
  return {
    drone: buildDrone(flameTex, false),
    droneElite: buildDrone(flameTex, true),
    raider: buildRaider(flameTex, "base"),
    raiderElite: buildRaider(flameTex, "elite"),
    boss: buildRaider(flameTex, "boss"),
    swarm: buildSwarm(flameTex, false),
    swarmElite: buildSwarm(flameTex, true),
    turret: buildTurret(flameTex),
    nest: buildNest(flameTex),
    queen: buildQueen(flameTex),
    stalker: buildStalker(flameTex, false),
    stalkerElite: buildStalker(flameTex, true),
    frigate: buildFrigate(flameTex, false),
    frigateElite: buildFrigate(flameTex, true),
    pylon: buildPylon(flameTex),
    varek: buildVarek(flameTex),
    lancer: buildLancer(flameTex, false),
    lancerElite: buildLancer(flameTex, true),
    bomber: buildBomber(flameTex, false),
    bomberElite: buildBomber(flameTex, true),
    jammer: buildJammer(flameTex, false),
    jammerElite: buildJammer(flameTex, true),
    mine: buildMine(flameTex),
    hurlant: buildHurlant(flameTex),
    shard: buildShard(flameTex, false, false),
    shardElite: buildShard(flameTex, true, false),
    splinter: buildShard(flameTex, false, true),
    wraith: buildWraith(flameTex, false),
    wraithElite: buildWraith(flameTex, true),
    sentinel: buildSentinel(flameTex),
    watcher: buildWatcher(flameTex),
  };
}

type P = [number, number];
const TAU2 = Math.PI * 2;
const cap = (k: Kit, x0: number, x1: number, y: number, w: number, z: number, h: number, mat: "hull" | "dark" | "accent", c = 3) =>
  k.slab([[x1, y - w / 2 + c], [x1, y + w / 2 - c], [x1 - c, y + w / 2], [x0 + c, y + w / 2], [x0, y + w / 2 - c], [x0, y - w / 2 + c], [x0 + c, y - w / 2], [x1 - c, y - w / 2]] as P[], z, h, mat, 0.8);

const FORMS: Record<string, (k: Kit) => number> = {
  /** Crescent axe: a huge curved blade for a prow, a long haft, a block of engines. */
  hache(k) {
    const arc = (cx: number, r: number, a: number, n = 26): P[] =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = -a + (2 * a * i) / n;
        return [cx + r * Math.cos(t), r * Math.sin(t)];
      });
    k.slab([...arc(6, 46, 1.62), ...arc(-13, 47.5, 1.3).reverse()], 1, 7, "hull", 1);
    k.slab([...arc(6, 41.5, 1.2), ...arc(2, 41.5, 1.1).reverse()], 8.8, 1, "dark", 0.3);
    k.slab([...arc(6.6, 46.6, 1.3), ...arc(6, 46, 1.3).reverse()], 4, 1.2, "glow", 0);
    k.slab(sym([[38, 0], [36, 12], [22, 8], [-40, 8], [-44, 0]]), 0, 9, "dark", 1);
    k.slab(sym([[37, 0], [34, 6.5], [-40, 5.5], [-42, 0]]), 9, 3, "hull", 0.8);
    k.slab(sym([[-26, 0], [-30, 12], [-38, 21], [-54, 19], [-56, 0]]), 1, 9, "hull", 1.2);
    k.pair([[-34, 11], [-40, 18], [-52, 16.5], [-52, 10]], 10.8, 1.2, "accent", 0.4);
    k.pair([[16, 8], [8, 20], [2, 20], [6, 8]], 3, 3, "accent", 0.5);
    for (const s of [-1, 1]) {
      k.box(-24, 22, s * 8.4, 1, 6, 1, "glow");
      k.tube(20, 40, s * 26, 9.5, 1.3, "metal", 8);
      k.box(14, 26, s * 26, 5, 8, 3, "dark");
      for (const y of [4.6, 11, 16.6]) k.engine(-64 + y / 4, -50, s * y, 5, 3.6);
    }
    return 12.5;
  },
  /** Two unequal hulls side by side, a gun rail slung between them over open space. */
  jumelles(k) {
    for (const [s, nose, w] of [[-1, 58, 17], [1, 40, 21]] as const) {
      const y = s * 24;
      k.slab([[nose, y], [nose - 14, y + w / 2], [-50, y + w / 2], [-56, y + w / 4], [-56, y - w / 4], [-50, y - w / 2], [nose - 14, y - w / 2]] as P[], 0, 9, "dark", 1);
      cap(k, -46, nose - 34, y, w * 0.8, 9.5, 4, "hull");
      k.slab([[nose - 4, y], [nose - 15, y + w * 0.34], [nose - 30, y + w * 0.34], [nose - 30, y - w * 0.34], [nose - 15, y - w * 0.34]] as P[], 9.5, 2.5, "hull", 0.6);
      cap(k, -34, -8, y, w * 0.45, 14, 2.5, "accent", 2);
      k.box(-44, nose - 20, y - s * (w / 2 + 0.6), 1, 4.5, 1.2, "glow");
      for (let i = -1; i <= 1; i++) k.engine(-65, -52, y + i * 5.6, 5, 3.3);
    }
    // Command tower on the broad hull, a long gun on the slender one.
    cap(k, 2, 16, 25, 10, 14, 6, "hull", 2);
    k.box(12, 16.6, 25, 7, 17, 1.6, "glass");
    k.tube(20, 66, -24, 13, 1.7, "metal", 10);
    k.slab(sym([[42, 0], [38, 5], [-44, 5], [-46, 0]]), 5, 6, "dark", 0.7);
    k.box(-42, 38, 0, 5, 11, 1, "metal");
    for (const x of [21, -1.5, -23, -42]) k.box(x - 2.6, x + 2.6, 0, 34, 4, 3, x === -1.5 ? "accent" : "metal");
    return 12;
  },
  /** Manta ray: one broad curved wing, horns around the mouth, a tail. */
  raie(k) {
    const q = (a: P, b: P, c: P, n = 9): P[] =>
      Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        const u = 1 - t;
        return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
      });
    const wing = (g: number): P[] => [[34, 0], [36, 7 * g], ...q([33, 13 * g], [18, 32 * g], [-20, 51 * g]), ...q([-22, 50 * g], [-14, 26 * g], [-40, 13 * g]), [-46, 0]];
    k.slab(sym(wing(1)), 1, 4.5, "dark", 1);
    k.slab(sym(wing(0.8).map(([x, y]): P => [x * 0.94, y])), 6, 2.4, "hull", 0.8);
    k.slab(sym(wing(0.5).map(([x, y]): P => [x * 0.9, y])), 9, 2.2, "accent", 0.7);
    k.pair([[30, 8], [46, 9], [56, 13], [52, 17], [42, 16.5], [31, 15]], 2.5, 5, "hull", 0.8);
    k.slab(sym([[34, 0], [30, 5.4], [-40, 5], [-64, 1.4], [-66, 0]]), 9, 3.4, "hull", 0.6);
    k.pair([[34, 1], [35, 7], [33.6, 7], [32.6, 1]], 5.5, 2, "glow", 0);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[8, 24], [-1, 31], [-9, 37]]) k.box(x - 3, x + 3, s * y, 1.2, 8.8, 0.8, "glow");
      k.tube(20, 40, s * 20, 6.5, 1.3, "metal", 8);
      for (const [x, y] of [[-46, 11], [-39, 18], [-31, 25]]) k.engine(x - 6, x + 6, s * y, 4.5, 3.6);
    }
    return 12.5;
  },
  /** Brutalist: slabs of different lengths slid against each other, an off-centre tower, one enormous gun. */
  monolithe(k) {
    cap(k, -52, 44, 0, 17, 0, 11, "dark", 4);
    cap(k, -46, 28, -15.5, 13, 1, 9, "hull");
    cap(k, -56, 6, -28, 11, 0, 7, "dark");
    cap(k, -30, 50, 15, 12, 0, 8, "hull");
    cap(k, -54, -4, 27.5, 13, 1, 11, "hull");
    cap(k, 2, 24, 26, 9, 2, 5, "dark", 2);
    cap(k, -48, 40, 0, 11, 11.5, 1.6, "hull", 3);
    cap(k, -40, -20, 28, 9, 13, 7, "accent", 2);
    k.box(-24, -19.4, 28, 7, 16, 2, "glass");
    cap(k, -36, -12, -15.5, 8, 11, 2, "accent", 2);
    cap(k, 4, 20, -15.5, 8, 11, 2, "dark", 2);
    k.tube(22, 62, -16, 6, 3.4, "dark", 12);
    k.tube(60, 66, -16, 6, 4.4, "metal", 12);
    k.tube(65.6, 66.4, -16, 6, 2.6, "glow", 12);
    for (const [x0, x1, y] of [[-40, 26, -8.7], [-26, 40, 8.7], [-50, 4, -22.2], [-28, -6, 21]]) k.box(x0, x1, y, 0.9, 7, 1.2, "glow");
    for (const [x, y, r] of [[-54, -28, 4.4], [-48, -15.5, 4.6], [-54, -4, 3.6], [-54, 4, 3.6], [-56, 24, 3.6], [-56, 31, 3.6]]) k.engine(x - 7, x + 5, y, 5, r);
    return 13.5;
  },
  /** Hollow delta: two armoured beams meeting at the prow, the spine hanging in the open middle. */
  delta(k) {
    k.pair([[62, 0], [56, 6], [-44, 45], [-58, 44], [-56, 32], [-42, 29], [28, 5], [34, 0]], 0, 7, "dark", 1);
    k.pair([[56, 1], [51, 5.4], [6, 23], [3, 17], [38, 3]], 7.6, 2.6, "hull", 0.7);
    k.pair([[2, 24.6], [-40, 41], [-52, 41], [-50, 34], [-40, 32], [-1, 18.4]], 7.6, 2.6, "hull", 0.7);
    k.pair([[26, 6.2], [-40, 29.6], [-40, 28.4], [24, 5]], 4, 1.4, "glow", 0);
    k.slab(sym([[42, 0], [38, 5.6], [-44, 7], [-52, 0]]), 3, 8, "dark", 0.8);
    k.slab(sym([[40, 0], [36, 4.4], [-42, 5.6], [-46, 0]]), 11, 1.2, "hull", 0.5);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[-2, 17], [-23, 24]]) k.slab([[x - 2.5, s * 5], [x + 2.5, s * 5], [x - 1, s * y], [x - 6, s * y]], 4, 3, "metal", 0.4);
      k.slab([[-38, s * 5], [-44, s * 5], [-52, s * 34], [-46, s * 34]], 3, 5, "accent", 0.6);
      k.tube(2, 26, s * 20, 11.5, 1.4, "metal", 8);
      k.engine(-62, -48, s * 4, 6, 3.8);
      for (const y of [33.5, 40.5]) k.engine(-68, -54, s * y, 4, 3.8);
    }
    return 12.5;
  },
};

/** Crescent between two circles centred on the axis: outer (c1, R), inner (c2, r). `half` keeps one side only. */
function crescent(c1: number, R: number, c2: number, r: number, o: { half?: 1 | -1; from?: number; teeth?: number } = {}): P[] {
  const x0 = (R * R - r * r - (c1 * c1 - c2 * c2)) / (2 * (c2 - c1));
  const y0 = Math.sqrt(Math.max(0, R * R - (x0 - c1) ** 2));
  const t1 = Math.atan2(y0, x0 - c1);
  const t2 = Math.atan2(y0, x0 - c2);
  const n = 48;
  const at = (c: number, q: number, t: number): P => [c + q * Math.cos(t), q * Math.sin(t)];
  const lo = o.half ? (o.from ?? 0) : -1;
  const out: P[] = [];
  const inn: P[] = [];
  for (let i = 0; i <= n; i++) {
    const u = lo + ((1 - lo) * i) / n;
    const v = Math.abs(u);
    // Saw teeth: the edge drops, then climbs back, leaving the tips and the brow smooth.
    const saw = o.teeth && v > 0.22 && v < 0.72 ? ((v * 7) % 1) * o.teeth : 0;
    out.push(at(c1, R - saw, u * t1));
    inn.push(at(c2, r, u * t2));
  }
  const all = [...out, ...inn.reverse()];
  return o.half === -1 ? all.map(([x, y]) => [x, -y]) : all;
}

/** What every axe shares: a heavy armoured haft, its lights, and the engine block. */
function haft(k: Kit, nose = 38, block = true): number {
  k.slab(sym([[nose, 0], [nose - 2, 11], [22, 9.5], [-42, 9.5], [-46, 0]]), 0, 9, "dark", 1);
  k.slab(sym([[nose - 1, 0], [nose - 4, 6.4], [-42, 6], [-44, 0]]), 9, 3, "hull", 0.8);
  // Shoulder plates, overlapping like scales: the haft reads as armour, not as a tube.
  for (let i = 0; i < 4; i++) {
    const x = 16 - i * 11.5;
    k.pair([[x, 7], [x - 1, 13.5], [x - 9, 16], [x - 12, 14.5], [x - 10, 7]], 2 + (i % 2) * 0.6, 6.4, i % 2 ? "accent" : "hull", 0.7);
  }
  for (const s of [-1, 1]) k.box(-38, 22, s * 6.9, 0.9, 11.6, 0.8, "glow");
  if (block) {
    k.slab(sym([[-28, 0], [-31, 14], [-39, 25], [-50, 25], [-55, 18], [-56, 0]]), 1, 10, "hull", 1.2);
    k.pair([[-35, 12], [-41, 21.5], [-49, 21.5], [-52, 16], [-52, 11]], 11.8, 1.2, "accent", 0.4);
    k.pair([[-33, 15.6], [-40, 25.6], [-41, 24.6], [-34.5, 15]], 6, 1.2, "glow", 0);
    for (const s of [-1, 1]) for (const y of [4.8, 12.4, 19.8]) k.engine(-65 + y / 5, -50, s * y, 5.4, 4);
  }
  return 12.5;
}

const guns = (k: Kit, list: readonly P[], z = 9.6) => {
  for (const [x, y] of list)
    for (const s of [-1, 1]) {
      k.box(x - 6, x + 5, s * y, 5, z - 1.4, 3, "dark");
      for (const d of [-1.2, 1.2]) k.tube(x + 4, x + 19, s * y + d, z + 0.4, 0.8, "metal", 8);
    }
};

Object.assign(FORMS, {
  /** Reaper: long horns swept far back, a saw-toothed edge heated along its whole length. */
  faucheuse(k: Kit) {
    k.slab(crescent(2, 50, -9, 44.5, { teeth: 6.5 }), 1, 6.6, "hull", 0.6);
    k.slab(crescent(0, 41.5, -8, 42.5), 8.4, 2.4, "dark", 0.7);
    k.pair(arcBand(0, 41.8, 42.8, 6, 98, 30), 8.2, 1.4, "glow", 0);
    k.pair([[31, 14], [28, 19], [6, 13], [6, 8]], 2, 5, "metal", 0.5);
    guns(k, [[24, 24]], 11);
    return haft(k);
  },
  /** Labrys: a second blade at the stern, facing the other way; the engines burn through it. */
  labrys(k: Kit) {
    k.slab(crescent(4, 47, -13, 48), 1, 7.4, "hull", 1);
    k.slab(crescent(4, 42.5, -7, 45.5), 9, 1.2, "dark", 0.4);
    k.pair(arcBand(4.8, 47.2, 48, 4, 82, 30), 4, 1.4, "glow", 0);
    const back = (q: P[]): P[] => q.map(([x, y]): P => [-23 - x * 0.7, y * 0.74]).reverse();
    k.slab(back(crescent(4, 47, -13, 48)), 1, 7.4, "hull", 1);
    k.slab(back(crescent(4, 42.5, -7, 45.5)), 9, 1.2, "accent", 0.4);
    guns(k, [[22, 25]], 10);
    for (const s of [-1, 1]) for (const [x, y] of [[-56, 5], [-54, 13.4], [-49, 21.6]]) k.engine(x - 9, x + 5, s * y, 5, 4);
    return haft(k, 38, false);
  },
  /** Split blade: two half-moons held apart, a siege cannon fires through the gap. */
  fendue(k: Kit) {
    for (const h of [1, -1] as const) {
      const off = (q: P[]): P[] => q.map(([x, y]): P => [x, y + h * 3]);
      k.slab(off(crescent(3, 47, -12, 47, { half: h, from: 0.09 })), 0.6, 8.4, "hull", 1);
      k.slab(off(crescent(3, 42.5, -7, 45, { half: h, from: 0.2 })), 9.8, 1.4, "dark", 0.4);
      const edge = arcBand(3.6, 47.2, 48, 12, 84, 26);
      k.slab(off(h > 0 ? edge.map(([x, y]): P => [x, y]) : edge.map(([x, y]): P => [x, -y]).reverse()), 4, 1.4, "glow", 0);
      k.slab([[33, h * 7], [48, h * 7.4], [48, h * 8.6], [33, h * 8.4]], 9.4, 2, "glow", 0);
      // Clamps that hold each half to the haft.
      for (const x of [28, 17]) k.slab([[x, h * 6], [x + 4, h * 6], [x + 6, h * 24], [x + 1, h * 24]], 3, 4, "metal", 0.4);
    }
    k.tube(34, 64, 0, 5, 3.6, "dark", 14);
    for (const x of [42, 49, 56]) k.tube(x, x + 2.4, 0, 5, 4.8, "metal", 14);
    k.tube(63, 66, 0, 5, 4.6, "metal", 14);
    k.tube(65.6, 66.4, 0, 5, 3, "glow", 14);
    return haft(k, 40);
  },
  /** Eclipse: the horns close around a ring of light, the reactor laid bare in the middle of the blade. */
  eclipse(k: Kit) {
    k.slab(crescent(5, 46, 0, 41.5), 1, 7.6, "hull", 1);
    k.slab(crescent(4.6, 43, 1.4, 42.4), 9.2, 1, "dark", 0.3);
    k.ring(3, 0, 5, 31, 0.6, "glow", 72);
    k.ring(3, 0, 4.4, 27.6, 1.7, "metal", 64);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU2 + TAU2 / 12;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      if (Math.abs(d) > 0.3) k.slab([[3 + c * 12 - d * 2, d * 12 + c * 2], [3 + c * 41 - d * 1.2, d * 41 + c * 1.2], [3 + c * 41 + d * 1.2, d * 41 - c * 1.2], [3 + c * 12 + d * 2, d * 12 - c * 2]], 2.6, 2.6, "accent", 0.4);
    }
    guns(k, [[30, 21]], 11);
    return haft(k, 40);
  },
  /** Halberd: one enormous blade to port, a hooked beak to starboard, a spear point ahead. */
  hallebarde(k: Kit) {
    const q = (a: P, b: P, c: P, n = 12): P[] => Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, u = 1 - t;
      return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
    });
    const blade = (g: number): P[] => [...q([28, -6], [30, -26], [48 - g, -44 + g]), ...q([48 - g, -44 + g], [14, -72 + g * 2], [-30 + g, -46 + g]), ...q([-30 + g, -46 + g], [-6, -28], [-6, -6])];
    k.slab(blade(0), 1, 7, "hull", 1);
    k.slab(blade(5), 8.8, 1.2, "dark", 0.4);
    k.slab([...q([45.5, -46.4], [14, -73.8], [-27.5, -48.4]), ...q([-27.5, -46.8], [14, -72], [45.5, -44.8])], 4, 1.4, "glow", 0);
    for (let i = 0; i < 6; i++) k.box(-14 + i * 9, -9 + i * 9, -48 - Math.sin((i + 0.6) / 2) * 5, 1, 10, 0.8, "glow");
    k.slab([...q([30, 7], [28, 20], [2, 41]), ...q([-3, 40], [8, 24], [6, 7])], 1, 6.4, "hull", 0.9);
    k.slab([...q([26, 10], [23, 21], [6, 35]), ...q([5, 33], [13, 21], [12, 10])], 8, 1.2, "accent", 0.3);
    k.slab(sym([[68, 0], [50, 5.6], [36, 8], [30, 0]]), 2, 8, "hull", 0.9);
    k.box(38, 60, 0, 1.2, 10.6, 1, "glow");
    for (const y of [-22, -30]) { k.box(4, 16, y, 5, 9.6, 3, "dark"); k.tube(14, 36, y, 11.4, 1.2, "metal", 8); }
    return haft(k, 38);
  },
});

interface Mass { c: number; R: number; tip: number; hook: P; belly: number; notch?: number }

/** Turret places of the massive axes, ship units: set back from the bow. */
const MASS_GUNS = [17, -3, -23, -41];

/** Battle axe in one piece: the blade is the bow of the hull, waist and engine castle follow without a gap. */
function mass(k: Kit, o: Mass): number {
  // Edge of the blade between two half-widths, set back by `d`.
  const edge = (y0: number, y1: number, d: number, n = 16): P[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const y = y0 + ((y1 - y0) * i) / n;
      return [o.c + Math.sqrt((o.R - d) ** 2 - y * y), y];
    });
  const n = o.notch ?? 0;
  const [hx, hy] = o.hook;
  // Underside of the blade: from the tip of the horn, a hollow curve back to the waist.
  const under = (d: number): P[] =>
    Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      const u = 1 - t;
      const [ax, ay] = [hx + d * 1.6, hy - d * 1.2];
      return [u * u * ax + 2 * u * t * (o.belly + d * 0.6) + t * t * -8, u * u * ay + 2 * u * t * 29 + t * t * (25 - d)];
    });
  const start = (d: number): P[] => (n ? [[26, 0], [26, n + d * 0.3]] : []);
  // Cutting edge: a thin low plate that runs ahead of everything.
  k.slab(sym([...start(0), ...edge(n, o.tip, 0), ...under(0), [-8, 0]]), 4, 2.6, "metal", 0.4);
  // Hull: blade, waist, castle.
  const body = (d: number): P[] => [...start(d), ...edge(n ? n + d * 0.3 : 0, o.tip - d * 1.1, 3.5 + d), ...under(2.2 + d), [-24, 25 - d], [-33, 34 - d], [-48 + d * 0.3, 35 - d], [-56 + d, 27 - d], [-56 + d, 0]];
  k.slab(sym(body(0)), 0, 9.5, "dark", 1.2);
  k.slab(sym(body(5)), 10, 3, "hull", 1);
  // Light in the groove between edge and armour.
  const g = [...edge(Math.max(n + 3, 5), o.tip - 3, 1.4), ...edge(Math.max(n + 3, 5), o.tip - 3, 2.3).reverse()];
  k.pair(g, 6.8, 0.8, "glow", 0);
  // Cheeks of the blade: two heavy plates each side, a dark seam between.
  const plate = (y0: number, y1: number, d0: number, d1: number): P[] => [...edge(y0, y1, d0, 8), ...edge(y0, y1, d1, 8).reverse()];
  const w = o.tip - 9;
  k.pair(plate(12, w * 0.62, 11, 25), 14, 2.4, "hull", 0.8);
  k.pair(plate(w * 0.62 + 2.4, w, 11, 21), 14, 1.6, "accent", 0.6);
  // Superstructure: a long citadel for the turrets, stepped, and side casemates.
  k.slab(sym([[32, 0], [27, 8.5], [6, 11], [-46, 11], [-51, 6], [-51, 0]]), 13, 5, "dark", 1);
  k.slab(sym([[27, 0], [24, 6.6], [4, 8.6], [-45, 8.6], [-48, 0]]), 18.6, 1.6, "hull", 0.7);
  k.pair([[2, 13], [-2, 20], [-20, 20.5], [-24, 13]], 13.6, 3.4, "hull", 0.8);
  k.pair([[-27, 13.5], [-34, 27.5], [-46, 28.5], [-51, 22], [-51, 13.5]], 13.6, 4.4, "hull", 1);
  k.pair([[-33, 16], [-37, 24.5], [-45, 25], [-48, 21], [-48, 16]], 19.2, 1.2, "accent", 0.4);
  for (const s of [-1, 1]) {
    k.box(-44, 20, s * 12, 0.9, 14.6, 0.9, "glow");
    for (let i = 0; i < 3; i++) {
      k.box(-19 + i * 7, -14.6 + i * 7, s * 21.4, 2.6, 9.6, 3.4, "metal");
      k.tube(-15 + i * 7, -7 + i * 7, s * 22.6, 11.6, 0.8, "metal", 8);
    }
    for (const [y, r] of [[5.6, 5.2], [16.2, 5], [26, 4.2]]) k.engine(-67 + y / 5, -52, s * y, 6, r);
  }
  // Bridge tower, off the axis.
  k.slab([[-22, 12], [-25, 18.6], [-35, 18.6], [-37, 12]], 18, 6.5, "dark", 0.8);
  k.box(-23.8, -21.2, 15.2, 5.4, 21, 2.2, "glass");
  return 20.4;
}

Object.assign(FORMS, {
  /** War axe: a wide, nearly straight edge, horns hooked back. */
  guerre: (k: Kit) => mass(k, { c: -20, R: 74, tip: 51, hook: [2, 57], belly: 24 }),
  /** Heavy crescent: the round blade of the first sketch, now solid. */
  croissant: (k: Kit) => mass(k, { c: 0, R: 54, tip: 46, hook: [-18, 51], belly: 20 }),
  /** Siege axe: the war axe, its bow open on a cannon sunk between the two halves. */
  siege(k: Kit) {
    const z = mass(k, { c: -46, R: 100, tip: 47, hook: [16, 58], belly: 22, notch: 8.5 });
    k.tube(22, 47, 0, 6.6, 4.2, "dark", 16);
    for (const x of [31, 37, 43]) k.tube(x, x + 2.6, 0, 6.6, 5.2, "metal", 16);
    k.tube(46.6, 47.4, 0, 6.6, 3.2, "glow", 16);
    for (const s of [-1, 1]) k.box(29, 50, s * 6.6, 0.8, 11, 1, "glow");
    return z;
  },
});
const MASSIVE = ["guerre", "croissant", "siege"];

interface Twin { warp: (p: P) => P; guns: readonly P[]; slot: "bridge" | "rail" | "core"; r: number }

/** Two armed prows on one stern: separate armour plates over a dark frame, command dome at the root of the slot. */
function twin(k: Kit, o: Twin): number {
  const w = (q: readonly P[]): P[] => q.map(o.warp);
  const at = (x: number, y: number) => o.warp([x, y]);
  // Dark frame of the arms, and the stern that joins them.
  k.pair(w([[47, 11], [46, 19], [30, 23], [6, 23], [-20, 25], [-26, 10], [-10, 8], [20, 8.5], [40, 9]]), 0, 9, "dark", 1);
  k.slab(sym([[4, 0], [1, 8], [-10, 14], [-30, 17], [-52, 17], [-54, 8], [-50, 0]]), 0, 11, "dark", 1.2);
  // Armour: prow, shoulder, flank. The gaps between plates are what makes the silhouette bite.
  k.pair(w([[56, 14.5], [54, 19], [37, 27], [33, 24], [33, 12], [44, 10.5]]), 2, 11, "hull", 1.1);
  k.pair(w([[30, 10], [30, 25.5], [20, 26.5], [16, 22], [11, 22], [9, 10]]), 2, 10, "hull", 1.1);
  k.pair(w([[7, 9.5], [8, 24], [-4, 26], [-17, 31], [-22, 26], [-15, 13]]), 2, 11, "hull", 1.1);
  // Raised second layer.
  k.pair(w([[52, 15], [50.5, 18], [39, 23.4], [37, 21], [38, 15]]), 13.4, 1.6, "accent", 0.5);
  k.pair(w([[-7, 21.5], [-16, 27.6], [-19, 24.6], [-14, 18]]), 13.4, 1.6, "accent", 0.5);
  // Stern skirts, flared, with the machinery left bare between them and the core.
  k.pair([[-23, 18], [-27, 29], [-45, 37], [-55, 35], [-55, 23], [-36, 17]], 1, 12, "hull", 1.2);
  k.pair([[-31, 22], [-33, 28], [-45, 33], [-51, 31.6], [-51, 25], [-39, 21]], 13.4, 1.8, "accent", 0.5);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) k.tube(-50, -29 + i * 2, s * (12.6 + i * 2.6), 11.6, 1.2, "metal", 8);
    // Sponsons on the outer flank, and the fixed guns of the prow.
    for (const [x, y] of [[24, 27], [0, 27]] as P[]) {
      const [a, b] = at(x, y);
      k.post(a, s * b, 3, 7, 4.4, "dark", 16, 3.8);
      k.tube(a, a + 9, s * (b + 0.6), 7.4, 0.8, "metal", 8);
    }
    for (const d of [0, 2.6]) {
      const [a, b] = at(44, 10 + d);
      k.tube(a - 4, a + 12, s * b, 6 + d * 0.6, 1, "metal", 8);
    }
    // Turret barbettes: wide, ringed, sunk in the plates.
    for (const [x, y] of o.guns) {
      const [a, b] = at(x, y);
      k.post(a, s * b, 9, 5, o.r + 1.6, "dark", 28, o.r + 0.8);
      k.ring(a, s * b, 13.8, o.r + 0.5, 0.45, "glow", 40);
    }
    k.slab(w([[29, 9.2], [29, 10], [10, 9.6], [10, 8.8]]).map(([x, y]): P => [x, s * y]), 8, 1.2, "glow", 0);
    for (const [y, r] of [[5, 4.6], [21.5, 4.4], [30.5, 4.4]]) k.engine(-65, -51, s * y, 6.5, r);
    k.slab([[-26, s * 29.6], [-44, s * 37.4], [-44, s * 38.2], [-26, s * 30.4]], 6, 1.4, "glow", 0);
  }
  // Command castle: stepped dome, visor, mast.
  k.slab(sym([[3, 0], [0, 6], [-8, 10], [-24, 11], [-34, 7], [-36, 0]]), 11, 4, "hull", 1);
  k.ball(-9, 0, 14.5, 8, "hull", 0.6);
  k.slab(sym([[-13, 0], [-15, 6], [-27, 6.5], [-31, 0]]), 15, 5, "dark", 0.9);
  k.slab(sym([[-15, 0], [-16.5, 4.4], [-25, 4.8], [-28, 0]]), 20.2, 1.4, "hull", 0.5);
  k.box(-14.4, -12.4, 0, 8, 17, 1.8, "glass");
  k.post(-26, 3, 21, 8, 0.5, "metal", 6);
  k.slab(sym([[-37, 0], [-38, 6], [-48, 7], [-50, 0]]), 11, 3.4, "metal", 0.6);
  if (o.slot === "bridge") {
    // Two struts across the slot.
    k.slab(sym([[33, 0], [35, 11], [26, 11], [28, 0]]), 2, 5, "metal", 0.6);
    k.box(28.6, 32.4, 0, 6, 7, 1.6, "dark");
    k.slab(sym([[12, 0], [14, 10], [7, 10], [9, 0]]), 2, 4, "metal", 0.6);
  } else if (o.slot === "rail") {
    // The slot is a cannon: coils between the arms around a lit rail.
    for (const s of [-1, 1]) k.box(4, 50, s * 3.4, 1.4, 4, 4, "metal");
    k.box(4, 49, 0, 1.1, 5.4, 1, "glow");
    for (let i = 0; i < 5; i++) {
      const x = 9 + i * 8;
      k.box(x, x + 3, 0, 17, 1.6, 2.4, "dark");
      for (const s of [-1, 1]) k.slab([[x - 0.6, s * 3], [x + 3.6, s * 3], [x + 3, s * 9.6], [x, s * 9.6]], 3, 6.6, i % 2 ? "accent" : "hull", 0.5);
    }
  } else {
    // A bare reactor held between the claws.
    k.ball(22, 0, 6, 5.4, "dark");
    for (const z of [4, 8]) k.ring(22, 0, z, 5.2, 0.5, "glow", 40);
    k.ring(22, 0, 6, 8, 1, "metal", 40);
    for (const s of [-1, 1]) k.slab([[18, s * 7], [26, s * 7], [28, s * 20], [16, s * 20]], 3, 4.6, "metal", 0.5);
    k.box(3, 14, 0, 3, 4, 3, "metal");
  }
  return 14;
}

const TWINS: Record<string, Twin> = {
  /** Straight prows, close to the reference in spirit. */
  jumeau: { warp: ([x, y]) => [x, y + 1], guns: [[22, 17.5], [-2, 17.5]], slot: "bridge", r: 6 },
  /** The slot is one giant rail cannon, arms pulled wide and heavy around it. */
  canon: { warp: ([x, y]) => [x, y * 1.12 + 1], guns: [[22, 17.5], [-2, 17.5]], slot: "rail", r: 6.4 },
  /** Arms bowed out then hooked in, like pincers. */
  pinces: { warp: ([x, y]) => [x, y + 11 * Math.max(0, Math.sin(((x + 20) / 82) * Math.PI)) - 3 * Math.max(0, (x - 38) / 18)], guns: [[21, 17.5], [-3, 17.5]], slot: "core", r: 6.2 },
};
for (const [id, t] of Object.entries(TWINS)) FORMS[id] = (k: Kit) => twin(k, t);

export function buildForm(id: string, flameTex: Texture): Object3D {
  if (id === "actuel") return buildLeviathan(flameTex, false).root;
  if (id === "bastion" || id === "heron") return buildPlayer(flameTex, id).root;
  const mats = playerMats(false);
  const flame = flameMaterial(flameTex, 0x6fd0ff);
  const k = new Kit();
  const z = FORMS[id](k);
  const scale = shipClass("leviathan").length / 100;
  const root = k.build(mats, flame, scale);
  const tw = TWINS[id];
  if (tw) {
    for (const g of tw.guns)
      for (const s of [-1, 1]) {
        const [x, y] = tw.warp(g as P);
        const t = playerTurret(mats, flame, 1.4);
        t.position.set(x, z, s * y);
        root.add(t);
      }
    return root;
  }
  const big = MASSIVE.includes(id);
  for (const x of big ? MASS_GUNS : shipClass("leviathan").guns.map((g) => g / scale)) {
    const t = playerTurret(mats, flame, big ? 1.35 : 1.15);
    t.position.set(x, z, 0);
    root.add(t);
  }
  return root;
}
