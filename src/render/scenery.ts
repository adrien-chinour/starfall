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
import { makeNoise } from "./noise.ts";
import { hullTextures, nebulaTexture, planetTexture, solarTexture } from "./textures.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** Rocky asteroids: displaced icosahedra, flat shaded, with crevice tint. */
function rockGeometry(seed: number): BufferGeometry {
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
  private slots: { mesh: number; index: number }[] = [];
  private e = new Object3D();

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
    const geos = [0, 1, 2, 3, 4, 5].map((i) => rockGeometry(100 + i * 17));
    const wgeos = [0, 1, 2].map((i) => wreckGeometry(300 + i * 29));
    const counts = new Map<string, number>();
    const key = (r: Rock) => (r.kind === "wreck" ? `w${r.variant % 3}` : `r${r.variant}`);
    for (const r of rocks) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
    const lookup = new Map<string, number>();
    for (const [k, n] of counts) {
      const wreck = k[0] === "w";
      const idx = Number(k.slice(1));
      const mesh = new InstancedMesh(wreck ? wgeos[idx] : geos[idx], wreck ? wreckMat : rockMat, n);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false;
      lookup.set(k, this.meshes.length);
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
    for (const r of rocks) {
      const mi = lookup.get(key(r)) ?? 0;
      const mesh = this.meshes[mi];
      this.slots.push({ mesh: mi, index: mesh.count });
      mesh.count++;
    }
    this.update(0);
  }

  update(time: number): void {
    const e = this.e;
    this.rocks.forEach((r, i) => {
      const s = this.slots[i];
      e.position.set(r.x, -r.r * 0.25, r.y);
      e.rotation.set(Math.sin(r.tilt) * 0.5, r.rot + r.spin * time, Math.cos(r.tilt) * 0.4);
      e.scale.setScalar(r.r * (r.kind === "wreck" ? 1.15 : 1.05));
      e.updateMatrix();
      this.meshes[s.mesh].setMatrixAt(s.index, e.matrix);
    });
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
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
