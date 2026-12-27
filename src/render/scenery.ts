import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mulberry32 } from "../core/rng.ts";
import type { Rock } from "../game/world.ts";
import { flameMaterial, Kit, shipMaterials, sym, type P2 } from "./kit.ts";
import { crystalGeometry } from "./abyss.ts";
import { makeNoise } from "./noise.ts";
import { hullTextures, nebulaTexture, planetTexture, solarTexture } from "./textures.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** Rocky asteroids: displaced icosahedra, flat shaded, with crevice tint. */
export function rockGeometry(seed: number): BufferGeometry {
  const noise = makeNoise(seed);
  const g = new IcosahedronGeometry(1, 3);
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const v = new Vector3();
  const sx = 0.8 + noise.n3(1, 2, 3) * 0.5;
  const sz = 0.8 + noise.n3(4, 5, 6) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n = noise.fbm3(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6, 4);
    const crater = Math.max(0, noise.n3(v.x * 3 + 9, v.y * 3, v.z * 3) - 0.62) * 1.4;
    const r = 0.72 + n * 0.55 - crater;
    pos.setXYZ(i, v.x * r * sx, v.y * r * 0.62, v.z * r * sz);
    const shade = Math.max(0.08, 0.3 + n * 0.45 - crater * 0.7);
    const warm = noise.n3(v.x * 2 + 30, v.y * 2, v.z * 2);
    colors[i * 3] = shade * (0.5 + warm * 0.12);
    colors[i * 3 + 1] = shade * 0.44;
    colors[i * 3 + 2] = shade * (0.42 - warm * 0.06);
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Crystals of the Abyss: dark glassy obsidian lit from within, matte enough not to flash. */
export function abyssCrystal(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: 0x2a3848,
    roughness: 0.7,
    metalness: 0.2,
    flatShading: true,
    emissive: new Color(0x0a3a46),
    emissiveIntensity: 0.45,
  });
}

/** Hull fragments of the Fall: torn plates and ribs. */
function wreckGeometry(seed: number): BufferGeometry {
  const rng = mulberry32(seed);
  const k = new Kit();
  const plate = (cx: number, cy: number, r: number, z: number) => {
    const n = 6 + Math.floor(rng() * 4);
    const pts: P2[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.55 + rng() * 0.6);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    k.slab(pts, z, 2 + rng() * 3, rng() < 0.5 ? "hull" : "dark", 0.6);
  };
  plate(0, 0, 40, 0);
  plate(rng() * 20 - 10, rng() * 20 - 10, 26, 5);
  for (let i = 0; i < 4; i++) {
    const y = -30 + i * 18 + rng() * 6;
    k.box(-34 + rng() * 10, 26 + rng() * 14, y, 3, 6 + rng() * 2, 2.6, "metal");
  }
  const g = k.merged();
  g.scale(1 / 45, 1 / 45, 1 / 45);
  g.translate(0, -0.15, 0);
  return g;
}

export class RockField {
  readonly group = new Group();
  private meshes: InstancedMesh[] = [];
  /** Mesh of each rock, -1 for those drawn elsewhere (the Vigilant, the Forge, the cruisers). */
  private meshOf: number[] = [];
  private e = new Object3D();
  private white = new Color(1, 1, 1);
  private dim = new Color(0.32, 0.3, 0.3);

  private rocks: Rock[];

  constructor(rocks: Rock[]) {
    this.rocks = rocks;
    const rockMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.12,
      flatShading: true,
    });
    const wt = hullTextures("wreck", 91);
    const wreckMat = new MeshStandardMaterial({
      map: wt.map,
      emissiveMap: wt.emissive,
      emissive: new Color(0xffffff),
      emissiveIntensity: 1.6,
      metalness: 0.6,
      roughness: 0.55,
      color: 0x9aa0a8,
    });
    // Cinders of the ash nebula: dark basalt with a faint ember glow.
    const cinderMat = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.05,
      flatShading: true,
      color: 0x8a7468,
      emissive: new Color(0x3a1206),
      emissiveIntensity: 0.6,
    });
    const geos = [0, 1, 2, 3, 4, 5].map((i) => rockGeometry(100 + i * 17));
    const wgeos = [0, 1, 2].map((i) => wreckGeometry(300 + i * 29));
    const cgeos = [0, 1, 2].map((i) => rockGeometry(500 + i * 23));
    const xgeos = [0, 1, 2].map((i) => crystalGeometry(900 + i * 31));
    const crystalMat = abyssCrystal();
    const counts = new Map<string, number>();
    const key = (r: Rock) =>
      r.kind === "wreck"
        ? `w${r.variant % 3}`
        : r.kind === "cinder"
          ? `c${r.variant % 3}`
          : r.kind === "crystal"
            ? `x${r.variant % 3}`
            : `r${r.variant}`;
    const drawnElsewhere = (r: Rock) => r.kind === "vigilant" || r.kind === "forge" || r.cruiser !== undefined;
    for (const r of rocks) if (!drawnElsewhere(r)) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
    const lookup = new Map<string, number>();
    for (const [k, n] of counts) {
      const wreck = k[0] === "w";
      const cinder = k[0] === "c";
      const crystal = k[0] === "x";
      const idx = Number(k.slice(1));
      const mesh = new InstancedMesh(
        wreck ? wgeos[idx] : cinder ? cgeos[idx] : crystal ? xgeos[idx] : geos[idx],
        wreck ? wreckMat : cinder ? cinderMat : crystal ? crystalMat : rockMat,
        n,
      );
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      if (wreck) for (let i = 0; i < n; i++) mesh.setColorAt(i, this.white);
      mesh.count = 0;
      mesh.frustumCulled = false;
      lookup.set(k, this.meshes.length);
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    this.meshOf = rocks.map((r) => (drawnElsewhere(r) ? -1 : (lookup.get(key(r)) ?? 0)));
    this.update(0, 0, 0, () => false);
  }

  /** Draws the rocks near the camera only; emptied wrecks are darker. */
  update(time: number, cx: number, cz: number, emptied: (i: number) => boolean, reach = 1500): void {
    const e = this.e;
    for (const m of this.meshes) m.count = 0;
    this.rocks.forEach((r, i) => {
      const mi = this.meshOf[i];
      if (mi < 0 || Math.abs(r.x - cx) > reach + r.r || Math.abs(r.y - cz) > reach + r.r) return;
      const mesh = this.meshes[mi];
      const at = mesh.count++;
      e.position.set(r.x, -r.r * 0.25, r.y);
      e.rotation.set(Math.sin(r.tilt) * 0.5, r.rot + r.spin * time, Math.cos(r.tilt) * 0.4);
      e.scale.setScalar(r.r * (r.kind === "wreck" ? 1.15 : 1.05));
      e.updateMatrix();
      mesh.setMatrixAt(at, e.matrix);
      if (mesh.instanceColor) mesh.setColorAt(at, emptied(i) ? this.dim : this.white);
    });
    for (const m of this.meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

function blinker(glowTex: Texture, color: number, size: number): Sprite {
  const s = new Sprite(
    new SpriteMaterial({
      map: glowTex,
      color: hdr(color, 3),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

export interface Station {
  group: Group;
  ring: Object3D;
  beacons: Sprite[];
}

/** Station Origine: hub, rotating habitat ring, docking arms and solar wings. */
export function buildStation(glowTex: Texture, flameTex: Texture): Station {
  const tx = hullTextures("station", 23, undefined, (c) => {
    c.lineWidth = 0.7;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.fillRect(Math.cos(a) * 34 - 0.8, Math.sin(a) * 34 - 0.8, 1.6, 1.6);
    }
    c.beginPath();
    c.arc(0, 0, 18, 0, Math.PI * 2);
    c.stroke();
  });
  const mats = shipMaterials({ ...tx, accent: 0x9a6a2a, glow: 0x4fc3f7, hot: 0xffd27a, glass: 0x2a8acc });
  const g = new Group();
  const k = new Kit();
  k.post(0, 0, -26, 30, 38, "dark", 24, 34);
  k.post(0, 0, 4, 8, 30, "hull", 24, 24);
  k.post(0, 0, 12, 6, 14, "accent", 16, 10);
  k.ball(0, 0, 18, 6, "glow", 0.5);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const arm: P2[] = [
      [30, -5],
      [112, -4],
      [112, 4],
      [30, 5],
    ].map(([x, y]) => [x * c - y * s, x * s + y * c] as P2);
    k.slab(arm, -6, 6, "dark", 0.6);
    k.post(c * 64, s * 64, -12, 16, 9, "hull", 10);
    k.ball(c * 64, s * 64, 5, 3, "glow");
  }
  k.slab(
    sym([
      [60, 0],
      [44, 18],
      [30, 20],
      [30, 0],
    ]),
    -10,
    8,
    "hull",
    1,
  );
  k.box(30, 150, 0, 12, -10, 6, "dark");
  k.box(140, 154, 0, 30, -12, 12, "hull");
  for (let i = 0; i < 5; i++) k.box(60 + i * 18, 66 + i * 18, 0, 13, -3.6, 1, "glow");
  const body = k.build(mats, flameMaterial(flameTex, 0xffd27a), 1);
  g.add(body);
  const ringGeo = new TorusGeometry(120, 9, 12, 72);
  ringGeo.rotateX(Math.PI / 2);
  const ring = new Group();
  ring.add(new Mesh(ringGeo, mats.hull));
  const rib = new BoxGeometry(14, 22, 26);
  const ribs: BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = rib.clone();
    r.rotateY(-a);
    r.translate(Math.cos(a) * 120, 0, Math.sin(a) * 120);
    ribs.push(r);
  }
  ring.add(new Mesh(mergeGeometries(ribs, false), mats.dark));
  const lights = new TorusGeometry(120, 1.2, 6, 72);
  lights.rotateX(Math.PI / 2);
  lights.translate(0, 9.5, 0);
  ring.add(new Mesh(lights, mats.glow));
  const spokes: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new BoxGeometry(84, 4, 4);
    s.translate(78, 0, 0);
    s.rotateY(-a);
    spokes.push(s);
  }
  ring.add(new Mesh(mergeGeometries(spokes, false), mats.metal));
  g.add(ring);
  const solar = new MeshStandardMaterial({
    map: solarTexture(),
    metalness: 0.4,
    roughness: 0.25,
    color: 0xffffff,
    emissive: new Color(0x0a1a3a),
    emissiveIntensity: 0.4,
  });
  for (const s of [-1, 1]) {
    const boom = new Mesh(new BoxGeometry(6, 4, 230), mats.metal);
    boom.position.set(0, -14, s * 190);
    g.add(boom);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const p = new Mesh(new BoxGeometry(64, 1.5, 56), solar);
        p.position.set(side * 38, -14, s * (110 + i * 62));
        g.add(p);
      }
    }
  }
  const beacons: Sprite[] = [];
  for (const [x, z, c] of [
    [0, -300, 0xff3b2a],
    [0, 300, 0x3dff7a],
    [154, 0, 0xffd27a],
    [-128, 0, 0xffd27a],
  ] as const) {
    const b = blinker(glowTex, c, 22);
    b.position.set(x, 6, z === 300 || z === -300 ? z * 0.82 : z);
    g.add(b);
    beacons.push(b);
  }
  g.position.set(0, -46, 0);
  g.rotation.y = -Math.PI / 2;
  return { group: g, ring, beacons };
}

export interface Relay {
  group: Group;
  dish: Object3D;
  status: Sprite;
}

export function buildRelay(glowTex: Texture, flameTex: Texture): Relay {
  const tx = hullTextures("station", 61);
  const mats = shipMaterials({ ...tx, accent: 0x9a6a2a, glow: 0x4fc3f7, hot: 0xffd27a, glass: 0x2a8acc });
  const g = new Group();
  const k = new Kit();
  k.post(0, 0, -10, 16, 22, "dark", 12, 18);
  k.post(0, 0, 6, 4, 14, "hull", 12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    k.slab(
      [
        [20, -3],
        [70, -2],
        [70, 2],
        [20, 3],
      ].map(([x, y]) => [x * c - y * s, x * s + y * c] as P2),
      -4,
      4,
      "dark",
      0.4,
    );
  }
  g.add(k.build(mats, flameMaterial(flameTex, 0xffd27a), 1));
  const ringGeo = new TorusGeometry(56, 5, 10, 48);
  ringGeo.rotateX(Math.PI / 2);
  g.add(new Mesh(ringGeo, mats.hull));
  const solar = new MeshStandardMaterial({ map: solarTexture(), metalness: 0.4, roughness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const p = new Mesh(new BoxGeometry(70, 1.2, 26), solar);
    p.position.set(Math.cos(a) * 110, -4, Math.sin(a) * 110);
    p.rotation.y = -a;
    g.add(p);
  }
  const dish = new Group();
  const bowl = new Mesh(new SphereGeometry(18, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3), mats.hull);
  bowl.material = mats.hull;
  bowl.rotation.x = Math.PI;
  bowl.position.y = 22;
  const mast = new Mesh(new CylinderGeometry(1.2, 1.2, 18, 8), mats.metal);
  mast.position.y = 18;
  dish.add(bowl, mast);
  g.add(dish);
  const status = blinker(glowTex, 0xffffff, 34);
  status.position.y = 30;
  g.add(status);
  g.position.y = -30;
  return { group: g, dish, status };
}

export interface PlanetDef {
  name: string;
  seed: number;
  palette: [number, number, number][];
  radius: number;
  atmo: number;
  /** Position far below the play plane, u. */
  at: [number, number, number];
}

/** The three backdrop bodies of the system: blue gas giant, rust world and grey moon. */
export const PLANETS: readonly PlanetDef[] = [
  {
    name: "Géante bleue",
    seed: 3,
    palette: [
      [38, 60, 96],
      [92, 132, 170],
      [170, 196, 214],
      [70, 98, 140],
      [210, 196, 170],
      [120, 150, 190],
    ],
    radius: 2000,
    atmo: 0x6ab8ff,
    at: [6200, -9000, -7400],
  },
  {
    name: "Monde rouille",
    seed: 9,
    palette: [
      [90, 40, 28],
      [150, 80, 50],
      [200, 140, 90],
      [110, 56, 40],
      [60, 30, 24],
    ],
    radius: 1500,
    atmo: 0xff9a6a,
    at: [-9000, -7000, 8200],
  },
  {
    name: "Lune grise",
    seed: 21,
    palette: [
      [90, 92, 98],
      [140, 142, 148],
      [70, 72, 78],
    ],
    radius: 420,
    atmo: 0x9ab0c8,
    at: [2600, -5200, -5600],
  },
];

export interface Planet {
  group: Group;
  body: Mesh;
}

export function buildPlanet(seed: number, palette: [number, number, number][], radius: number, atmo: number): Planet {
  const g = new Group();
  const body = new Mesh(
    new SphereGeometry(radius, 64, 40),
    new MeshStandardMaterial({ map: planetTexture(seed, palette), roughness: 1, metalness: 0 }),
  );
  g.add(body);
  const shell = new Mesh(
    new SphereGeometry(radius * 1.06, 48, 32),
    new ShaderMaterial({
      uniforms: { uColor: { value: new Color(atmo) } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.6); gl_FragColor = vec4(uColor * f * 1.6, f); }`,
      side: BackSide,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  g.add(shell);
  return { group: g, body };
}

/** Infinite star layer: points wrap around the camera, depth gives real parallax. */
export function starLayer(
  count: number,
  tile: number,
  yTop: number,
  ySpan: number,
  size: number,
  seed: number,
): Points {
  const rng = mulberry32(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rng() * tile;
    pos[i * 3 + 1] = yTop - rng() * ySpan;
    pos[i * 3 + 2] = rng() * tile;
    const t = rng();
    const c = t < 0.15 ? [1, 0.85, 0.7] : t < 0.3 ? [0.7, 0.82, 1] : [0.95, 0.97, 1];
    col.set(c, i * 3);
    rnd[i] = rng();
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("color", new BufferAttribute(col, 3));
  g.setAttribute("rnd", new BufferAttribute(rnd, 1));
  const m = new ShaderMaterial({
    uniforms: {
      uCam: { value: new Vector3() },
      uTile: { value: tile },
      uSize: { value: size },
      uTime: { value: 0 },
      uScale: { value: 600 },
    },
    vertexShader: `
      uniform vec3 uCam; uniform float uTile; uniform float uSize; uniform float uTime; uniform float uScale;
      attribute vec3 color; attribute float rnd; varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position;
        p.xz = uCam.xz + mod(p.xz - uCam.xz, uTile) - uTile * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.65 + 0.35 * sin(uTime * (0.6 + rnd * 2.0) + rnd * 40.0);
        vC = color; vA = tw * (0.5 + rnd * 0.5);
        gl_PointSize = max(1.0, uSize * (0.6 + rnd * 1.2) * uScale / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * 1.4, a * vA); }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const p = new Points(g, m);
  p.frustumCulled = false;
  return p;
}

export function nebulaPlane(): Mesh {
  const t = nebulaTexture(5);
  const m = new Mesh(
    new PlaneGeometry(56000, 56000),
    new MeshBasicMaterial({ map: t, depthWrite: false, color: 0x6e7a90 }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = -16000;
  m.renderOrder = -10;
  return m;
}

export function sunSprite(glowTex: Texture): Group {
  const g = new Group();
  const core = new Sprite(
    new SpriteMaterial({
      map: glowTex,
      color: hdr(0xfff1d6, 6),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  core.scale.setScalar(900);
  const halo = new Sprite(
    new SpriteMaterial({
      map: glowTex,
      color: hdr(0xffb46a, 0.9),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  halo.scale.setScalar(5200);
  g.add(halo, core);
  return g;
}

export interface Outpost {
  group: Group;
  dish: Object3D;
  beacons: Sprite[];
}

/** Avant-poste Kappa: a salvagers' hub patched together from wrecks, three container arms, a crane, a dish. */
export function buildOutpost(glowTex: Texture, flameTex: Texture): Outpost {
  const tx = hullTextures(
    "outpost",
    211,
    (c) => {
      c.save();
      c.font = "700 9px Rajdhani, sans-serif";
      c.textAlign = "center";
      c.fillStyle = "rgba(233,182,90,.7)";
      c.fillText("K-7", 0, 3);
      c.restore();
    },
    (c) => {
      c.lineWidth = 0.6;
      c.beginPath();
      c.arc(0, 0, 14, 0, Math.PI * 2);
      c.stroke();
    },
  );
  const mats = shipMaterials({ ...tx, accent: 0x7a5a2a, glow: 0x5fd38d, hot: 0xffd27a, glass: 0x2a8a5a });
  const g = new Group();
  const k = new Kit();
  k.post(0, 0, -22, 22, 20, "dark", 8, 17);
  k.post(0, 0, 0, 7, 15, "hull", 8, 12);
  k.post(0, 0, 7, 4, 7, "accent", 8, 5);
  k.ball(0, 0, 11, 3.4, "glow", 0.6);
  const rot = (pts: P2[], a: number): P2[] =>
    pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as P2);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.4;
    k.slab(
      rot(
        [
          [15, -2.5],
          [62, -2],
          [62, 2],
          [15, 2.5],
        ],
        a,
      ),
      -6,
      4,
      "dark",
      0.4,
    );
    for (let j = 0; j < 3; j++) {
      const x0 = 22 + j * 12;
      k.slab(
        rot(
          [
            [x0, -6],
            [x0 + 10, -6],
            [x0 + 10, 6],
            [x0, 6],
          ],
          a + (j % 2 ? 0.04 : -0.03),
        ),
        -3,
        7 + (j % 2) * 2,
        j % 2 ? "accent" : "hull",
        0.5,
      );
    }
    const [lx, ly] = rot([[64, 0]], a)[0];
    k.ball(lx, ly, -2, 2.2, "glow");
  }
  // Salvage crane over the hangar side.
  k.slab(
    rot(
      [
        [10, -1.6],
        [56, -1],
        [56, 1],
        [10, 1.6],
      ],
      -1.6,
    ),
    10,
    2,
    "metal",
    0.3,
  );
  const [hx, hy] = rot([[56, 0]], -1.6)[0];
  k.post(hx, hy, -6, 16, 1, "metal", 6);
  k.ball(hx, hy, -7, 2.4, "hot");
  g.add(k.build(mats, flameMaterial(flameTex, 0xffd27a), 1.6));
  const ringGeo = new TorusGeometry(86, 4, 8, 48);
  ringGeo.rotateX(Math.PI / 2);
  const ring = new Mesh(ringGeo, mats.dark);
  ring.position.y = -6;
  g.add(ring);
  const lights = new TorusGeometry(86, 0.9, 6, 48);
  lights.rotateX(Math.PI / 2);
  const lm = new Mesh(lights, mats.glow);
  lm.position.y = -2;
  g.add(lm);
  const dish = new Group();
  const bowl = new Mesh(new SphereGeometry(12, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), mats.hull);
  bowl.rotation.x = Math.PI * 0.75;
  bowl.position.set(0, 26, 6);
  const mast = new Mesh(new CylinderGeometry(1, 1, 16, 6), mats.metal);
  mast.position.y = 20;
  dish.add(bowl, mast);
  g.add(dish);
  const beacons: Sprite[] = [];
  for (const [x, z, c] of [
    [92, 0, 0x5fd38d],
    [-46, 80, 0xffd27a],
    [-46, -80, 0xffd27a],
    [0, 0, 0x5fd38d],
  ] as const) {
    const b = blinker(glowTex, c, 20);
    b.position.set(x, x === 0 ? 34 : 4, z);
    g.add(b);
    beacons.push(b);
  }
  g.position.y = -40;
  return { group: g, dish, beacons };
}

export interface Wreckage {
  group: Group;
  lights: Sprite[];
}

/** The colonial cruiser « Vigilant », broken in two: bow, torn stern, dead engines, spinal gun snapped off. */
export function buildVigilant(glowTex: Texture, flameTex: Texture): Wreckage {
  const tx = hullTextures(
    "wreck",
    233,
    (c) => {
      c.save();
      c.font = "700 7px Rajdhani, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "rgba(220,225,232,.42)";
      c.translate(26, 0);
      c.fillText("VIGILANT", 0, -11);
      c.fillText("CC-14", 0, 11);
      c.restore();
      c.fillStyle = "rgba(10,8,6,.6)";
      for (let i = 0; i < 6; i++) c.fillRect(-40 + i * 14, -3, 6, 6);
    },
    (c) => {
      c.lineWidth = 0.5;
      c.beginPath();
      c.moveTo(-50, -2);
      c.lineTo(-20, -2);
      c.stroke();
    },
  );
  const mats = shipMaterials({ ...tx, accent: 0x5a5040, glow: 0xff7832, hot: 0xff5a2a, glass: 0x3a1408 });
  const flame = flameMaterial(flameTex, 0xff7832);
  const bow = new Kit();
  bow.slab(
    sym([
      [56, 0],
      [44, 8],
      [18, 13],
      [6, 13],
      [2, 8],
      [6, 4],
      [0, 0],
    ]),
    0,
    6,
    "hull",
    0.8,
  );
  bow.slab(
    sym([
      [46, 0],
      [34, 5],
      [10, 8],
      [4, 0],
    ]),
    6,
    4,
    "dark",
    0.6,
  );
  bow.box(10, 24, 0, 7, 10, 7, "hull");
  bow.box(14, 22, 0, 5, 17, 3, "glass");
  bow.tube(40, 50, 0, 6, 1.6, "metal", 8);
  for (let i = 0; i < 4; i++) bow.box(1, 3, -9 + i * 6, 1.2, 1, 7, "metal");
  bow.ball(34, 7, 5, 1.6, "glow");
  const stern = new Kit();
  stern.slab(
    sym([
      [-4, 0],
      [0, 6],
      [-6, 13],
      [-18, 15],
      [-48, 13],
      [-56, 8],
      [-58, 0],
    ]),
    0,
    7,
    "hull",
    0.8,
  );
  stern.slab(
    sym([
      [-10, 0],
      [-12, 8],
      [-44, 9],
      [-50, 0],
    ]),
    7,
    4,
    "dark",
    0.6,
  );
  for (const y of [-8, 0, 8]) {
    stern.tube(-66, -54, y, 5, 4, "dark", 12);
    stern.tube(-67, -65, y, 5, 4.4, "metal", 12);
  }
  for (let i = 0; i < 4; i++) stern.box(-6, -3, -9 + i * 6, 1.2, 1, 8, "metal");
  stern.ball(-30, -9, 7, 1.4, "hot");
  const g = new Group();
  const b = bow.build(mats, flame, 3);
  b.position.x = 14;
  const st = stern.build(mats, flame, 3);
  st.position.set(-16, -4, 10);
  st.rotation.y = 0.22;
  g.add(b, st);
  const lights: Sprite[] = [];
  for (const [x, z] of [
    [150, 24],
    [40, -38],
    [-120, 30],
    [-60, -50],
  ] as const) {
    const l = blinker(glowTex, 0xff3b2a, 16);
    l.position.set(x, 30, z);
    g.add(l);
    lights.push(l);
  }
  g.position.y = -34;
  g.rotation.y = 0.5;
  return { group: g, lights };
}

/** Lair of the swarm queen: a great chitin mass with glowing pores, drifting below the play plane. */
export function buildHive(glowTex: Texture, flameTex: Texture, mats: ReturnType<typeof shipMaterials>): Group {
  const k = new Kit();
  k.ball(0, 0, -10, 46, "dark", 0.45);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = 40 + (i % 3) * 9;
    k.ball(Math.cos(a) * r, Math.sin(a) * r, -12, 16 + (i % 4) * 3, i % 2 ? "hull" : "dark", 0.6);
    k.ball(Math.cos(a) * r, Math.sin(a) * r, -2, 3.2, "glow");
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    k.slab(
      [
        [Math.cos(a - 0.08) * 50, Math.sin(a - 0.08) * 50],
        [Math.cos(a) * (90 + (i % 3) * 14), Math.sin(a) * (90 + (i % 3) * 14)],
        [Math.cos(a + 0.08) * 50, Math.sin(a + 0.08) * 50],
      ],
      -16,
      3,
      "dark",
      0.5,
    );
  }
  k.ball(0, 0, 8, 12, "glow", 0.7);
  const g = new Group();
  g.add(k.build(mats, flameMaterial(flameTex, 0xb8ff3a), 1.7));
  const halo = blinker(glowTex, 0x7aa82a, 240);
  (halo.material as SpriteMaterial).opacity = 0.05;
  halo.position.y = -30;
  g.add(halo);
  // Well below the play plane: a backdrop, never in front of the queen.
  g.position.y = -420;
  return g;
}

/** Drifting flecks of metal: a dust layer near the play plane, faded in by the debris field. */
export function debrisDust(count: number, tile: number, seed: number): Points {
  const p = starLayer(count, tile, 40, 140, 2.2, seed);
  const m = p.material as ShaderMaterial;
  m.uniforms.uFade = { value: 0 };
  m.fragmentShader = `uniform float uFade; varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d)); gl_FragColor = vec4(vec3(1.0, 0.86, 0.66) * vC * 0.9, a * vA * uFade); }`;
  return p;
}
