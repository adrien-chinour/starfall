import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { FRAGMENTS, PHARE, RIFTS, SENTINEL_RING, WELL } from "../data/quest.ts";
import { FOES, RIFT } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2, type ShipMaterials } from "./kit.ts";
import type { ShipModel } from "./ships.ts";
import { hullTextures } from "./textures.ts";

/** The Abyss: crystal entities of what fell, the Phare, the rifts, the fragments and the Well. */

const CYAN = 0x7af7ff;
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

/** A cluster of long crystals lying in the plane, unit radius: the rocks of the Abyss. */
export function crystalGeometry(seed: number): BufferGeometry {
  const rng = mulberry32(seed);
  const parts: BufferGeometry[] = [];
  const n = 4 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const g = new OctahedronGeometry(1, 0);
    const len = 0.5 + rng() * 0.5;
    const w = 0.12 + rng() * 0.14;
    g.scale(len, w, w);
    g.rotateZ((rng() - 0.3) * 0.6);
    g.rotateY(rng() * TAU);
    g.translate((rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("empty crystal");
  merged.computeVertexNormals();
  return merged;
}

const abyssMats = (seed: number, elite: boolean): ShipMaterials =>
  shipMaterials({
    ...hullTextures("abyss", seed, (c) => {
      c.fillStyle = elite ? "rgba(255,90,216,.7)" : "rgba(122,247,255,.5)";
      for (const s of [-1, 1]) c.fillRect(-30, s * 9 - 0.6, 44, 1.2);
    }),
    accent: elite ? 0x6a1a5a : 0x1a3a4a,
    glow: elite ? 0xff5ad8 : CYAN,
    hot: 0xe0ffff,
    glass: 0x0a3a4a,
  });

const flame = (tex: Texture, elite = false) => flameMaterial(tex, elite ? 0xff5ad8 : CYAN);

/** Shard: a spinning star of crystal blades around a glowing core. Splinters are a smaller copy. */
export function buildShard(flameTex: Texture, elite: boolean, small: boolean): ShipModel {
  const mats = abyssMats(elite ? 609 : 601, elite);
  const k = new Kit();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    k.slab(
      rotate(
        [
          [8, -6],
          [48, 0],
          [8, 6],
          [2, 0],
        ],
        a,
      ),
      -3,
      6,
      i % 2 ? "hull" : "dark",
      0.6,
    );
  }
  k.ball(0, 0, 0, 12, "glass");
  k.ball(0, 0, 4, 7, "glow");
  const scale = (FOES.shard.length / 100) * (elite ? 1.3 : 1) * (small ? 0.6 : 1);
  return { root: k.build(mats, flame(flameTex, elite), scale) };
}

/** Wraith: a hooded blade of dark crystal with a single eye and trailing veils; drawn half transparent. */
export function buildWraith(flameTex: Texture, elite: boolean): ShipModel {
  const mats = abyssMats(elite ? 619 : 613, elite);
  const k = new Kit();
  k.slab(
    sym([
      [50, 0],
      [20, 12],
      [-20, 18],
      [-50, 30],
      [-36, 10],
      [-46, 0],
    ]),
    0,
    4,
    "dark",
    0.8,
  );
  k.slab(
    sym([
      [34, 0],
      [14, 7],
      [-24, 8],
      [-30, 0],
    ]),
    4,
    3,
    "hull",
    0.6,
  );
  for (const s of [-1, 1]) k.box(-48, -10, s * 22, 1, 1, 0.6, "glow");
  k.ball(30, 0, 6, 4, "glow");
  return { root: k.build(mats, flame(flameTex, elite), (FOES.wraith.length / 100) * (elite ? 1.3 : 1)) };
}

/** Sentinel: an obelisk of crystal on a tripod, its beam emitters on two sides. */
export function buildSentinel(flameTex: Texture): ShipModel {
  const mats = abyssMats(621, false);
  const k = new Kit();
  const hex: P2[] = Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 30, Math.sin((i / 6) * TAU) * 30]);
  k.slab(hex, -6, 5, "dark", 1);
  for (let i = 0; i < 3; i++) {
    const [x, y] = rotate([[34, 0]], (i / 3) * TAU + 0.5)[0];
    k.post(x, y, -8, 8, 6, "accent", 6, 3);
  }
  k.post(0, 0, -1, 22, 12, "hull", 6, 3);
  k.ball(0, 0, 22, 6, "glow");
  for (const s of [-1, 1]) {
    k.box(s > 0 ? 20 : -40, s > 0 ? 40 : -20, 0, 6, 2, 4, "metal");
    k.ball(s * 42, 0, 4, 4, "glow");
  }
  return { root: k.build(mats, flame(flameTex), FOES.sentinel.length / 100) };
}

/** The Watcher: a colossal crystal eye in a crown of eight petals; the iris sits at the front, toward the player. */
export function buildWatcher(flameTex: Texture): ShipModel {
  const mats = abyssMats(631, false);
  // At this size the seams would bloom into a haze over the whole arena: keep them faint, and the eye matte.
  for (const m of [mats.hull, mats.dark, mats.accent]) (m as MeshStandardMaterial).emissiveIntensity = 0.55;
  (mats.glass as MeshStandardMaterial).roughness = 0.5;
  (mats.glass as MeshStandardMaterial).metalness = 0.4;
  // HDR parts bloom over a large area at this size: half the usual intensity.
  (mats.glow as MeshBasicMaterial).color.multiplyScalar(0.5);
  (mats.hot as MeshBasicMaterial).color.multiplyScalar(0.45);
  const k = new Kit();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.slab(
      rotate(
        [
          [26, -9],
          [56, -4],
          [62, 0],
          [56, 4],
          [26, 9],
        ],
        a,
      ),
      -4,
      5,
      i % 2 ? "hull" : "dark",
      0.8,
    );
    const [x, y] = rotate([[58, 0]], a)[0];
    k.ball(x, y, 2, 2.4, "glow");
  }
  const ring: P2[] = Array.from({ length: 16 }, (_, i) => [
    Math.cos((i / 16) * TAU) * 28,
    Math.sin((i / 16) * TAU) * 28,
  ]);
  k.slab(ring, -6, 6, "accent", 1);
  k.ball(0, 0, 4, 22, "glass", 0.7);
  k.ball(14, 0, 14, 8, "glow");
  k.ball(18, 0, 17, 3.5, "hot");
  return { root: k.build(mats, flame(flameTex), FOES.watcher.length / 100) };
}

export interface Phare {
  group: Group;
  beam: Object3D;
  lamp: Sprite;
}

/** Double beam of a lighthouse, to turn about its lamp. */
export function buildLighthouseBeam(color: number, length = 1100): Group {
  const plane = new PlaneGeometry(1, 1);
  plane.rotateX(-Math.PI / 2);
  plane.translate(0.5, 0, 0);
  const beamMat = new ShaderMaterial({
    uniforms: { uColor: { value: hdr(color, 1.4) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vUv; void main(){ float side = 1.0 - abs(vUv.y - 0.5) * 2.0; float a = pow(side, 2.0) * (1.0 - vUv.x) * 0.35; gl_FragColor = vec4(uColor, a); }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const beam = new Group();
  for (const o of [0, Math.PI]) {
    const m = new Mesh(plane, beamMat);
    m.scale.set(length, 1, 120);
    m.rotation.y = o;
    beam.add(m);
  }
  return beam;
}

/** Le Phare: a hexagonal platform with a docking jetty and a lighthouse tower whose beam sweeps the dark. */
export function buildPhare(glow: Texture, flameTex: Texture): Phare {
  const mats = shipMaterials({
    ...hullTextures("citadel", 641),
    accent: 0x2a5a6a,
    glow: 0xfff0c0,
    hot: 0xffffff,
    glass: 0x3a5a6a,
  });
  const U = 3;
  const k = new Kit();
  const hex: P2[] = Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 40, Math.sin((i / 6) * TAU) * 40]);
  k.slab(hex, -8, 5, "dark", 1);
  const inner: P2[] = Array.from({ length: 6 }, (_, i) => [
    Math.cos((i / 6) * TAU + TAU / 12) * 24,
    Math.sin((i / 6) * TAU + TAU / 12) * 24,
  ]);
  k.slab(inner, -3, 5, "hull", 0.8);
  k.post(0, 0, 2, 22, 7, "hull", 8, 5);
  k.post(0, 0, 24, 4, 6.5, "accent", 8);
  k.ball(0, 0, 30, 4.5, "glow");
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 6;
    const [x, y] = rotate([[44, 0]], a)[0];
    k.post(x, y, -8, 10, 4, "metal", 6, 2);
    k.ball(x, y, 3, 1.6, "red");
  }
  // Jetty to the south (+x before the turn below).
  k.box(38, 66, 0, 6, -7, 2, "dark");
  for (const s of [-1, 1]) k.box(44, 66, s * 4, 1.4, -6, 1.4, "metal");
  const body = k.build(mats, flameMaterial(flameTex, 0xfff0c0), U);
  body.rotation.y = -Math.PI / 2;
  const g = new Group();
  g.add(body);
  const lamp = light(glow, 0xfff0c0, 130);
  lamp.position.y = 32 * U;
  g.add(lamp);
  const beam = buildLighthouseBeam(0xfff0c0);
  beam.position.y = 32 * U;
  g.add(beam);
  g.position.set(PHARE.x, -24, PHARE.y);
  return { group: g, beam, lamp };
}

export interface Rift {
  group: Group;
  rings: Mesh[];
  spiral: Points;
  marker: Sprite;
  radii: Float32Array;
  angles: Float32Array;
}

/** Gravity rifts: dark core with a bright rim, turning rings, and dust spiralling in. */
export function buildRifts(glow: Texture): Rift[] {
  return RIFTS.map((p, ri) => {
    const g = new Group();
    const core = new Mesh(new CircleGeometry(RIFT.core, 48), new MeshBasicMaterial({ color: 0x000000 }));
    core.rotation.x = -Math.PI / 2;
    core.position.y = -30;
    g.add(core);
    const rings: Mesh[] = [];
    for (const [r, w, c, k] of [
      [RIFT.core, 4, CYAN, 1.8],
      [RIFT.probe, 1.6, 0x4ac8e0, 0.8],
      [RIFT.pull * 0.66, 1.2, 0x2a7a9a, 0.5],
      [RIFT.pull, 1.2, 0x1a5a7a, 0.4],
    ] as const) {
      const t = new TorusGeometry(r, w, 4, 128);
      t.rotateX(Math.PI / 2);
      const m = new Mesh(
        t,
        new MeshBasicMaterial({
          color: hdr(c, k),
          transparent: true,
          opacity: 0.8,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      m.position.y = -28;
      g.add(m);
      rings.push(m);
    }
    const n = 160;
    const pos = new Float32Array(n * 3);
    const radii = new Float32Array(n);
    const angles = new Float32Array(n);
    const rng = mulberry32(700 + ri);
    for (let i = 0; i < n; i++) {
      radii[i] = RIFT.core + rng() * (RIFT.pull - RIFT.core);
      angles[i] = rng() * TAU;
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    const spiral = new Points(
      geo,
      new PointsMaterial({
        map: glow,
        color: hdr(0x9ff6ff, 2),
        size: 18,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    spiral.frustumCulled = false;
    g.add(spiral);
    const marker = light(glow, 0xffd27a, 80, 2.5);
    marker.position.set(RIFT.probe, 10, 0);
    marker.visible = false;
    g.add(marker);
    g.position.set(p.x, 0, p.y);
    return { group: g, rings, spiral, marker, radii, angles };
  });
}

/** Moves the dust of a rift inward along a spiral; probed rifts get a gold marker. */
export function animateRift(r: Rift, dt: number, probed: boolean): void {
  const pos = r.spiral.geometry.getAttribute("position") as BufferAttribute;
  const a = pos.array as Float32Array;
  for (let i = 0; i < r.radii.length; i++) {
    const rr = r.radii[i];
    r.angles[i] += dt * (90 / rr) * 3;
    r.radii[i] = rr - dt * (30 + 6000 / rr);
    if (r.radii[i] < RIFT.core) r.radii[i] = RIFT.pull;
    a[i * 3] = Math.cos(r.angles[i]) * r.radii[i];
    a[i * 3 + 1] = -20;
    a[i * 3 + 2] = Math.sin(r.angles[i]) * r.radii[i];
  }
  pos.needsUpdate = true;
  r.rings.forEach((m, i) => (m.rotation.y += dt * (0.5 - i * 0.1)));
  r.marker.visible = probed;
}

export interface Fragment {
  group: Group;
  core: Mesh;
}

/** Fragments of what fell: white crystals that slowly turn, with a halo and a pulsing ring. */
export function buildFragments(glow: Texture): Fragment[] {
  return FRAGMENTS.map((p) => {
    const g = new Group();
    const core = new Mesh(
      new OctahedronGeometry(14, 0),
      new MeshBasicMaterial({ color: hdr(0xe8ffff, 2.2), toneMapped: false }),
    );
    core.scale.set(1, 1.8, 1);
    g.add(core);
    g.add(light(glow, CYAN, 120, 2));
    const ring = new TorusGeometry(60, 1.5, 4, 64);
    ring.rotateX(Math.PI / 2);
    g.add(
      new Mesh(
        ring,
        new MeshBasicMaterial({
          color: hdr(CYAN, 2),
          transparent: true,
          opacity: 0.7,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
    );
    g.position.set(p.x, 6, p.y);
    return { group: g, core };
  });
}

export interface Well {
  group: Group;
  veil: Mesh;
}

/** The Well: a basin of dark crystal under the play plane, ringed with spires, under a veil until mission 5.5. */
export function buildWell(crystalMat: Material): Well {
  const g = new Group();
  const basin = new Mesh(
    new CircleGeometry(SENTINEL_RING + 120, 64),
    new MeshBasicMaterial({ color: 0x02060a, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  basin.rotation.x = -Math.PI / 2;
  basin.position.y = -90;
  g.add(basin);
  const spires: BufferGeometry[] = [];
  const rng = mulberry32(777);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + rng() * 0.1;
    const r = SENTINEL_RING + 60 + rng() * 80;
    const c = crystalGeometry(800 + i);
    const s = 24 + rng() * 22;
    c.scale(s, s, s);
    c.translate(Math.cos(a) * r, -50, Math.sin(a) * r);
    spires.push(c);
  }
  const ringGeo = mergeGeometries(spires, false);
  if (ringGeo) g.add(new Mesh(ringGeo, crystalMat));
  const veil = new Mesh(
    new SphereGeometry(1, 40, 24, 0, TAU, 0, Math.PI / 2),
    new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: hdr(CYAN, 1) } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0-abs(dot(vN,vV)), 3.0); float wave = 0.5 + 0.5*sin(length(vP.xz)*30.0 - uTime*2.0); float a = (0.02 + 0.09*wave) * f; gl_FragColor = vec4(uColor, a); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  veil.scale.set(SENTINEL_RING - 80, 300, SENTINEL_RING - 80);
  g.add(veil);
  g.position.set(WELL.x, -10, WELL.y);
  return { group: g, veil };
}

/** Beams of sentinels and of the Watcher: long additive blades, pooled. */
export class Beams {
  readonly group = new Group();
  private pool: Mesh[] = [];
  private geo: PlaneGeometry;
  private mat: ShaderMaterial;

  constructor() {
    this.geo = new PlaneGeometry(1, 1);
    this.geo.rotateX(-Math.PI / 2);
    this.geo.translate(0.5, 0, 0);
    this.mat = new ShaderMaterial({
      uniforms: { uColor: { value: hdr(CYAN, 1.3) }, uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv; void main(){ float side = 1.0 - abs(vUv.y - 0.5) * 2.0; float core = smoothstep(0.55, 1.0, side); float flick = 0.85 + 0.15 * sin(vUv.x * 60.0 - uTime * 20.0); float a = (pow(side, 1.5) * 0.45 + core * 0.8) * flick * smoothstep(1.0, 0.85, vUv.x); gl_FragColor = vec4(uColor * (0.6 + core), a); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    });
  }

  set(list: { x: number; y: number; a: number; len: number; width: number }[], time: number): void {
    this.mat.uniforms.uTime.value = time;
    while (this.pool.length < list.length) {
      const m = new Mesh(this.geo, this.mat);
      m.frustumCulled = false;
      this.pool.push(m);
      this.group.add(m);
    }
    this.pool.forEach((m, i) => {
      const b = list[i];
      m.visible = !!b;
      if (!b) return;
      m.position.set(b.x, 12, b.y);
      m.rotation.y = -b.a;
      m.scale.set(b.len, 1, b.width * 1.6);
    });
  }
}
