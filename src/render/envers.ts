import {
  AdditiveBlending,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  ShaderMaterial,
  type Sprite,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { ENVERS, GHOST } from "../data/quest.ts";
import { ENVERS_WINGS, WING_TIP } from "../data/showcase.ts";
import { buildLighthouseBeam } from "./abyss.ts";
import { beam, light, type Route, type Spire, spireMats, SQUASH, Traffic, U } from "./city.ts";
import { flameMaterial, Kit, type P2, shipMaterials, type ShipMaterials } from "./kit.ts";
import { hullTextures } from "./textures.ts";

/**
 * L'Envers: the opposite of Lumen. One stroke of the pen: six identical wings around a lantern, obsidian and silver,
 * over a disc of still water. Nobody lives there. Each mission of chapter 6 lights one wing more; ships come back
 * once « L'Autre » is gone.
 */

const VIOLET = 0xc9b0ff;
const SILVER = 0xe6e0ff;
const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** Still silver water under the flight plane: slow ripples, a sharp rim. Its `uTime` is to be advanced. */
export function buildPool(radius: number): Mesh {
  const mat = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: hdr(VIOLET, 0.8) } },
    vertexShader: `varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vP; void main(){ float r = length(vP); float ripple = pow(0.5 + 0.5*sin(r*46.0 - uTime*1.1), 8.0) * 0.16; float sheen = 0.10 * smoothstep(0.25, 0.0, abs(vP.x*0.6 + vP.y*0.4 - 0.25*sin(uTime*0.13))); float rim = smoothstep(0.985, 0.995, r) * 0.9; gl_FragColor = vec4(uColor, (0.10 + ripple + sheen) * smoothstep(1.0, 0.7, r) + rim); }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const disc = new Mesh(new CircleGeometry(radius, 96), mat);
  disc.rotation.x = -Math.PI / 2;
  return disc;
}

const enversMats = (seed: number): ShipMaterials =>
  shipMaterials({
    ...hullTextures("mirror", seed, undefined, (c) => {
      // Lit windows: thin slits, all aligned, a grid and never a scatter.
      c.fillStyle = "rgba(190,164,255,.8)";
      for (let i = 0; i < 40; i++)
        for (let j = 0; j < 64; j++) if ((i * 3 + j * 5) % 7 < 2) c.fillRect(i * 3.2 - 63, j * 2 - 63, 0.75, 0.13);
    }),
    accent: 0x8d84ac,
    glow: VIOLET,
    hot: SILVER,
    glass: 0x7a5ac8,
  });

/** Obelisk: a square shaft tapering in two flights, a silver collar between them, a point of light. */
function obelisk(k: Kit, x: number, y: number, w: number, h: number): void {
  k.post(x, y, 0, h * 0.62, w * 0.72, "dark", 4, w * 0.58);
  k.post(x, y, h * 0.62, 0.35, w * 0.66, "accent", 4);
  k.post(x, y, h * 0.62 + 0.35, h * 0.38, w * 0.46, "hull", 4, w * 0.12);
  k.ball(x, y, h + 0.35, 0.2, "hot");
}

/** Half-width of a wing at its broadest, and where its towers start, kit units. */
const WING = { half: 8, from: 17, to: 47 };

/** One wing, along +x, symmetrical about its axis: a long deck, a canal of light, four ranks of obelisks. */
function buildWing(): Kit {
  const k = new Kit();
  const deck = (s: number): P2[] => [
    [14, -4 * s],
    [21, -WING.half * s],
    [40, -WING.half * s],
    [49, -3 * s],
    [49, 3 * s],
    [40, WING.half * s],
    [21, WING.half * s],
    [14, 4 * s],
  ];
  k.slab(deck(1), -10, 1.8, "dark", 0.5);
  k.slab(deck(0.86), -8.2, 0.5, "hull", 0.2);
  k.box(15, 47, 0, 1.6, -7.7, 0.3, "metal");
  k.box(16, 46, 0, 0.35, -7.4, 0.12, "glow");
  const towers = new Kit();
  for (let i = 0; i < 6; i++) {
    const x = 20 + i * 4;
    const h = 10 - i * 1.15;
    for (const s of [-1, 1]) {
      obelisk(towers, x, s * 3.1, 2.1, h);
      if (i < 5) obelisk(towers, x + 2, s * 5.7, 1.5, h * 0.55);
    }
  }
  k.place(towers, 0, 0, 0, -7.7);
  // The pad at the tip carries a ship on show (data/showcase.ts).
  const tip = WING_TIP / U;
  k.post(tip, 0, -10, 1.8, 5.4, "dark", 6);
  k.ring(tip, 0, -8.1, 5.1, 0.12, "glow", 6);
  return k;
}

/** Arc of a ring around the centre, between two angles, `w` wide. */
function arc(r: number, w: number, from: number, to: number, n = 14): P2[] {
  const at = (q: number, i: number): P2 => {
    const a = from + ((to - from) * i) / n;
    return [Math.cos(a) * q, Math.sin(a) * q];
  };
  const steps = Array.from({ length: n + 1 }, (_, i) => i);
  return [...steps.map((i) => at(r + w / 2, i)), ...steps.reverse().map((i) => at(r - w / 2, i))];
}

/** Height of the core's top, world u: the lantern stands on it. */
const CORE_TOP = -7 * U * SQUASH - 96;

/** The lantern: a six-sided shaft in three flights, silver collars, a cage of light. Fades over the ship. */
function buildLantern(glow: Texture, mats: ShipMaterials, flame: Material): Spire {
  const k = new Kit();
  k.post(0, 0, 0, 2, 9.5, "dark", 6, 8.6);
  for (let i = 0; i < 3; i++) {
    const z = 2 + i * 4;
    const r = 6.4 - i * 1.5;
    k.post(0, 0, z, 3.7, r, i % 2 ? "hull" : "dark", 6, r - 0.7);
    k.post(0, 0, z + 3.7, 0.3, r - 0.3, "accent", 6);
  }
  k.post(0, 0, 14, 4, 1.9, "accent", 6, 1.3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.post(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 18, 3.4, 0.16, "metal", 4);
  }
  k.post(0, 0, 17.7, 0.3, 3, "accent", 6);
  k.post(0, 0, 21.4, 1.6, 3, "accent", 6, 0.1);
  k.ball(0, 0, 19.8, 1.3, "glow");
  const group = new Group();
  const body = k.build(mats, flame, U);
  group.add(body);
  const crown = light(glow, VIOLET, 230);
  crown.position.y = 19.8 * U;
  group.add(crown);
  group.position.set(ENVERS.x, CORE_TOP, ENVERS.y);
  return { group, mats: spireMats(body), crown: crown.material, at: ENVERS };
}

/** Lights of one wing, dimmed together: windows, canal, points of the obelisks. */
class WingLights {
  private level = -1;
  private readonly lit: [MeshStandardMaterial, number][] = [];
  private readonly glows: [MeshBasicMaterial, Color][] = [];
  readonly mats: ShipMaterials;

  constructor(base: ShipMaterials) {
    this.mats = Object.fromEntries(
      (Object.entries(base) as [string, Material][]).map(([key, m]) => {
        const c = m.clone();
        if (c instanceof MeshStandardMaterial) this.lit.push([c, c.emissiveIntensity]);
        else if (c instanceof MeshBasicMaterial) this.glows.push([c, c.color.clone()]);
        return [key, c];
      }),
    ) as unknown as ShipMaterials;
  }

  /** Eases toward on or off; the first call snaps. */
  set(on: boolean): void {
    const want = on ? 1 : 0;
    this.level = this.level < 0 ? want : this.level + (want - this.level) * 0.03;
    for (const [m, k] of this.lit) m.emissiveIntensity = k * (0.04 + 0.96 * this.level);
    for (const [m, c] of this.glows) m.color.copy(c).multiplyScalar(0.05 + 0.95 * this.level);
  }
}

/** Order in which the wings wake: the two beside the approach first, then the flanks, then the north. */
const WAKING = [1, 2, 0, 3, 5, 4];

/** Routes of the traffic, by pairs: whatever flies on one side flies on the other, opposite. */
function routes(): Route[] {
  const orbit = (r: number, speed: number, phase: number, side: 1 | -1) => (t: number) => ({
    x: ENVERS.x + side * Math.cos(t * speed + phase) * r,
    y: ENVERS.y + Math.sin(t * speed + phase) * r,
  });
  return ([1, -1] as const).flatMap((s): Route[] => [
    ["shuttle", orbit(270, 0.12, 0.6, s)],
    ["shuttle", orbit(640, 0.08, 0, s)],
    ["shuttle", orbit(640, 0.08, 2.1, s)],
    ["freighter", orbit(1080, 0.05, 0.4, s)],
    ["patrol", orbit(1350, 0.1, 1.2, s)],
    ["patrol", orbit(1350, 0.1, 1.28, s)],
  ]);
}

export class Envers {
  readonly group = new Group();
  readonly spire: Spire;
  private readonly wings: WingLights[];
  private readonly pool: ShaderMaterial;
  private readonly beam: Object3D;
  private readonly lamps: Sprite[] = [];
  private readonly traffic: Traffic;

  constructor(glow: Texture, flameTex: Texture) {
    const mats = enversMats(701);
    const flame = flameMaterial(flameTex, VIOLET);
    const body = new Group();
    const wing = buildWing();
    this.wings = ENVERS_WINGS.map((a) => {
      const lights = new WingLights(mats);
      body.add(new Kit().place(wing, 0, 0, a).build(lights.mats, flame, U));
      return lights;
    });

    const k = new Kit();
    // The core: two hexagonal steps, a moat of light between them.
    k.post(0, 0, -11, 3, 16, "dark", 6);
    k.post(0, 0, -8, 1, 13, "hull", 6);
    k.ring(0, 0, -7.7, 14.2, 0.12, "glow", 6);
    // Two rings: broad walks from wing to wing, broken north and south; a thin one around, open to the approach.
    for (let i = 0; i < 6; i++) {
      const a = i * (TAU / 6);
      if (i === 1 || i === 4) continue;
      k.slab(arc(33, 2.4, a + 0.25, a + TAU / 6 - 0.25), -9.2, 0.8, "accent", 0.2);
      k.slab(arc(33, 0.3, a + 0.25, a + TAU / 6 - 0.25), -8.3, 0.15, "glow", 0);
    }
    const south = TAU / 4;
    k.slab(arc(60, 0.9, south + 0.16, south + TAU / 2 - 0.05, 48), -9.4, 0.7, "accent", 0.1);
    k.slab(arc(60, 0.9, south + TAU / 2 + 0.05, south + TAU - 0.16, 48), -9.4, 0.7, "accent", 0.1);
    // The quay, south, and the long jetty north, where the Vigilant is moored.
    k.box(-2.2, 2.2, 21, 14, -9, 1.2, "dark");
    for (const s of [-1, 1]) k.box(s * 3.6 - 0.4, s * 3.6 + 0.4, 23, 10, -8.6, 1, "accent");
    const end = (GHOST.y - ENVERS.y) / U + 3;
    beam(k, 0, -14, 0, end, 2.6, -9, 1, "dark");
    for (const s of [-1, 1]) beam(k, s * 0.9, -14, s * 0.9, end, 0.14, -7.9, 0.12, "glow");
    for (let y = -24; y > end + 4; y -= 8)
      for (const s of [-1, 1]) k.place(new Kit().post(0, 0, 0, 3, 0.5, "accent", 4, 0.2), s * 2.2, y, 0, -8);
    body.add(k.build(mats, flame, U));

    // Signs, blank: lit frames, nothing to sell.
    const panel = new MeshBasicMaterial({ color: hdr(VIOLET, 0.32) });
    const frame = new MeshStandardMaterial({ color: 0x1a1826, metalness: 0.9, roughness: 0.3 });
    for (const [x, y] of [
      [230, 560],
      [330, 860],
    ])
      for (const s of [-1, 1]) {
        const sign = new Group();
        const back = new Mesh(new PlaneGeometry(84, 42), frame);
        const face = new Mesh(new PlaneGeometry(76, 34), panel);
        face.position.z = 1;
        sign.add(back, face);
        sign.rotation.x = -1.05;
        sign.position.set(s * x, -30, y);
        // Undo the squash of the city: a sign keeps its proportions.
        sign.scale.y = 1 / SQUASH;
        body.add(sign);
      }

    // Approach: two straight lines of lamps leading north to the quay.
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1]) {
        const l = light(glow, VIOLET, 28);
        l.position.set(s * 4.5 * U, -7 * U, (31 + i * 5) * U);
        l.scale.y /= SQUASH;
        body.add(l);
        this.lamps.push(l);
      }
    body.scale.y = SQUASH;
    body.position.set(ENVERS.x, -96, ENVERS.y);
    this.group.add(body);

    const pool = buildPool(1080);
    pool.position.set(ENVERS.x, -210, ENVERS.y);
    this.pool = pool.material as ShaderMaterial;
    this.group.add(pool);

    // Materials of its own: it fades over the ship, and the city must not fade with it.
    this.spire = buildLantern(glow, enversMats(702), flame);
    this.beam = buildLighthouseBeam(VIOLET, 1500);
    this.beam.position.y = 19.8 * U;
    this.spire.group.add(this.beam);
    this.group.add(this.spire.group);

    this.traffic = new Traffic(routes(), mats, flame);
    this.group.add(this.traffic.group);
  }

  /** `awake`: missions of the chapter done, 0 to 7. */
  update(awake: number, time: number, cx: number, cz: number): void {
    this.pool.uniforms.uTime.value = time;
    // The Phare's beam, the other way round.
    this.beam.rotation.y = -time * 0.5;
    WAKING.forEach((w, i) => this.wings[w].set(i < awake));
    // The lamps run toward the quay.
    this.lamps.forEach((l, i) => {
      l.visible = Math.sin(time * 3 + Math.floor(i / 2) * 0.8) > -0.4;
    });
    this.traffic.group.visible = awake >= 7;
    if (awake >= 7) this.traffic.update(time, cx, cz);
  }
}

/** The city alone, at the origin, fully lit: the design catalogue. */
export function buildEnvers(glow: Texture, flameTex: Texture): Group {
  const c = new Envers(glow, flameTex);
  c.update(6, 0, ENVERS.x, ENVERS.y);
  c.group.position.set(-ENVERS.x, 0, -ENVERS.y);
  return new Group().add(c.group);
}
