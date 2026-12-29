import {
  AdditiveBlending,
  Color,
  Group,
  type Material,
  Mesh,
  type Object3D,
  Sprite,
  SpriteMaterial,
  type Texture,
  type Vector3,
} from "three";
import { Kit, type MatKey, type ShipMaterials, sym } from "./kit.ts";
import { coverFade } from "./cover.ts";

/** What the cities share: their scale, beams and lamps, the spire that rises over the ship, the friendly traffic. */

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** City units: the city is drawn with the ship kit at 16 u per unit, so that hull textures cover it. */
export const U = 16;
/** Heights are squashed: the city spreads twice as wide as it rises, so it never towers over the camera. */
export const SQUASH = 0.55;
export function light(glow: Texture, color: number, size: number): Sprite {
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

/** A straight beam between two points, `w` wide, `h` thick. */
export function beam(
  k: Kit,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  z: number,
  h: number,
  mat: MatKey,
) {
  const part = new Kit();
  part.box(0, Math.hypot(x1 - x0, y1 - y0), 0, w, 0, h, mat);
  k.place(part, x0, y0, Math.atan2(y1 - y0, x1 - x0), z);
}

/** A tower rising unsquashed above the flight plane, toward the camera; its materials fade over the ship. */
export interface Spire {
  group: Group;
  mats: Material[];
  crown: SpriteMaterial;
  at: { x: number; y: number };
}

/** Distinct materials of a spire. */
export function spireMats(body: Object3D): Material[] {
  const list = new Set<Material>();
  body.traverse((c) => {
    if (c instanceof Mesh) list.add(c.material as Material);
  });
  return [...list];
}

/** A spire rises toward the camera: it turns see-through while the ship, at (px, pz), flies under it. */
export function fadeSpire(sp: Spire, cam: Vector3, px: number, pz: number): number {
  const o = Math.min(
    coverFade(cam, sp.at.x, sp.at.y, 60, 150, px, pz, 0.03),
    coverFade(cam, sp.at.x, sp.at.y, 150, 90, px, pz, 0.03),
    coverFade(cam, sp.at.x, sp.at.y, 200, 30, px, pz, 0.03),
  );
  const see = o < 0.99;
  sp.crown.opacity = o * o;
  for (const m of sp.mats) {
    if (m.transparent !== see) {
      m.transparent = see;
      m.needsUpdate = true;
    }
    m.opacity = o;
  }
  return o;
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
export const shuttle =
  (ax: number, ay: number, bx: number, by: number, period: number, phase: number) => (t: number) => {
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

/** A ship of the traffic: its hull, where it is at time t, a fixed heading if it never turns. */
export type Route = [Hull, (t: number) => { x: number; y: number }, number?];

/** Friendly traffic of a city, on fixed routes. */
export class Traffic {
  readonly group = new Group();
  private lanes: Lane[] = [];

  constructor(routes: readonly Route[], mats: ShipMaterials, flame: Material) {
    for (const [kind, at, heading] of routes) {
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
