import {
  AdditiveBlending,
  type BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Sprite,
  SpriteMaterial,
  type Texture,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { BILLBOARDS } from "../data/billboards.ts";
import { KAPPA, LUMEN } from "../data/quest.ts";
import { LUMEN_PIERS } from "../data/showcase.ts";
import { flameMaterial, Kit, type MatKey, rotate, shipMaterials, sym, type P2, type ShipMaterials } from "./kit.ts";
import { hullTextures } from "./textures.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** City units: the city is drawn with the ship kit at 16 u per unit, so that hull textures cover it. */
const U = 16;
/** Heights are squashed: the city spreads twice as wide as it rises, so it never towers over the camera. */
const SQUASH = 0.55;
/** The spire does not stand at the centre: the city grew around it, mostly to the south and the west. */
const SPIRE = { x: 6 * U, y: -9 * U };

function light(glow: Texture, color: number, size: number): Sprite {
  const s = new Sprite(
    new SpriteMaterial({
      map: glow,
      color: hdr(color, 3),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

export const lumenMats = (seed: number, windows = false): ShipMaterials =>
  shipMaterials({
    ...hullTextures(
      "lumen",
      seed,
      (c) => {
        c.fillStyle = "rgba(233,182,90,.55)";
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          c.fillRect(Math.cos(a) * 29 - 0.6, Math.sin(a) * 29 - 0.6, 1.2, 1.2);
        }
      },
      (c, rng) => {
        if (!windows) return;
        // Lit windows: a scatter of tiny warm and teal cells.
        for (let i = 0; i < 2600; i++) {
          c.fillStyle = rng() < 0.7 ? "rgba(255,214,150,.9)" : "rgba(95,242,214,.9)";
          c.fillRect((rng() - 0.5) * 128, (rng() - 0.5) * 128, 0.5, 0.35);
        }
      },
    ),
    accent: 0x2f8a86,
    glow: 0x5ff2d6,
    hot: 0xffd27a,
    glass: 0x1a8a9a,
  });

/**
 * A tower of the Lumen market, on the market deck (kit units): stepped block, hexagonal glass shaft, twin slabs with
 * a sky bridge, or squat landing tower. Every kind carries lit window bands and a roof feature, so that the top-down
 * camera never sees a bare box. All parts merge into the city's few meshes: no extra draw call.
 */
function tower(k: Kit, x: number, y: number, w: number, h: number, r: () => number): void {
  const z = -6.6;
  // Small lights only: window bands are glass, so that the market does not bloom into one glare.
  const lit = r() < 0.65 ? "hot" : "glow";
  // Landing towers are the rarest: from above, too many pads would read as a floor of lamps.
  const kind = [0, 0, 0, 1, 1, 2, 2, 2, 3][Math.floor(r() * 9)];
  if (kind === 0) {
    // Stepped block: three setbacks, a band of windows under each, an antenna on the last.
    const h1 = h * 0.5;
    const h2 = h * 0.3;
    k.box(x - w / 2, x + w / 2, y, w, z, h1, "dark");
    k.box(x - w * 0.53, x + w * 0.53, y, w * 1.06, z + h1 * 0.55, 0.22, "glass");
    k.box(x - w * 0.36, x + w * 0.36, y, w * 0.72, z + h1, h2, "hull");
    k.box(x - w * 0.39, x + w * 0.39, y, w * 0.78, z + h1 + h2 * 0.5, 0.18, "glass");
    k.box(x - w * 0.22, x + w * 0.22, y, w * 0.44, z + h1 + h2, h - h1 - h2, "glass");
    k.post(x + w * 0.1, y, z + h, 1.8, 0.07, "metal", 4);
    k.ball(x + w * 0.1, y, z + h + 1.85, 0.2, lit);
  } else if (kind === 1) {
    // Hexagonal tower: a dark plinth, a tapering glass shaft ringed with metal, a dome.
    const hp = h * 0.3;
    k.post(x, y, z, hp, w * 0.58, "dark", 6, w * 0.52);
    k.post(x, y, z + hp, h - hp, w * 0.42, "glass", 6, w * 0.3);
    for (let j = 1; j <= 3; j++) {
      const t = j / 4;
      k.ring(x, y, z + hp + (h - hp) * t, w * (0.42 - 0.12 * t) + 0.04, 0.07, "metal", 6);
    }
    k.ball(x, y, z + h, w * 0.3, "accent", 0.55);
    k.post(x, y, z + h + w * 0.14, 1.2, 0.06, "metal", 4);
  } else if (kind === 2) {
    // Twin slabs, unequal, joined by a glass sky bridge; a light on each roof.
    const s = w * 0.28;
    for (const o of [-1, 1]) {
      const th = h * (o > 0 ? 1 : 0.8);
      k.box(x + o * s - w * 0.17, x + o * s + w * 0.17, y, w * 0.85, z, th, o > 0 ? "hull" : "accent");
      k.box(x + o * s - w * 0.19, x + o * s + w * 0.19, y, w * 0.88, z + th * 0.35, 0.16, "glass");
      k.box(x + o * s - w * 0.19, x + o * s + w * 0.19, y, w * 0.88, z + th * 0.7, 0.16, "glass");
      k.ball(x + o * s, y, z + th + 0.15, 0.22, lit);
    }
    k.box(x - s, x + s, y, w * 0.32, z + h * 0.55, 0.45, "glass");
  } else {
    // Landing tower: a squat octagon, a band of windows, a pad on the roof with its beacon.
    const hh = Math.max(1.6, h * 0.5);
    k.post(x, y, z, hh, w * 0.5, "dark", 8, w * 0.44);
    k.post(x, y, z + hh * 0.55, 0.24, w * 0.49, "glass", 8, w * 0.48);
    k.post(x, y, z + hh, 0.28, w * 0.64, "metal", 8);
    k.ring(x, y, z + hh + 0.3, w * 0.48, 0.06, "accent", 24);
    k.ball(x, y, z + hh + 0.32, 0.16, lit, 0.5);
  }
}

export interface City {
  group: Group;
  rings: Object3D[];
  lights: Sprite[];
  /** The spire, rising unsquashed above the flight plane toward the camera; its materials fade over the ship. */
  spire: { group: Group; mats: Material[]; crown: SpriteMaterial; at: { x: number; y: number } };
}

/** Height of the market deck's top, world u: the spire stands on it. */
const DECK_TOP = -6.6 * U * SQUASH - 12 * 8;

/**
 * The spire of Lumen: a drum, four decks ringed with glass, a ribbed shaft, an observation halo and a needle. Unlike
 * the rest of the city it is not squashed: it rises some 200 u above the flight plane, into the foreground, so that
 * it slides against the city as the camera moves. The view fades it when the ship passes under it.
 */
function buildSpire(glow: Texture, flame: Material): City["spire"] {
  const mats = lumenMats(305, true);
  const k = new Kit();
  k.post(0, 0, 0, 3, 11, "dark", 32, 10);
  k.ring(0, 0, 3, 10.1, 0.25, "accent", 64);
  for (let i = 0; i < 4; i++) {
    const z = 3 + i * 2.4;
    const r = 9 - i * 1.7;
    k.post(0, 0, z, 2, r, i % 2 ? "accent" : "hull", 28, r - 0.6);
    k.ring(0, 0, z + 2, r - 0.55, 0.18, i % 2 ? "glass" : "metal", 48);
    // Four buttresses down each deck: they break the round silhouette from above.
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * TAU + i * 0.4;
      k.slab(
        rotate(
          [
            [r - 0.8, -0.4],
            [r + 0.5, -0.4],
            [r + 0.5, 0.4],
            [r - 0.8, 0.4],
          ],
          a,
        ),
        z,
        2.1,
        "metal",
        0.1,
      );
    }
  }
  k.post(0, 0, 12.2, 6.5, 2.2, "metal", 16, 1.5);
  for (const z of [13.6, 15.1, 16.6]) k.ring(0, 0, z, 2.2 - (z - 12.2) * 0.1, 0.14, "glass", 24);
  k.post(0, 0, 18.7, 0.45, 4.6, "glass", 40);
  k.ring(0, 0, 19, 4.7, 0.16, "glow", 64);
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU;
    k.ball(Math.cos(a) * 4.7, Math.sin(a) * 4.7, 19.1, 0.35, "hot");
  }
  k.post(0, 0, 19.15, 3.2, 0.45, "metal", 8, 0.08);
  k.ball(0, 0, 22.4, 0.5, "glow");
  const group = new Group();
  const body = k.build(mats, flame, U);
  group.add(body);
  const crown = light(glow, 0x5ff2d6, 160);
  crown.position.set(0, 22.6 * U, 0);
  group.add(crown);
  const at = { x: LUMEN.x + SPIRE.x, y: LUMEN.y + SPIRE.y };
  group.position.set(at.x, DECK_TOP, at.y);
  const list: Material[] = [];
  body.traverse((c) => {
    if (c instanceof Mesh && !list.includes(c.material as Material)) list.push(c.material as Material);
  });
  return { group, mats: list, crown: crown.material, at };
}

interface District {
  /** Centre (east, south), radius and rotation of its deck, kit units. */
  x: number;
  y: number;
  r: number;
  a: number;
  /** Height of the deck, and how tall its towers grow. */
  z: number;
  tall: number;
  /** Share of the lots that are built. */
  fill: number;
}

/** Districts of Lumen, by age: the market around the spire, then whatever was bolted to it since. */
const DISTRICTS: readonly District[] = [
  { x: 2, y: -5, r: 19, a: 0.2, z: -9, tall: 10, fill: 0.9 },
  { x: -21, y: -2, r: 14, a: 0.55, z: -10.4, tall: 4, fill: 0.82 },
  { x: 21, y: 9, r: 11.5, a: -0.35, z: -8.2, tall: 9, fill: 0.94 },
  { x: 25, y: -17, r: 9.5, a: 0.8, z: -10.8, tall: 7, fill: 0.77 },
  { x: -9, y: -26, r: 10, a: -0.15, z: -8.6, tall: 8.5, fill: 0.92 },
  { x: -18, y: 20, r: 9, a: 0.95, z: -11.4, tall: 5.5, fill: 0.87 },
  { x: 38, y: -1, r: 6, a: 0.3, z: -9.4, tall: 5, fill: 0.82 },
  { x: -34, y: 14, r: 6.5, a: -0.5, z: -9.8, tall: 7, fill: 0.92 },
  { x: -33, y: -20, r: 7, a: 0.1, z: -11.8, tall: 4.5, fill: 0.72 },
  { x: 16, y: 25, r: 6, a: 0.6, z: -10.6, tall: 4, fill: 0.67 },
];

/** Walkways, pipes and conveyors thrown from one district to another: ends (kit units), width, height, material. */
const LINKS: readonly [number, number, number, number, number, number, MatKey][] = [
  [2, 8, 21, 9, 2.6, -8.4, "metal"],
  [-10, 2, -21, -2, 3, -9.6, "metal"],
  [18, -12, 25, -17, 2.4, -9.2, "metal"],
  [-2, -18, -9, -26, 2.8, -8.2, "metal"],
  [-14, 8, -18, 20, 2, -10, "metal"],
  [28, 6, 38, -1, 1.8, -8.6, "metal"],
  [-22, 18, -34, 14, 2, -10, "metal"],
  [-26, -10, -33, -20, 1.8, -10.6, "metal"],
  [19, 15, 16, 25, 2, -9.6, "metal"],
  // The mess above: pipes that cross the city from side to side.
  [-24, 6, 14, 18, 0.7, -3.6, "dark"],
  [-13, -22, 24, -12, 0.8, -2.8, "accent"],
  [-32, -16, -4, -14, 0.6, -4.6, "accent"],
  [30, -13, 36, 2, 0.7, -5, "dark"],
  [-30, 12, -12, -8, 0.5, -4, "dark"],
];

/** Shipyard hall floating over the western district (render/showroom.ts): no tower under it. */
const HALL = { x: -20, y: -2.5, r: 10 };

/** A straight beam between two points, `w` wide, `h` thick. */
function beam(k: Kit, x0: number, y0: number, x1: number, y1: number, w: number, z: number, h: number, mat: MatKey) {
  const part = new Kit();
  part.box(0, Math.hypot(x1 - x0, y1 - y0), 0, w, 0, h, mat);
  k.place(part, x0, y0, Math.atan2(y1 - y0, x1 - x0), z);
}

/** A heap of cargo containers, stacked anyhow. */
function containers(k: Kit, x: number, y: number, z: number, n: number, spread: number, r: () => number): void {
  for (let i = 0; i < n; i++) {
    const c = new Kit();
    const mat = (["accent", "hull", "dark", "metal"] as const)[Math.floor(r() * 4)];
    c.box(-1.5, 1.5, 0, 1.3, 0, 1.2, mat);
    if (r() < 0.2) c.box(1.5, 1.6, 0, 0.9, 0.3, 0.3, "hot");
    const a = (r() < 0.75 ? 0.3 : 0.3 + Math.PI / 2) + (r() - 0.5) * 0.5;
    k.place(c, x + (r() - 0.5) * spread, y + (r() - 0.5) * spread, a, z + Math.floor(r() * r() * 4) * 1.25);
  }
}

/** A dock crane: mast, jib and counterweight, a lamp at the end of the jib. */
function crane(k: Kit, x: number, y: number, z: number, h: number, reach: number, a: number): void {
  const c = new Kit();
  c.post(0, 0, 0, h, 0.45, "metal", 6, 0.35);
  c.box(-reach * 0.35, reach, 0, 0.5, h, 0.6, "accent");
  c.box(-reach * 0.4, -reach * 0.2, 0, 1.4, h - 0.4, 1.3, "dark");
  c.box(-0.7, 0.7, 0, 1.2, h - 0.6, 1.4, "glass");
  c.post(reach * 0.8, 0, h - 3, 3, 0.07, "metal", 4);
  c.ball(reach, 0, h + 0.4, 0.28, "red");
  k.place(c, x, y, a, z);
}

/** An old hull moored for good and turned into homes: patched, lit, a shack or two on its back. */
function hulk(k: Kit, x: number, y: number, z: number, len: number, a: number, r: () => number): void {
  const c = new Kit();
  c.slab(
    sym([
      [len / 2, 0],
      [len * 0.36, len * 0.09],
      [-len * 0.42, len * 0.12],
      [-len / 2, len * 0.07],
      [-len / 2, 0],
    ]),
    0,
    1.4,
    "dark",
    0.25,
  );
  for (let i = 0; i < 5; i++) {
    const px = (r() - 0.55) * len * 0.75;
    const w = 0.7 + r() * 1.1;
    c.box(
      px - w,
      px + w,
      (r() - 0.5) * len * 0.08,
      0.8 + r() * 0.9,
      1.4,
      0.5 + r() * 1.2,
      r() < 0.5 ? "hull" : "accent",
    );
  }
  for (let i = 0; i < 3; i++)
    c.ball((r() - 0.5) * len * 0.8, (r() - 0.5) * len * 0.12, 2.2, 0.2, r() < 0.6 ? "hot" : "glow");
  k.place(c, x, y, a, z);
}

/**
 * Cité Lumen: a free trade city that grew without a plan. Districts at odd angles and heights around an off-centre
 * spire, walkways and pipes thrown across, bent piers of all lengths, an unfinished habitat ring that stops short in
 * its scaffolding, container yards, cranes, hulks turned into homes, sails wherever there was room. Only the south
 * stays clear, for the approach.
 */
export function buildCity(glow: Texture, flameTex: Texture): City {
  const mats = lumenMats(301, true);
  const flame = flameMaterial(flameTex, 0x5ff2d6);
  const g = new Group();
  const k = new Kit();
  const r = mulberry32(17);
  const style = mulberry32(91);
  const sx = SPIRE.x / U;
  const sy = SPIRE.y / U;
  // Foot of the spire, under the market deck; the spire itself is built apart, unsquashed (buildSpire).
  k.place(new Kit().post(0, 0, -14, 9, 15, "dark", 24, 13), sx, sy);

  // The unfinished habitat ring: 200 degrees of it, off the city's centre.
  const RING = { x: 3, y: -2, r: 32, from: 2.75, span: 3.5 };
  const underRing = (x: number, y: number) => {
    const a = (((Math.atan2(y - RING.y, x - RING.x) - RING.from) % TAU) + TAU) % TAU;
    return a < RING.span + 0.15 && Math.abs(Math.hypot(x - RING.x, y - RING.y) - RING.r) < 4;
  };

  // Nothing grows through a billboard.
  const underSign = (x: number, y: number) =>
    BILLBOARDS.some((b) => Math.abs(b.x - LUMEN.x - x * U) < 100 && Math.abs(b.y - LUMEN.y - y * U) < 62);

  for (const d of DISTRICTS) {
    // Its deck: a lopsided polygon, a smaller terrace on it, skirts of machinery under the edge.
    const n = 7 + Math.floor(r() * 3);
    const deck = Array.from({ length: n }, (_, i): P2 => {
      const a = d.a + ((i + (r() - 0.5) * 0.5) / n) * TAU;
      const q = d.r * (0.82 + r() * 0.3);
      return [d.x + Math.cos(a) * q, d.y + Math.sin(a) * q];
    });
    k.slab(deck, d.z, 2.2, "dark", 0.5);
    k.slab(
      deck.map(([x, y]): P2 => [d.x + (x - d.x) * 0.6 + d.r * 0.12, d.y + (y - d.y) * 0.6 - d.r * 0.08]),
      d.z + 2.2,
      0.5,
      "metal",
      0.2,
    );
    for (let i = 0; i < 3; i++) {
      const a = r() * TAU;
      k.post(d.x + Math.cos(a) * d.r * 0.7, d.y + Math.sin(a) * d.r * 0.7, d.z - 4, 4, 1 + r() * 1.6, "metal", 8);
    }
    // What litters it: crates along the edge, on most of the decks.
    const heap = r() * TAU;
    const hx = d.x + Math.cos(heap) * d.r * 0.72;
    const hy = d.y + Math.sin(heap) * d.r * 0.72;
    if (Math.hypot(hx - sx, hy - sy) > 13 && Math.abs(hx) > 5) containers(k, hx, hy, d.z + 2.2, 9, 4.5, r);
    // Its lots: a grid turned with the district, each building shifted, turned a little, or missing.
    const cell = 2.7;
    const half = Math.ceil(d.r / cell);
    for (let i = -half; i <= half; i++)
      for (let j = -half; j <= half; j++) {
        const [ox, oy] = rotate([[i * cell + (r() - 0.5) * 1.4, j * cell + (r() - 0.5) * 1.4]], d.a)[0];
        const x = d.x + ox;
        const y = d.y + oy;
        const skip = r() > d.fill;
        const w = 1.3 + r() * 1.6;
        const h = 1.4 + d.tall * r() * r() + (r() < 0.12 ? d.tall * 0.5 : 0);
        const a = d.a + (r() - 0.5) * 0.5;
        if (skip || Math.hypot(ox, oy) > d.r * 0.82) continue;
        if (Math.hypot(x - sx, y - sy) < 13 || Math.hypot(x - HALL.x, y - HALL.y) < HALL.r || underRing(x, y)) continue;
        if (underSign(x, y)) continue;
        // Keep the quay and its road open.
        if (Math.abs(x) < 4.5 && y > 12) continue;
        const t = new Kit();
        tower(t, 0, 0, w, Math.min(h, 11), style);
        k.place(t, x, y, a, d.z + 2.4 + 6.6);
      }
  }
  for (const [x0, y0, x1, y1, w, z, mat] of LINKS) beam(k, x0, y0, x1, y1, w, z, w > 1 ? 0.7 : w, mat);

  // Piers, from the table shared with the simulation: two legs and an elbow, struts, a hub at the tip.
  LUMEN_PIERS.forEach((p, i) => {
    const [ax, ay, bx, by, cx, cy] = [p.from, p.elbow, p.tip].flatMap((q) => [q.x / U, q.y / U]);
    const w = p.width / U;
    const z = -8 - (i % 3) * 0.5;
    beam(k, ax, ay, bx, by, w * 1.25, z, 1.5, "dark");
    beam(k, bx, by, cx, cy, w, z, 1.5, "dark");
    k.post(bx, by, z - 0.6, 2.4, w * 0.95, "dark", 7);
    k.post(cx, cy, z - 1, 2.6, w * 0.7 + 1.4, "hull", 9, w * 0.6 + 1.1);
    k.post(cx, cy, z + 1.6, 0.5, w * 0.7 + 1.3, "accent", 9);
    // What piles up along a working pier.
    const t = 0.3 + r() * 0.4;
    containers(k, bx + (cx - bx) * t, by + (cy - by) * t, z + 1.5, 3 + Math.floor(r() * 5), 3.4, r);
    if (i % 3 !== 1) crane(k, bx + w * 0.9, by - w * 0.6, z + 1.4, 4 + r() * 2, 4 + r() * 3, r() * TAU);
    if (i % 2) hulk(k, (ax + bx) / 2 + 3.6, (ay + by) / 2 - 3.2, z - 1.5, 7 + r() * 4, r() * TAU, r);
  });

  // The quay, south: a jetty with guide rails.
  k.box(-2, 2, 21, 13, -8.5, 1.4, "dark");
  for (const s of [-1, 1]) k.box(s * 3.4 - 0.6, s * 3.4 + 0.6, 24, 7, -8, 1.4, "hull");

  // Container yard and breakers, east; a shanty of hulks, north-west.
  k.slab(
    [
      [30, 9],
      [45, 6],
      [48, 14],
      [41, 21],
      [31, 18],
    ],
    -11.5,
    1.4,
    "dark",
    0.4,
  );
  containers(k, 38, 13, -9.8, 34, 13, r);
  crane(k, 33, 15, -10, 7, 9, 0.5);
  crane(k, 44, 11, -10, 5.5, 7, 2.6);
  for (const [x, y, len, a] of [
    [-20, -36, 13, 0.4],
    [-27, -33, 9, 1.3],
    [-22, -41, 8, -0.3],
    [-30, -39, 11, 0.9],
    [-46, 6, 10, 1.9],
    [-44, 1, 8, 0.7],
    [12, -39, 12, -0.8],
    [17, -35, 7, 0.3],
  ])
    hulk(k, x, y, -9.5 - r() * 2, len, a, r);
  beam(k, -12, -33, -27, -36, 0.9, -9, 0.5, "metal");
  beam(k, 0, -30, 14, -37, 0.9, -9, 0.5, "metal");
  beam(k, -38, 12, -46, 4, 0.9, -9.4, 0.5, "metal");
  g.add(k.build(mats, flame, U));

  // The ring itself: a tube, ribs, a lit rail; past its end, bare ribs and a crane still at work.
  const ring = new Group();
  const tube = new TorusGeometry(RING.r * U, 1.9 * U, 14, 64, RING.span);
  tube.rotateX(Math.PI / 2);
  tube.rotateY(-RING.from);
  ring.add(new Mesh(tube, mats.dark));
  const ribs: BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const a = RING.from + (i / 19) * RING.span;
    const rib = new TorusGeometry(2.3 * U, 0.4 * U, 5, 14);
    rib.rotateY(-a);
    rib.translate(Math.cos(a) * RING.r * U, 0, Math.sin(a) * RING.r * U);
    ribs.push(rib);
  }
  ring.add(new Mesh(mergeGeometries(ribs, false), mats.accent));
  for (const [y, mat, span] of [
    [1.9, mats.glow, RING.span * 0.62],
    [1.3, mats.hot, RING.span * 0.9],
  ] as const) {
    const rail = new TorusGeometry((RING.r + (mat === mats.glow ? 0 : 1.4)) * U, 0.05 * U, 5, 96, span);
    rail.rotateX(Math.PI / 2);
    rail.rotateY(-RING.from);
    rail.translate(0, y * U, 0);
    ring.add(new Mesh(rail, mat));
  }
  ring.position.set(RING.x * U, -3.4 * U, RING.y * U);
  g.add(ring);
  const works = new Kit();
  const end = RING.from + RING.span + 0.35;
  crane(works, RING.x + Math.cos(end) * 32, RING.y + Math.sin(end) * 32, -9, 7, 8, end + 2.2);
  containers(works, RING.x + Math.cos(end) * 33, RING.y + Math.sin(end) * 33, -8, 8, 5, r);
  g.add(works.build(mats, flame, U));

  // Moving parts: a small wheel of cabins to the north-east, a radar dish to the west.
  const wheel = new Kit();
  wheel.ring(0, 0, 0, 7, 0.7, "dark", 40);
  wheel.ring(0, 0, 0.7, 7, 0.05, "glow", 48);
  wheel.post(0, 0, -1, 2.2, 1.3, "metal", 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    beam(wheel, 0, 0, Math.cos(a) * 7, Math.sin(a) * 7, 0.6, -0.2, 0.5, "metal");
    wheel.post(Math.cos(a) * 7, Math.sin(a) * 7, -1, 2.2, 1.35, i % 2 ? "accent" : "dark", 8);
  }
  const wheelG = wheel.build(mats, flame, U);
  wheelG.position.set(41 * U, -5 * U, -22 * U);
  g.add(wheelG);
  const dish = new Kit();
  dish.post(0, 0, 0, 0.9, 1, "dark", 20, 3.2);
  dish.ring(0, 0, 0.9, 3.2, 0.12, "accent", 32);
  dish.ring(0, 0, 0.9, 1.8, 0.06, "metal", 24);
  dish.post(0, 0, 0.9, 2.4, 0.18, "metal", 6);
  dish.ball(0, 0, 3.4, 0.4, "glow");
  beam(dish, -6, 0, 6, 0, 0.6, -0.8, 0.7, "metal");
  dish.box(5, 7.5, 0, 2, -1, 1.6, "accent");
  const dishG = dish.build(mats, flame, U);
  dishG.position.set(-34 * U, -2.6 * U, 14 * U);
  g.add(dishG);

  // Solar sails: four, of all sizes, wherever there was room.
  const sail = new Kit();
  for (const [x, y, a, s] of [
    [47, -10, -0.25, 1.15],
    [44, -33, -0.8, 0.7],
    [-52, -8, 2.9, 0.85],
    [-40, 38, 2.2, 0.55],
  ]) {
    const one = new Kit();
    one.slab(
      [
        [2 * s, -5 * s],
        [17 * s, -8 * s],
        [20 * s, 0],
        [15 * s, 6 * s],
        [2 * s, 4 * s],
      ],
      -0.6,
      0.5,
      // Not glass: a mirror this size turns into a white glare at the wrong angle.
      "accent",
      0.2,
    );
    one.box(-6, 20 * s, 0, 1, 0, 0.7, "metal");
    for (let i = 1; i < 4; i++) one.box(i * 5 * s, i * 5 * s + 0.3, -0.8 * s, 11 * s, 0, 0.3, "metal");
    sail.place(one, x, y, a, -12);
  }
  g.add(sail.build(mats, flame, U));

  const lights: Sprite[] = [];
  const lampAt = (x: number, y: number, z: number, color: number, size: number) => {
    const l = light(glow, color, size);
    l.position.set(x, z, y);
    g.add(l);
    lights.push(l);
  };
  LUMEN_PIERS.forEach((p, i) => lampAt(p.elbow.x, p.elbow.y, -4 * U, i % 3 ? 0xffd27a : 0x5ff2d6, 40 + (i % 3) * 14));
  for (const [x, y] of [
    [-26, -37],
    [41, 14],
    [-45, 3],
    [15, -38],
  ])
    lampAt(x * U, y * U, -5 * U, 0xff8a4a, 46);
  // Approach corridor: two lines of beacons leading north to the quay.
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) lampAt(s * 4.5 * U, (31 + i * 5) * U, -7 * U, 0xffd27a, 26);
  // Sprites keep their round shape under the squashed group.
  for (const l of lights) l.scale.y /= SQUASH;
  g.scale.y = SQUASH;
  g.position.set(LUMEN.x, -12 * 8, LUMEN.y);
  return { group: g, rings: [wheelG, dishG], lights, spire: buildSpire(glow, flame) };
}

export type Hull = "freighter" | "shuttle" | "patrol";

/** Friendly ships of the city: long freighters, small shuttles, patrol fighters. Drawn only, never simulated. */
export function trafficModel(kind: Hull, mats: ShipMaterials, flame: Material): Group {
  const k = new Kit();
  if (kind === "freighter") {
    k.slab(
      sym([
        [50, 0],
        [44, 7],
        [-46, 8],
        [-50, 0],
      ]),
      0,
      5,
      "dark",
      0.6,
    );
    for (let i = 0; i < 5; i++) k.box(-38 + i * 15, -26 + i * 15, 0, 16, 4.5, 8, i % 2 ? "accent" : "hull");
    k.box(36, 48, 0, 10, 4.5, 6, "hull");
    k.box(40, 46, 0, 6, 10.6, 1, "glass");
    for (const s of [-1, 1]) k.engine(-56, -46, s * 4, 3, 3.4);
  } else if (kind === "shuttle") {
    k.slab(
      sym([
        [50, 0],
        [30, 14],
        [-40, 18],
        [-50, 10],
        [-50, 0],
      ]),
      0,
      9,
      "hull",
      1.2,
    );
    k.slab(
      sym([
        [40, 0],
        [26, 9],
        [10, 9],
        [10, 0],
      ]),
      9,
      2,
      "glass",
      0.6,
    );
    for (const s of [-1, 1]) k.engine(-56, -44, s * 9, 4, 5);
  } else {
    k.slab(
      sym([
        [50, 0],
        [24, 7],
        [-30, 10],
        [-48, 6],
        [-48, 0],
      ]),
      0,
      4,
      "dark",
    );
    k.pair(
      [
        [10, 8],
        [-22, 38],
        [-32, 38],
        [-28, 9],
      ],
      1,
      2,
      "hull",
      0.5,
    );
    k.slab(
      sym([
        [26, 0],
        [16, 3],
        [2, 3],
        [0, 0],
      ]),
      4.5,
      1.6,
      "glass",
      0.6,
    );
    for (const s of [-1, 1]) {
      k.tube(14, 46, s * 22, 2.4, 1, "metal", 8);
      k.engine(-53, -38, s * 6, 3.4, 4);
    }
  }
  const length = kind === "freighter" ? 90 : kind === "shuttle" ? 34 : 50;
  return k.build(mats, flame, length / 100);
}

/** A lone city freighter, for the ship in distress of an in-flight incident. */
export function buildFreighter(flameTex: Texture): Group {
  return trafficModel("freighter", lumenMats(311), flameMaterial(flameTex, 0x5ff2d6));
}

interface Lane {
  kind: Hull;
  /** Position and heading at time t. */
  at: (t: number) => { x: number; y: number };
  model: Group;
  flames: Mesh[];
  prev: { x: number; y: number } | null;
  /** Fixed heading of a ship parked at the dock ring; moving ships face where they go. */
  heading?: number;
}

/** Ping-pong along a straight lane, easing at both ends; never stops for long. */
const shuttle = (ax: number, ay: number, bx: number, by: number, period: number, phase: number) => (t: number) => {
  const u = ((t / period + phase) % 1) * 2;
  const k = u < 1 ? u : 2 - u;
  const e = k * k * (3 - 2 * k);
  // Outbound and inbound legs run side by side, 90 u apart at mid-lane.
  const side = (u < 1 ? 1 : -1) * 90 * Math.sin(Math.PI * e);
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / len;
  const ny = (bx - ax) / len;
  return { x: ax + (bx - ax) * e + nx * side, y: ay + (by - ay) * e + ny * side };
};

const orbit =
  (r: number, speed: number, phase: number, ry = r, ox = 0, oy = 0) =>
  (t: number) => ({
    x: LUMEN.x + ox + Math.cos(t * speed + phase) * r,
    y: LUMEN.y + oy + Math.sin(t * speed + phase) * ry,
  });

/** Friendly traffic around the Lumen city: freighters on their lanes, shuttles, a patrol. */
export class Traffic {
  readonly group = new Group();
  private lanes: Lane[] = [];

  constructor(flameTex: Texture) {
    const mats = lumenMats(311);
    const flame = flameMaterial(flameTex, 0x5ff2d6);
    const kappa = { x: KAPPA.x + 500, y: KAPPA.y - 200 };
    const out = (a: number, d: number) => ({ x: LUMEN.x + Math.cos(a) * d, y: LUMEN.y + Math.sin(a) * d });
    const lane = (a: number, d0: number, d1: number, period: number, phase: number) =>
      shuttle(out(a, d0).x, out(a, d0).y, out(a, d1).x, out(a, d1).y, period, phase);
    const R = 900;
    const specs: [Hull, (t: number) => { x: number; y: number }, number?][] = [
      ["freighter", shuttle(out(2.6, R + 80).x, out(2.6, R + 80).y, kappa.x, kappa.y, 150, 0)],
      ["freighter", shuttle(out(2.2, R + 80).x, out(2.2, R + 80).y, kappa.x - 200, kappa.y + 400, 170, 0.45)],
      ["freighter", lane(-0.4, R + 80, 3400, 120, 0.2)],
      ["freighter", lane(0.9, R + 80, 3200, 140, 0.7)],
      ["freighter", lane(-1.6, R + 80, 3000, 160, 0.35)],
      ["freighter", lane(3.6, R + 80, 3300, 130, 0.85)],
      // Inner traffic: each shuttle on its own lopsided loop between the districts.
      ["shuttle", orbit(520, 0.11, 0, 330, 60, -40)],
      ["shuttle", orbit(640, -0.08, 2.2, 480, -90, 30)],
      ["shuttle", orbit(300, 0.15, 4.1, 560, 200, -60)],
      ["shuttle", orbit(430, -0.13, 1.3, 240, -260, 120)],
      // Outer traffic.
      ["shuttle", orbit(R + 150, 0.07, 0.4, R - 60, 80, 0)],
      ["shuttle", orbit(R + 210, -0.06, 2.9, R + 60, -120, 60)],
      ["shuttle", orbit(R - 40, 0.08, 4.6, R + 230, 0, -110)],
      ["shuttle", orbit(R + 260, -0.05, 5.6, R + 90)],
      ["shuttle", shuttle(LUMEN.x, LUMEN.y + 480, LUMEN.x - 300, LUMEN.y + 2000, 60, 0.6)],
      ["patrol", orbit(R + 520, 0.12, 1, R + 300)],
      ["patrol", orbit(R + 520, 0.12, 1.12, R + 300)],
      ["patrol", orbit(R + 440, -0.1, 3.5, R + 640)],
      ["patrol", orbit(R + 440, -0.1, 3.62, R + 640)],
      ["patrol", orbit(R + 700, 0.08, 5.2)],
    ];
    // Each pier: a shuttle coming and going past the ship moored at its tip (render/showroom.ts, data/showcase.ts).
    LUMEN_PIERS.forEach((p, i) => {
      const a = Math.atan2(p.tip.y, p.tip.x);
      const d = Math.hypot(p.tip.x, p.tip.y);
      specs.push(["shuttle", lane(a + 0.14, d - 60, d + 800 + (i % 3) * 250, 50 + i * 7, i * 0.13)]);
    });
    for (const [kind, at, heading] of specs) {
      const model = trafficModel(kind, mats, flame);
      const holder = new Group();
      holder.add(model);
      this.group.add(holder);
      const flames: Mesh[] = [];
      holder.traverse((c) => {
        if (c.name === "flame" && c instanceof Mesh) flames.push(c);
      });
      this.lanes.push({ kind, at, model: holder, flames, prev: null, heading });
    }
  }

  update(time: number, cx: number, cz: number): void {
    for (const l of this.lanes) {
      const p = l.at(time);
      const q = l.at(time + 0.2);
      const near = Math.abs(p.x - cx) < 3200 && Math.abs(p.y - cz) < 3200;
      l.model.visible = near;
      if (!near) continue;
      const a = l.heading ?? Math.atan2(q.y - p.y, q.x - p.x);
      const speed = Math.hypot(q.x - p.x, q.y - p.y) / 0.2;
      // Under the flight plane: the traffic passes below the pilot and the moored ships, never through them.
      const hover = l.kind === "freighter" ? -58 : l.kind === "shuttle" ? -34 : -46;
      l.model.position.set(p.x, hover + Math.sin(time + p.x) * 2, p.y);
      l.model.rotation.y = -a;
      for (const f of l.flames) {
        const r = f.userData.r as number;
        const thr = Math.min(1, speed / 140);
        f.scale.set(r * (1.2 + thr * 5) * (0.85 + Math.random() * 0.3), 1, r * 1.6);
      }
    }
  }
}
