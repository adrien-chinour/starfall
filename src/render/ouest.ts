import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { CARRIERES } from "../data/quest.ts";
import { CRUISERS, cruiserHalf, REGIONS } from "../data/regions.ts";
import type { Rock } from "../game/world.ts";
import { crystalGeometry } from "./abyss.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2, type ShipMaterials } from "./kit.ts";
import { rockGeometry } from "./scenery.ts";
import { hullTextures } from "./textures.ts";

/**
 * Regions of the west: the Quarries' trading post and rich veins, the dead jump relays, and the cruisers of the
 * Graveyard, broken in two.
 */

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

function light(glow: Texture, color: number, size: number, k = 3): Sprite {
  const s = new Sprite(
    new SpriteMaterial({
      map: glow,
      color: hdr(color, k),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

const rect = (x0: number, x1: number, w: number): P2[] => [
  [x0, -w],
  [x1, -w],
  [x1, w],
  [x0, w],
];

export interface TradingPost {
  group: Group;
  drills: Object3D[];
  lights: Sprite[];
}

/**
 * Comptoir des Carrières: a mining post bolted onto a hollowed asteroid. Drill arms bite the rock to the north, silos
 * and a conveyor stand in the middle, the dock is to the south.
 */
export function buildTradingPost(glow: Texture, flameTex: Texture): TradingPost {
  const mats = shipMaterials({
    ...hullTextures("outpost", 611),
    accent: 0x9a5a14,
    glow: 0xffb74d,
    hot: 0xffe0a0,
    glass: 0x7a4a14,
  });
  const flame = flameMaterial(flameTex, 0xffb74d);
  const g = new Group();
  const rockMat = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.05,
    flatShading: true,
    color: 0x8f7a68,
  });
  for (const [seed, x, z, s, turn] of [
    [141, -20, -150, 112, 0.4],
    [158, 150, -92, 66, 1.9],
    [175, -158, -70, 60, 3.1],
  ] as const) {
    const m = new Mesh(rockGeometry(seed), rockMat);
    m.position.set(x, -46, z);
    m.rotation.y = turn;
    m.scale.setScalar(s);
    g.add(m);
  }
  const k = new Kit();
  // Deck and its girders into the rock.
  k.slab(
    [
      [-34, -22],
      [22, -28],
      [40, -10],
      [36, 20],
      [10, 30],
      [-30, 24],
      [-42, 4],
    ],
    -8,
    5,
    "dark",
    0.8,
  );
  k.slab(rect(-26, 22, 14), -3, 5, "hull", 0.6);
  for (const [x, y, a] of [
    [-30, -14, -2.2],
    [2, -24, -1.6],
    [30, -14, -0.7],
  ] as const) {
    const arm = new Kit();
    arm.slab(rect(0, 26, 2.2), -5, 3, "metal", 0.3);
    arm.box(8, 12, 0, 6, -2, 3, "accent");
    k.place(arm, x, y, a);
  }
  // Ore silos, their caps glowing with what they hold.
  for (const [x, y, r, h] of [
    [-20, -6, 6, 16],
    [-7, -9, 5, 12],
    [-19, 8, 4.5, 10],
  ] as const) {
    k.post(x, y, 0, h, r, "hull", 14);
    k.ring(x, y, h * 0.6, r + 0.4, 0.5, "accent", 24);
    k.post(x, y, h, 2, r * 0.7, "glow", 14, r * 0.4);
  }
  // Conveyor from the crusher to the dock, with ore on it.
  k.slab(rect(6, 34, 4), 2, 3, "accent", 0.4);
  k.box(8, 32, 0, 4.4, 5.4, 0.6, "dark");
  for (let i = 0; i < 6; i++) k.ball(10 + i * 4, (i % 2) - 0.5, 6.6, 1.3, i % 3 ? "metal" : "hot");
  k.post(8, 14, 0, 9, 5, "dark", 6, 7);
  // Control tower.
  k.post(24, -14, 0, 14, 4, "hull", 8, 3);
  k.post(24, -14, 14, 4, 6, "glass", 8, 5);
  k.ball(24, -14, 20, 1.4, "glow");
  // Containers waiting for a freighter.
  for (let i = 0; i < 5; i++)
    k.box(-34 + i * 9, -27 + i * 9, 20 + (i % 2) * 2, 5, -2, 4 + (i % 3), i % 2 ? "accent" : "hull");
  // South dock: two jetties around the berth.
  for (const s of [-1, 1]) {
    k.place(new Kit().slab(rect(0, 44, 1.8), -8, 2.5, "metal", 0.3), s * 13, 24, Math.PI / 2);
    for (let i = 0; i < 4; i++) k.ball(s * 13, 34 + i * 10, -4, 1, "glow");
  }
  g.add(k.build(mats, flame, 2));
  const drills: Object3D[] = [];
  for (const [x, z, a] of [
    [-94, -74, -2.2],
    [2, -102, -1.6],
    [98, -74, -0.7],
  ] as const) {
    const pivot = new Group();
    const cone = new CylinderGeometry(3, 15, 34, 9);
    cone.rotateZ(-Math.PI / 2);
    const bit = new Mesh(cone, mats.metal);
    pivot.add(bit);
    const collar = new Mesh(new CylinderGeometry(17, 17, 7, 9), mats.accent);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = -20;
    pivot.add(collar);
    const holder = new Group();
    holder.add(pivot);
    holder.position.set(x, 10, z);
    holder.rotation.y = -a;
    g.add(holder);
    drills.push(pivot);
  }
  const lights: Sprite[] = [];
  for (const [x, y, z, c, size] of [
    [48, 44, -28, 0xffb74d, 22],
    [-94, 22, -74, 0xff8a3a, 26],
    [2, 22, -102, 0xff8a3a, 26],
    [98, 22, -74, 0xff8a3a, 26],
    [-26, -4, 136, 0xffd27a, 22],
    [26, -4, 136, 0xffd27a, 22],
  ] as const) {
    const l = light(glow, c, size);
    l.position.set(x, y, z);
    g.add(l);
    lights.push(l);
  }
  g.position.set(CARRIERES.x, -36, CARRIERES.y);
  return { group: g, drills, lights };
}

export interface WestRelay {
  group: Group;
  ring: Object3D;
  /** Shown once the relay is back on, and while it wakes. */
  lit: Object3D[];
  dim: Sprite;
}

/** A jump relay of the old network: three arcs of a broken ring around a mast. Dark until reactivated. */
export function buildWestRelays(glow: Texture, flameTex: Texture): WestRelay[] {
  const mats = shipMaterials({
    ...hullTextures("outpost", 631),
    accent: 0x2a4a5a,
    glow: 0x4fc3f7,
    hot: 0xd0f4ff,
    glass: 0x1a4a6a,
  });
  const flame = flameMaterial(flameTex, 0x4fc3f7);
  return REGIONS.map((region) => {
    const g = new Group();
    const mast = new Kit();
    mast.post(0, 0, -10, 12, 13, "dark", 6, 9);
    mast.post(0, 0, 2, 9, 6, "hull", 6, 4);
    mast.post(0, 0, 11, 22, 1.4, "metal", 6, 0.6);
    for (let i = 0; i < 3; i++) mast.slab(rotate(rect(8, 30, 1.6), (i / 3) * TAU), -5, 2.4, "metal", 0.3);
    g.add(mast.build(mats, flame, 2));
    const ring = new Group();
    const arcs = new Kit();
    const strips = new Kit();
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * TAU + 0.18;
      const span = i === 2 ? 1.1 : 1.72;
      const arc = (r0: number, r1: number): P2[] => {
        const n = 14;
        const at = (r: number, j: number): P2 => {
          const a = a0 + (span * j) / n;
          return [Math.cos(a) * r, Math.sin(a) * r];
        };
        return [
          ...Array.from({ length: n + 1 }, (_, j) => at(r1, j)),
          ...Array.from({ length: n + 1 }, (_, j) => at(r0, n - j)),
        ];
      };
      arcs.slab(arc(30, 39), -6, 5, i === 1 ? "accent" : "hull", 0.6);
      arcs.slab(arc(32, 34), -1, 3, "metal", 0.3);
      strips.slab(arc(35.6, 36.8), -0.4, 0.8, "glow", 0);
    }
    ring.add(arcs.build(mats, flame, 2));
    const strip = strips.build(mats, flame, 2);
    ring.add(strip);
    g.add(ring);
    const lamp = light(glow, 0x7fd8ff, 110);
    lamp.position.y = 62;
    const halo = light(glow, 0x4fc3f7, 260, 0.7);
    halo.position.y = 4;
    g.add(lamp, halo);
    const dim = light(glow, 0xff5a3a, 26, 2);
    dim.position.y = 66;
    g.add(dim);
    g.position.set(region.relay.x, -26, region.relay.y);
    return { group: g, ring, lit: [strip, lamp, halo], dim };
  });
}

const wreckMats = (seed: number): ShipMaterials =>
  shipMaterials({
    ...hullTextures("wreck", seed, (c) => {
      c.fillStyle = "rgba(10,8,6,.55)";
      for (let i = 0; i < 9; i++) c.fillRect(-46 + i * 11, (i % 3) * 7 - 9, 5, 4);
    }),
    accent: 0x3a4a64,
    glow: 0x6dffb0,
    hot: 0xff5a2a,
    glass: 0x141c2a,
  });

/** Torn ribs and hanging plates on the broken face, at x = `x`, opening toward `dir`. */
function tear(k: Kit, x: number, dir: 1 | -1, seed: number): void {
  const rng = mulberry32(seed);
  for (let i = 0; i < 7; i++) {
    const y = -12 + i * 4;
    const l = 3 + rng() * 7;
    k.box(dir > 0 ? x : x - l, dir > 0 ? x + l : x, y, 0.9, -5 + rng() * 9, 1.4, "metal");
  }
  for (let i = 0; i < 4; i++) {
    const p = new Kit().slab(
      [
        [-3, -2],
        [2, -3],
        [4, 1],
        [-1, 3],
      ],
      0,
      0.8,
      "dark",
      0.2,
    );
    k.place(p, x + dir * (6 + rng() * 8), -12 + rng() * 24, rng() * TAU, -3 + rng() * 8);
  }
}

/** A slim cruiser as it was built, both halves joined: the Vigilant's double in the Mirror. */
export function buildWholeCruiser(flameTex: Texture, scale: number): Group {
  const whole = new Kit().place(sternKit(false, false), -50, 0).place(bowKit(false, false), 50, 0);
  // The frames the Fall broke.
  whole.slab(rect(-22, 20, 15.5), -7.2, 9.4, "dark", 0.6).slab(rect(-16, 14, 12), 1.8, 7, "hull", 0.6);
  return whole.build(wreckMats(652), flameMaterial(flameTex, 0xff7832), scale);
}

/** Front half: the break at x = -52, the prow at +52. */
function bowKit(heavy: boolean, broken = true): Kit {
  const k = new Kit();
  const prow: P2[] = heavy
    ? [
        [54, 5],
        [44, 12],
        [10, 16],
        [-40, 15],
        [-52, 11],
        [-47, 6],
        [-52, 0],
      ]
    : [
        [58, 0],
        [40, 7],
        [22, 14],
        [-34, 16],
        [-46, 13],
        [-52, 7],
        [-46, 0],
      ];
  k.slab(sym(prow), -7, 9, "dark", 1);
  k.slab(sym(prow.map(([x, y]) => [x * 0.92 - 1, y * 0.78] as P2)), 2, 6, "hull", 0.9);
  k.slab(rect(-40, 26, 4.5), 8, 4, "accent", 0.6);
  // Broadside casemates.
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      k.box(-32 + i * 13, -24 + i * 13, s * 13, 5, 1, 4, "hull");
      k.box(-29 + i * 13, -27 + i * 13, s * 17, 5, 2.4, 1.4, "metal");
    }
  // A gun turret, silent since the Fall, and the spinal guns.
  k.post(8, 0, 12, 4, 5, "hull", 10, 4);
  k.tube(10, 24, -1.8, 14.4, 0.9, "metal", 8).tube(10, 22, 1.8, 14, 0.9, "metal", 8);
  if (heavy) for (const y of [-3, 3]) k.tube(40, 66, y, 2, 1.8, "metal", 10);
  else k.tube(44, 70, 0, 1, 1.6, "metal", 10);
  if (broken) tear(k, -50, -1, heavy ? 71 : 72);
  return k;
}

/** Rear half: the engines at x = -52, the break at +52. */
function sternKit(heavy: boolean, broken = true): Kit {
  const k = new Kit();
  const body: P2[] = [
    [52, 0],
    [47, 8],
    [52, 13],
    [30, 16],
    [-20, 16],
    [-44, heavy ? 20 : 13],
    [-50, heavy ? 18 : 9],
    [-50, 0],
  ];
  k.slab(sym(body), -7, 9, "dark", 1);
  k.slab(sym(body.map(([x, y]) => [x * 0.9, y * 0.76] as P2)), 2, 7, "hull", 0.9);
  // Command tower, windows dark, its mast snapped.
  k.slab(
    sym([
      [8, 0],
      [4, 6],
      [-18, 8],
      [-24, 0],
    ]),
    9,
    6,
    "hull",
    0.7,
  );
  k.slab(
    sym([
      [4, 0],
      [0, 4],
      [-14, 5],
      [-18, 0],
    ]),
    15,
    5,
    "accent",
    0.6,
  );
  k.box(2.4, 4.4, 0, 6, 16.5, 1.6, "glass");
  k.post(-12, 2, 20, 8, 0.7, "metal", 6, 0.4);
  for (const y of heavy ? [-14, -5, 5, 14] : [-8, 0, 8]) {
    k.tube(-62, -46, y, 0, 4.2, "dark", 12, 3.4);
    k.ring(-62, y, 0, 3.6, 0.6, "metal", 16);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(14 + i * 9, 20 + i * 9, s * 9, 7, 9, 2.2, "metal");
  k.ball(-34, 9, 9, 1.1, "hot");
  if (broken) tear(k, 50, 1, heavy ? 73 : 74);
  return k;
}

export interface Graveyard {
  group: Group;
  halves: { group: Group; x: number; y: number }[];
  /** Red embers in the breaks. */
  embers: Sprite[];
  /** Gold light over the wreck of the week. */
  mark: Sprite;
}

export function buildGraveyard(glow: Texture, flameTex: Texture): Graveyard {
  const flame = flameMaterial(flameTex, 0xff7832);
  // Two models of cruiser: a slim one, and a heavy one with twin spinal guns.
  const models = [false, true].map((heavy) => {
    const mats = wreckMats(heavy ? 651 : 652);
    return { bow: bowKit(heavy).build(mats, flame, 4), stern: sternKit(heavy).build(mats, flame, 4) };
  });
  const group = new Group();
  const halves: Graveyard["halves"] = [];
  const embers: Sprite[] = [];
  CRUISERS.forEach((c, i) => {
    for (const side of [1, -1] as const) {
      const h = cruiserHalf(c, side);
      const m = models[i % 2];
      const g = new Group();
      g.add((side === 1 ? m.bow : m.stern).clone());
      // Each half lists its own way: nothing here floats straight.
      const roll = new Group();
      roll.add(g);
      g.rotation.x = side * (0.1 + (i % 3) * 0.06);
      g.rotation.z = (i % 2 ? 1 : -1) * 0.04;
      roll.rotation.y = -h.a;
      roll.position.set(h.x, -12, h.y);
      group.add(roll);
      const e = light(glow, 0xff5a2a, 34);
      e.position.set(h.x - Math.cos(h.a) * side * 200, 6, h.y - Math.sin(h.a) * side * 200);
      group.add(e);
      embers.push(e);
      halves.push({ group: roll, x: h.x, y: h.y });
      // A green lamp over the cargo bay the beam can empty.
      const bay = light(glow, 0x6dffb0, 30);
      bay.position.set(0, 60, 0);
      const d = -50 * side;
      bay.position.set(h.x + Math.cos(h.a) * d, 52, h.y + Math.sin(h.a) * d);
      group.add(bay);
    }
  });
  const mark = light(glow, 0xffc04a, 90, 1.6);
  mark.visible = false;
  group.add(mark);
  return { group, halves, embers, mark };
}

/** Animates the Graveyard: only the halves near the camera are drawn. */
export function updateGraveyard(g: Graveyard, time: number, cx: number, cz: number, weekly: number | null): void {
  g.group.visible = Math.hypot(cx - REGIONS[1].at.x, cz - REGIONS[1].at.y) < REGIONS[1].radius + 2500;
  if (!g.group.visible) return;
  for (const h of g.halves) h.group.visible = Math.hypot(h.x - cx, h.y - cz) < 2600;
  g.embers.forEach((e, i) => {
    e.visible = Math.sin(time * (1.1 + (i % 5) * 0.3) + i * 1.9) > 0.1;
  });
  g.mark.visible = weekly !== null;
  if (weekly === null) return;
  const { at } = CRUISERS[weekly];
  g.mark.position.set(at.x, 40, at.y);
  g.mark.scale.setScalar(90 + 20 * Math.sin(time * 2));
}

/** Gold crystals growing on the Quarries' veins; a mined vein loses them until its ore comes back. */
export class Veins {
  readonly mesh: InstancedMesh;
  private readonly list: { rock: Rock; index: number }[];
  private readonly e = new Object3D();

  constructor(rocks: readonly Rock[]) {
    this.list = rocks.flatMap((rock, index) => (rock.kind === "vein" ? [{ rock, index }] : []));
    this.mesh = new InstancedMesh(
      crystalGeometry(977),
      new MeshStandardMaterial({
        color: 0xffc040,
        roughness: 0.35,
        metalness: 0.4,
        flatShading: true,
        emissive: new Color(0xff9a1a),
        emissiveIntensity: 1.1,
      }),
      Math.max(1, this.list.length * 3),
    );
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  update(emptied: (i: number) => boolean): void {
    const e = this.e;
    let n = 0;
    for (const { rock: r, index } of this.list) {
      if (emptied(index)) continue;
      for (let i = 0; i < 3; i++) {
        const a = r.rot + (i / 3) * TAU;
        e.position.set(r.x + Math.cos(a) * r.r * 0.42, r.r * 0.12, r.y + Math.sin(a) * r.r * 0.42);
        e.rotation.set(0.5, a * 1.7, 0.7);
        e.scale.setScalar(r.r * (0.5 + 0.12 * i));
        e.updateMatrix();
        this.mesh.setMatrixAt(n++, e.matrix);
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
