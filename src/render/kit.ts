import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TEX_SPAN } from "./textures.ts";

export type P2 = readonly [number, number];
export type MatKey = "hull" | "dark" | "accent" | "metal" | "glass" | "glow" | "hot" | "red" | "green";

/** Full outline from the +y half (nose to tail); points on the axis are not doubled. */
export const sym = (half: readonly P2[]): P2[] => [
  ...half,
  ...half
    .filter((p) => p[1] !== 0)
    .reverse()
    .map(([x, y]) => [x, -y] as P2),
];
export const mirrorY = (pts: readonly P2[]): P2[] => pts.map(([x, y]) => [x, -y] as P2).reverse();
export const rotate = (pts: readonly P2[], a: number): P2[] =>
  pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as P2);

export interface ShipMaterials extends Record<MatKey, Material> {}

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

export function shipMaterials(o: {
  map: Texture;
  emissive: Texture;
  accent: number;
  glow: number;
  hot: number;
  glass: number;
  tint?: number;
  /** Multiplies the emissive texture: white keeps its colours, (4, 0.7, 0.12) turns cyan lines gold. */
  lines?: Color;
}): ShipMaterials {
  const base = {
    map: o.map,
    emissiveMap: o.emissive,
    emissive: o.lines ?? new Color(0xffffff),
    emissiveIntensity: 1.7,
  };
  return {
    hull: new MeshStandardMaterial({ ...base, color: o.tint ?? 0xffffff, metalness: 0.55, roughness: 0.72 }),
    dark: new MeshStandardMaterial({ ...base, color: 0x5a636f, metalness: 0.7, roughness: 0.66 }),
    accent: new MeshStandardMaterial({ ...base, color: o.accent, metalness: 0.5, roughness: 0.68 }),
    metal: new MeshStandardMaterial({ color: 0x2b3139, metalness: 0.9, roughness: 0.28 }),
    glass: new MeshStandardMaterial({
      color: 0x050c14,
      metalness: 1,
      roughness: 0.06,
      emissive: new Color(o.glass),
      emissiveIntensity: 0.55,
    }),
    glow: new MeshBasicMaterial({ color: hdr(o.glow, 2.6), toneMapped: false }),
    hot: new MeshBasicMaterial({ color: hdr(o.hot, 3.2), toneMapped: false }),
    red: new MeshBasicMaterial({ color: hdr(0xff2a2a, 3.2), toneMapped: false }),
    green: new MeshBasicMaterial({ color: hdr(0x3dff7a, 3.2), toneMapped: false }),
  };
}

/** Accumulates ship parts in ship units (length 100, nose +x, y = world z) and merges them per material. */
export class Kit {
  private parts = new Map<MatKey, BufferGeometry[]>();
  readonly flames: { x: number; y: number; z: number; r: number }[] = [];

  private add(mat: MatKey, g: BufferGeometry): void {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.clearGroups();
    const pos = geo.getAttribute("position");
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + TEX_SPAN) / (2 * TEX_SPAN), 1 - (pos.getZ(i) + TEX_SPAN) / (2 * TEX_SPAN));
    }
    const list = this.parts.get(mat) ?? [];
    list.push(geo);
    this.parts.set(mat, list);
  }

  /** Extruded plate: outline in ship units, from height z0, thickness h, bevelled edges. */
  slab(pts: readonly P2[], z0: number, h: number, mat: MatKey, bevel = 0.8): this {
    const shape = new Shape(pts.map(([x, y]) => new Vector2(x, -y)));
    const bt = bevel * 0.7;
    const g = new ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: bevel > 0,
      bevelThickness: bt,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 4,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, z0 + bt, 0);
    this.add(mat, g);
    return this;
  }

  pair(pts: readonly P2[], z0: number, h: number, mat: MatKey, bevel = 0.8): this {
    return this.slab(pts, z0, h, mat, bevel).slab(mirrorY(pts), z0, h, mat, bevel);
  }

  box(x0: number, x1: number, y: number, w: number, z0: number, h: number, mat: MatKey): this {
    const g = new BoxGeometry(x1 - x0, h, w);
    g.translate((x0 + x1) / 2, z0 + h / 2, y);
    this.add(mat, g);
    return this;
  }

  /** Cylinder along x (barrels, nacelles). */
  tube(x0: number, x1: number, y: number, z: number, r: number, mat: MatKey, seg = 12, r1 = r): this {
    const g = new CylinderGeometry(r1, r, x1 - x0, seg);
    g.rotateZ(-Math.PI / 2);
    g.translate((x0 + x1) / 2, z, y);
    this.add(mat, g);
    return this;
  }

  /** Vertical cylinder (hubs, turret rings). */
  post(x: number, y: number, z0: number, h: number, r: number, mat: MatKey, seg = 16, rTop = r): this {
    const g = new CylinderGeometry(rTop, r, h, seg);
    g.translate(x, z0 + h / 2, y);
    this.add(mat, g);
    return this;
  }

  ball(x: number, y: number, z: number, r: number, mat: MatKey, sy = 1): this {
    // Lamps of a few pixels do not need a round sphere.
    const g = r < 0.5 ? new SphereGeometry(r, 6, 4) : new SphereGeometry(r, 14, 10);
    g.scale(1, sy, 1);
    g.translate(x, z, y);
    this.add(mat, g);
    return this;
  }

  /** Horizontal torus around a vertical axis (bands, halos). */
  ring(x: number, y: number, z: number, R: number, r: number, mat: MatKey, seg = 40): this {
    const g = new TorusGeometry(R, r, r < 0.2 ? 4 : 10, seg);
    g.rotateX(Math.PI / 2);
    g.translate(x, z, y);
    this.add(mat, g);
    return this;
  }

  /** Engine: nacelle, nozzle ring, hot disc, and a flame anchor. */
  engine(x0: number, x1: number, y: number, z: number, r: number): this {
    this.tube(x0 + 2, x1, y, z, r, "dark", 14);
    this.tube(x0, x0 + 2.4, y, z, r * 1.12, "metal", 14, r * 0.95);
    this.tube(x0 - 0.5, x0, y, z, r * 0.78, "hot", 14);
    this.flames.push({ x: x0 - 0.5, y, z, r });
    return this;
  }

  /** Adds the parts of another kit, turned by `a` (rad, x toward y) and moved: a district, a wreck, a crane. */
  place(other: Kit, x: number, y: number, a = 0, z = 0): this {
    for (const [mat, list] of other.parts) {
      const to = this.parts.get(mat) ?? [];
      for (const g of list) to.push(g.clone().rotateY(-a).translate(x, z, y));
      this.parts.set(mat, to);
    }
    return this;
  }

  /** All parts merged in one geometry, whatever their material (instanced props). */
  merged(): BufferGeometry {
    const all: BufferGeometry[] = [];
    for (const list of this.parts.values()) all.push(...list);
    const g = mergeGeometries(all, false);
    if (!g) throw new Error("empty kit");
    return g;
  }

  build(mats: ShipMaterials, flameMat: Material, scale: number): Group {
    const g = new Group();
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new Mesh(merged, mats[key]);
      g.add(m);
    }
    const plane = new PlaneGeometry(1, 1);
    plane.rotateX(-Math.PI / 2);
    plane.translate(-0.5, 0, 0);
    for (const f of this.flames) {
      const m = new Mesh(plane, flameMat);
      m.position.set(f.x, f.z, f.y);
      m.userData.r = f.r;
      m.name = "flame";
      m.renderOrder = 2;
      g.add(m);
    }
    g.scale.setScalar(scale);
    return g;
  }
}

export const flameMaterial = (tex: Texture, color: number): MeshBasicMaterial =>
  new MeshBasicMaterial({
    map: tex,
    color: hdr(color, 2.2),
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
