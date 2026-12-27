import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { REGIONS, RODS, STORM, STORM_SPOTS } from "../data/regions.ts";
import type { GameState } from "../game/state.ts";
import { openRelics } from "../game/storm.ts";
import { flameMaterial, Kit, rotate, shipMaterials, type P2 } from "./kit.ts";
import { hullTextures, smokeTexture } from "./textures.ts";

/** The Storm: violet clouds that flicker from inside, lightning rods, relics, and the lightning itself. */

const VIOLET = 0xb07aff;
const ROD = 0x7fe8ff;
const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

const additive = (color: Color, opacity: number): MeshBasicMaterial =>
  new MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: DoubleSide,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });

const lamp = (glow: Texture, color: Color, size: number): Sprite => {
  const s = new Sprite(
    new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  s.scale.setScalar(size);
  return s;
};

const flat = (g: BufferGeometry): BufferGeometry => g.rotateX(-Math.PI / 2);

/** A lightning rod: a tall mast on three legs, coils up to a bright tip, and the circle it shelters. */
export function buildRod(glow: Texture, flameTex: Texture): Group {
  const mats = shipMaterials({
    ...hullTextures("outpost", 701),
    accent: 0x8a6a2a,
    glow: ROD,
    hot: 0xe8fcff,
    glass: 0x1a4a6a,
  });
  const k = new Kit();
  const leg: P2[] = [
    [4, -2.4],
    [26, -1.4],
    [30, 0],
    [26, 1.4],
    [4, 2.4],
  ];
  for (let i = 0; i < 3; i++) {
    k.slab(rotate(leg, (i / 3) * TAU + 0.5), -8, 3, "dark", 0.5);
    k.post(Math.cos((i / 3) * TAU + 0.5) * 28, Math.sin((i / 3) * TAU + 0.5) * 28, -9, 5, 2.6, "accent", 8);
  }
  k.post(0, 0, -8, 9, 9, "hull", 8, 6);
  k.post(0, 0, 1, 46, 2.2, "metal", 8, 0.9);
  for (let i = 0; i < 5; i++) k.ring(0, 0, 10 + i * 7, 7 - i * 0.9, 0.9, i % 2 ? "accent" : "metal", 24);
  k.ring(0, 0, 38, 4.4, 0.5, "glow", 24);
  k.ball(0, 0, 48, 2.2, "hot");
  const g = new Group();
  g.add(k.build(mats, flameMaterial(flameTex, ROD), 2));
  const tip = lamp(glow, hdr(ROD, 1.1), 52);
  tip.position.y = 96;
  const ring = new Mesh(flat(new RingGeometry(STORM.shelter - 2.5, STORM.shelter, 96)), additive(hdr(ROD, 1), 0.5));
  const inner = new Mesh(flat(new CircleGeometry(STORM.shelter, 64)), additive(hdr(ROD, 0.05), 0.6));
  ring.position.y = inner.position.y = 20;
  g.add(tip, ring, inner);
  g.position.y = -20;
  return g;
}

/** A relic of the Storm: a dark casket held open by three claws around a violet heart. */
export function buildStormRelic(glow: Texture, flameTex: Texture): Group {
  const mats = shipMaterials({
    ...hullTextures("lumen", 711),
    accent: 0x4a2f7a,
    glow: VIOLET,
    hot: 0xf0e0ff,
    glass: 0x3a1a6a,
  });
  const k = new Kit();
  k.post(0, 0, -5, 4, 11, "dark", 6, 9);
  for (let i = 0; i < 3; i++) {
    const claw = new Kit()
      .slab(
        [
          [7, -2.5],
          [17, -1.6],
          [21, 0],
          [17, 1.6],
          [7, 2.5],
        ],
        -4,
        3,
        "hull",
        0.5,
      )
      .post(17, 0, -1, 13, 1.8, "accent", 6, 0.6);
    k.place(claw, 0, 0, (i / 3) * TAU);
  }
  k.ball(0, 0, 5, 5, "hot").ring(0, 0, 5, 8.4, 0.6, "glow", 30);
  const g = new Group();
  const core = k.build(mats, flameMaterial(flameTex, VIOLET), 1.5);
  core.name = "core";
  const halo = lamp(glow, hdr(VIOLET, 1.4), 110);
  halo.position.y = 10;
  const ring = new Mesh(flat(new RingGeometry(STORM.reach - 3, STORM.reach, 80)), additive(hdr(VIOLET, 1.5), 0.45));
  g.add(core, halo, ring);
  return g;
}

/** One jagged ribbon from high above to the ground, redrawn at each strike. */
class Bolt {
  static readonly STEPS = 14;
  readonly mesh: Mesh;
  life = 0;
  private readonly pos = new Float32Array((Bolt.STEPS + 1) * 2 * 3);
  private readonly mat = additive(hdr(0xd8c0ff, 4), 1);

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setIndex(
      Array.from({ length: Bolt.STEPS }, (_, i) => [
        i * 2,
        i * 2 + 1,
        i * 2 + 2,
        i * 2 + 1,
        i * 2 + 3,
        i * 2 + 2,
      ]).flat(),
    );
    this.mesh = new Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 6;
  }

  draw(x: number, y: number, foot: number): void {
    const lean = (Math.random() - 0.5) * 200;
    for (let i = 0; i <= Bolt.STEPS; i++) {
      const t = i / Bolt.STEPS;
      const loose = i === Bolt.STEPS ? 0 : 1;
      const px = x + lean * (1 - t) + (Math.random() - 0.5) * 56 * loose;
      const pz = y - 260 * (1 - t) + (Math.random() - 0.5) * 40 * loose;
      const w = 3 + (1 - t) * 4;
      this.pos.set([px - w, foot + (1 - t) * 330, pz, px + w, foot + (1 - t) * 330, pz], i * 6);
    }
    this.mesh.geometry.getAttribute("position").needsUpdate = true;
    this.life = 0.28;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.life -= dt;
    this.mesh.visible = this.life > 0;
    // It stutters before it dies out.
    this.mat.opacity = Math.random() < 0.3 ? 0.25 : Math.min(1, this.life * 6);
  }
}

interface Mark {
  group: Group;
  disc: Mesh;
  ring: Mesh;
}

export class Storm {
  readonly group = new Group();
  private clouds: { group: Group; x: number; y: number; puffs: Sprite[]; flicker: Sprite; phase: number }[] = [];
  private rods: Group[];
  private relics: Group[];
  private marks: Mark[] = [];
  private bolts = Array.from({ length: 8 }, () => new Bolt());

  constructor(glow: Texture, flameTex: Texture) {
    const { at, radius } = REGIONS[3];
    const textures = [smokeTexture(431), smokeTexture(439), smokeTexture(443)];
    const rng = mulberry32(733);
    for (let i = 0; i < 46; i++) {
      const a = rng() * TAU;
      const d = Math.sqrt(rng()) * (radius - 200);
      const r = 520 + rng() * 420;
      const x = at.x + Math.cos(a) * d;
      const y = at.y + Math.sin(a) * d;
      const g = new Group();
      const puffs: Sprite[] = [];
      for (let j = 0; j < 7; j++) {
        const pa = rng() * TAU;
        const pd = Math.sqrt(rng()) * r * 0.7;
        const above = j === 0;
        const tone = rng();
        const p = new Sprite(
          new SpriteMaterial({
            map: textures[j % 3],
            color: new Color().setRGB(0.2 + tone * 0.12, 0.16 + tone * 0.07, 0.36 + tone * 0.16),
            transparent: true,
            opacity: above ? 0.2 : 0.42,
            depthWrite: false,
          }),
        );
        p.material.rotation = rng() * TAU;
        p.scale.setScalar(r * (0.8 + rng() * 0.6));
        p.position.set(Math.cos(pa) * pd, above ? 60 : -60 - rng() * 90, Math.sin(pa) * pd);
        p.renderOrder = above ? 5 : -1;
        p.userData.spin = (rng() - 0.5) * 0.09;
        g.add(p);
        puffs.push(p);
      }
      const flicker = lamp(glow, hdr(VIOLET, 0.9), r * 0.9);
      flicker.position.y = -90;
      flicker.renderOrder = -1;
      g.add(flicker);
      g.position.set(x, 0, y);
      this.group.add(g);
      this.clouds.push({ group: g, x, y, puffs, flicker, phase: rng() * 40 });
    }
    const rod = buildRod(glow, flameTex);
    this.rods = RODS.map((p) => {
      const g = rod.clone();
      g.position.set(p.x, -20, p.y);
      this.group.add(g);
      return g;
    });
    const relic = buildStormRelic(glow, flameTex);
    this.relics = STORM_SPOTS.map((p) => {
      const g = relic.clone();
      g.position.set(p.x, 0, p.y);
      this.group.add(g);
      return g;
    });
    for (let i = 0; i < 12; i++) {
      const group = new Group();
      const ring = new Mesh(
        flat(new RingGeometry(STORM.radius - 3, STORM.radius, 64)),
        additive(hdr(0xff5a8a, 2), 0.8),
      );
      const disc = new Mesh(flat(new CircleGeometry(STORM.radius, 48)), additive(hdr(0xff5a8a, 0.8), 0.3));
      group.add(ring, disc);
      group.visible = false;
      group.position.y = 3;
      this.group.add(group);
      this.marks.push({ group, disc, ring });
    }
    for (const b of this.bolts) this.group.add(b.mesh);
  }

  /** Lightning falls: on the ground, or on the tip of a rod. */
  bolt(x: number, y: number, rod: boolean): void {
    const b = this.bolts.reduce((m, o) => (o.life < m.life ? o : m));
    b.draw(x, y, rod ? 76 : 0);
  }

  update(s: GameState, dt: number, time: number, cx: number, cz: number): void {
    const { at, radius } = REGIONS[3];
    this.group.visible = Math.hypot(at.x - cx, at.y - cz) < radius + 2800;
    if (!this.group.visible) return;
    const near = (o: Object3D, d: number) => Math.hypot(o.position.x - cx, o.position.z - cz) < d;
    for (const c of this.clouds) {
      c.group.visible = near(c.group, 2600);
      if (!c.group.visible) continue;
      for (const p of c.puffs) p.material.rotation += (p.userData.spin as number) * dt;
      // Two short flashes, then dark for a few seconds.
      const t = (time + c.phase) % 6.5;
      c.flicker.material.opacity = t < 0.12 || (t > 0.22 && t < 0.4) ? 1 : 0.06;
    }
    for (const r of this.rods) r.visible = near(r, 2600);
    const open = openRelics(s);
    this.relics.forEach((r, i) => {
      r.visible = open.includes(i) && near(r, 2600);
      if (!r.visible) return;
      const core = r.getObjectByName("core");
      if (core) core.rotation.y = time * (s.relic?.index === i ? 2.5 : 0.5);
      r.position.y = 4 + Math.sin(time * 1.4 + i) * 4;
    });
    this.marks.forEach((m, i) => {
      // A rod takes its strike: nothing to flee there.
      const k = s.strikes[i];
      m.group.visible = !!k && !k.rod;
      if (!k || k.rod) return;
      m.group.position.set(k.x, 3, k.y);
      m.disc.scale.setScalar(Math.max(0.05, 1 - k.t / (STORM.warn + 0.25)));
    });
    for (const b of this.bolts) b.update(dt);
  }
}
