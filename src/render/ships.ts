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

/** Héron: a long escort cruiser, a narrow prow, swept wings with sponsons, three turrets on the spine. */
function buildHeron(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  k.slab(
    sym([
      [56, 0],
      [44, 6],
      [10, 10],
      [-38, 13],
      [-50, 10],
      [-54, 0],
    ]),
    0,
    7,
    "dark",
    1,
  );
  k.slab(
    sym([
      [46, 0],
      [36, 5],
      [-40, 9],
      [-46, 0],
    ]),
    7,
    4,
    "hull",
    0.9,
  );
  k.pair(
    [
      [0, 10],
      [-14, 34],
      [-36, 36],
      [-34, 12],
    ],
    1,
    4,
    "hull",
    0.8,
  );
  k.pair(
    [
      [-14, 34],
      [-18, 39],
      [-36, 40],
      [-36, 36],
    ],
    2,
    3,
    "accent",
    0.4,
  );
  k.slab(
    sym([
      [40, 0],
      [32, 3],
      [20, 3.4],
      [16, 0],
    ]),
    10.5,
    1.6,
    "glass",
    0.5,
  );
  for (const s of [-1, 1]) {
    k.tube(-30, -6, s * 30, 4, 3.2, "metal", 10);
    for (let i = 0; i < 4; i++) k.box(-30 + i * 7, -26 + i * 7, s * 36.5, 2.6, 3.4, 0.6, "glow");
    k.box(-40, 30, s * 9.5, 1.4, 10.5, 0.8, "accent");
    k.engine(-60, -46, s * 6, 4.6, 4.6);
    k.engine(-36, -26, s * 30, 4, 3);
  }
  k.ball(-30, -38, 4, 1.4, "red");
  k.ball(-30, 38, 4, 1.4, "green");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const scale = shipClass("heron").length / 100;
  const root = k.build(mats, flame, scale);
  const turrets = shipClass("heron").guns.map((g) => {
    const t = playerTurret(mats, flame, 1.2);
    t.position.set(g / scale, 11.5, 0);
    root.add(t);
    return t;
  });
  return { root, turret: turrets[0], turrets, shield: [58, 18, 44] };
}

/** Léviathan: a battleship, a broad armoured hull with flank sponsons, four turrets along the spine, six engines. */
function buildLeviathan(flameTex: Texture, gold: boolean): ShipModel {
  const mats = playerMats(gold);
  const k = new Kit();
  k.slab(
    sym([
      [56, 0],
      [48, 10],
      [20, 16],
      [-36, 20],
      [-52, 16],
      [-56, 0],
    ]),
    0,
    8,
    "dark",
    1.2,
  );
  k.slab(
    sym([
      [46, 0],
      [38, 8],
      [-40, 12],
      [-48, 0],
    ]),
    8,
    4,
    "hull",
    1,
  );
  for (const s of [-1, 1]) {
    k.pair(
      [
        [10, 16],
        [-4, 26],
        [-34, 27],
        [-40, 20],
      ],
      1,
      6,
      "hull",
      0.8,
    );
    k.box(-34, 6, s * 26.5, 2, 3, 1, "accent");
    for (let i = 0; i < 5; i++) k.box(-30 + i * 7, -26 + i * 7, s * 18, 1.6, 8.5, 0.6, "glow");
    k.box(-44, 40, s * 10.5, 1.6, 12, 0.8, "accent");
    k.engine(-62, -50, s * 6, 5, 5);
    k.engine(-60, -50, s * 14, 4.5, 4);
    k.engine(-46, -38, s * 24, 4, 3.4);
  }
  k.slab(
    sym([
      [50, 0],
      [44, 3],
      [34, 3.4],
      [30, 0],
    ]),
    12.5,
    1.6,
    "glass",
    0.5,
  );
  k.ball(-38, -27, 4, 1.6, "red");
  k.ball(-38, 27, 4, 1.6, "green");
  const flame = flameMaterial(flameTex, gold ? 0xffc45a : 0x6fd0ff);
  const scale = shipClass("leviathan").length / 100;
  const root = k.build(mats, flame, scale);
  const turrets = shipClass("leviathan").guns.map((g) => {
    const t = playerTurret(mats, flame, 1.3);
    t.position.set(g / scale, 12.5, 0);
    root.add(t);
    return t;
  });
  return { root, turret: turrets[0], turrets, shield: [74, 20, 52] };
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
