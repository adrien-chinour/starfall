import {
  AdditiveBlending,
  BoxGeometry,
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
import { KAPPA, LUMEN } from "../data/quest.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2, type ShipMaterials } from "./kit.ts";
import { hullTextures } from "./textures.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** City units: the city is drawn with the ship kit at 16 u per unit, so that hull textures cover it. */
const U = 16;
/** Heights are squashed: the city spreads twice as wide as it rises, so it never towers over the camera. */
const SQUASH = 0.55;
/** Radius of the outer dock ring, where the docking arms end. */
export const CITY_RING = 53 * U;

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
  const kind = Math.floor(r() * 4);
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
    k.ball(x, y, z + hh + 0.32, 0.26, lit, 0.5);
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
  group.position.set(LUMEN.x, DECK_TOP, LUMEN.y);
  const list: Material[] = [];
  body.traverse((c) => {
    if (c instanceof Mesh && !list.includes(c.material as Material)) list.push(c.material as Material);
  });
  return { group, mats: list, crown: crown.material, at: LUMEN };
}

/**
 * Cité Lumen: a free trade city. A central spire of stacked decks, a market platform of towers, a rotating
 * habitat ring, eight docking arms on an outer ring, sails of solar glass.
 */
export function buildCity(glow: Texture, flameTex: Texture): City {
  const mats = lumenMats(301, true);
  const flame = flameMaterial(flameTex, 0x5ff2d6);
  const g = new Group();
  const k = new Kit();
  // Foot of the spire, under the market deck; the spire itself is built apart, unsquashed (buildSpire).
  k.post(0, 0, -14, 10, 15, "dark", 24, 13);
  // Market platform: an octagon of towers.
  const oct: P2[] = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * TAU) * 24, Math.sin((i / 8) * TAU) * 24]);
  k.slab(oct, -9, 2.4, "dark", 0.6);
  const rng = mulberry32(17);
  const style = mulberry32(91);
  for (let i = 0; i < 40; i++) {
    const a = rng() * TAU;
    const d = 15 + rng() * 8;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const w = 1.6 + rng() * 2.2;
    const h = 2 + rng() * 9;
    rng();
    rng();
    tower(k, x, y, w, h, style);
  }
  // Docking arms out to the outer ring.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    k.slab(
      rotate(
        [
          [24, -1.4],
          [52, -1],
          [52, 1],
          [24, 1.4],
        ],
        a,
      ),
      -8,
      1.6,
      "metal",
      0.3,
    );
    const [x, y] = rotate([[53, 0]], a)[0];
    k.post(x, y, -9, 3.4, 3.2, "hull", 12, 2.6);
    k.post(x, y, -5.6, 0.6, 3.6, "accent", 12);
  }
  // The berth, south: a long jetty with guide lights.
  k.box(-2, 2, 0, 4, -8.5, 1.4, "dark");
  for (const s of [-1, 1]) k.box(24, 30, s * 3.4, 1.2, -8, 1.4, "hull");
  const body = k.build(mats, flame, U);
  body.rotation.y = Math.PI / 2;
  g.add(body);

  // Habitat ring, turning slowly, with windows.
  const ring = new Group();
  const tube = new TorusGeometry(31 * U, 2.6 * U, 14, 96);
  tube.rotateX(Math.PI / 2);
  ring.add(new Mesh(tube, mats.hull));
  const ribs: BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r = new BoxGeometry(2.4 * U, 6.4 * U, 7 * U);
    r.rotateY(-a);
    r.translate(Math.cos(a) * 31 * U, 0, Math.sin(a) * 31 * U);
    ribs.push(r);
  }
  ring.add(new Mesh(mergeGeometries(ribs, false), mats.dark));
  for (const y of [-1, 1]) {
    const lights = new TorusGeometry(31 * U, 0.22 * U, 6, 128);
    lights.rotateX(Math.PI / 2);
    lights.translate(0, y * 2.1 * U, 0);
    ring.add(new Mesh(lights, y > 0 ? mats.glow : mats.hot));
  }
  const spokes: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const s = new BoxGeometry(62 * U, 0.8 * U, 1 * U);
    s.rotateY((i / 4) * Math.PI);
    spokes.push(s);
  }
  ring.add(new Mesh(mergeGeometries(spokes, false), mats.metal));
  ring.position.y = -2 * U;
  g.add(ring);

  // Outer dock ring: a thin lit hoop.
  const outer = new Group();
  const hoop = new TorusGeometry(53 * U, 0.7 * U, 8, 160);
  hoop.rotateX(Math.PI / 2);
  outer.add(new Mesh(hoop, mats.dark));
  const hoopLights = new TorusGeometry(53 * U, 0.16 * U, 4, 160);
  hoopLights.rotateX(Math.PI / 2);
  hoopLights.translate(0, 0.7 * U, 0);
  outer.add(new Mesh(hoopLights, mats.glow));
  outer.position.y = -6 * U;
  g.add(outer);

  // Solar sails.
  const sail = new Kit();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    sail.slab(
      rotate(
        [
          [57, -5],
          [72, -8],
          [75, 0],
          [72, 8],
          [57, 5],
        ],
        a,
      ),
      -14,
      0.6,
      "glass",
      0.2,
    );
    sail.slab(
      rotate(
        [
          [53, -0.6],
          [75, -0.6],
          [75, 0.6],
          [53, 0.6],
        ],
        a,
      ),
      -13.6,
      0.8,
      "metal",
      0.1,
    );
  }
  g.add(sail.build(mats, flame, U));

  const lights: Sprite[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    const l = light(glow, i % 2 ? 0x5ff2d6 : 0xffd27a, 70);
    l.position.set(Math.cos(a) * 53 * U, -2 * U, Math.sin(a) * 53 * U);
    g.add(l);
    lights.push(l);
  }
  // Approach corridor: two lines of beacons leading north to the berth's jetty.
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1]) {
      const l = light(glow, 0xffd27a, 26);
      l.position.set(s * 4.5 * U, -7 * U, (31 + i * 5) * U);
      g.add(l);
      lights.push(l);
    }
  // Sprites keep their round shape under the squashed group.
  for (const l of lights) l.scale.y /= SQUASH;
  g.scale.y = SQUASH;
  g.position.set(LUMEN.x, -12 * 8, LUMEN.y);
  return { group: g, rings: [ring, outer], lights, spire: buildSpire(glow, flame) };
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
  (r: number, speed: number, phase: number, ry = r) =>
  (t: number) => ({
    x: LUMEN.x + Math.cos(t * speed + phase) * r,
    y: LUMEN.y + Math.sin(t * speed + phase) * ry,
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
    const R = CITY_RING;
    const specs: [Hull, (t: number) => { x: number; y: number }, number?][] = [
      ["freighter", shuttle(out(2.6, R + 80).x, out(2.6, R + 80).y, kappa.x, kappa.y, 150, 0)],
      ["freighter", shuttle(out(2.2, R + 80).x, out(2.2, R + 80).y, kappa.x - 200, kappa.y + 400, 170, 0.45)],
      ["freighter", lane(-0.4, R + 80, 3400, 120, 0.2)],
      ["freighter", lane(0.9, R + 80, 3200, 140, 0.7)],
      ["freighter", lane(-1.6, R + 80, 3000, 160, 0.35)],
      ["freighter", lane(3.6, R + 80, 3300, 130, 0.85)],
      // Inner traffic between the spire, the market and the habitat ring.
      ["shuttle", orbit(620, 0.11, 0)],
      ["shuttle", orbit(700, -0.09, 2.2)],
      ["shuttle", orbit(560, 0.13, 4.1)],
      ["shuttle", orbit(380, -0.16, 1.3)],
      // Outer traffic along the dock ring.
      ["shuttle", orbit(R + 150, 0.07, 0.4)],
      ["shuttle", orbit(R + 210, -0.06, 2.9)],
      ["shuttle", orbit(R + 130, 0.08, 4.6)],
      ["shuttle", orbit(R + 260, -0.05, 5.6)],
      ["shuttle", shuttle(LUMEN.x, LUMEN.y + 480, LUMEN.x - 300, LUMEN.y + 2000, 60, 0.6)],
      ["patrol", orbit(R + 520, 0.12, 1, R + 300)],
      ["patrol", orbit(R + 520, 0.12, 1.12, R + 300)],
      ["patrol", orbit(R + 440, -0.1, 3.5, R + 640)],
      ["patrol", orbit(R + 440, -0.1, 3.62, R + 640)],
      ["patrol", orbit(R + 700, 0.08, 5.2)],
    ];
    // Each docking arm: a shuttle coming and going. The ships moored at the tips are the showroom's
    // (render/showroom.ts, data/showcase.ts): the pilot's own classes.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      specs.push(["shuttle", lane(a + 0.12, R + 40, R + 900 + (i % 3) * 250, 50 + i * 7, i * 0.13)]);
    }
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
      const hover = l.kind === "freighter" ? 14 : l.kind === "shuttle" ? 22 : 30;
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
