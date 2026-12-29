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
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { ENVERS, GHOST, MIROIR, MIRROR_SENTINELS, SENTINEL_RING } from "../data/quest.ts";
import { FOES } from "../data/tuning.ts";
import { mirrorOpen, sentinelsLit } from "../game/progress.ts";
import type { GameState } from "../game/state.ts";
import { buildPhare, buildSentinel, type Phare } from "./abyss.ts";
import { flameMaterial, Kit, shipMaterials, type P2 } from "./kit.ts";
import { buildWholeCruiser } from "./ouest.ts";
import type { ShipModel } from "./ships.ts";
import { hullTextures } from "./textures.ts";

/** The Mirror (chapter 6): the Envers, the reflecting pool at its heart, reflections of the pilot's ship, prisms. */

const VIOLET = 0xc9b0ff;
const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/**
 * A copy of one of the pilot's ships with materials of its own: violet glass for a reflection, near black for
 * « L'Autre » and its decoy, which look the same.
 */
export function reflectModel(source: Object3D, dark: boolean): Object3D {
  const copy = source.clone();
  const done = new Map<Material, Material>();
  const recolour = (m: Material): Material => {
    const known = done.get(m);
    if (known) return known;
    const c = m.clone();
    if (c instanceof MeshStandardMaterial) {
      c.color.multiply(new Color(dark ? 0x4a4458 : 0xb09ae0));
      c.emissive.copy(hdr(VIOLET, dark ? 1.2 : 0.8));
      if (!dark) {
        c.transparent = true;
        c.opacity = 0.72;
      }
    } else if (c instanceof MeshBasicMaterial) c.color.copy(hdr(VIOLET, 2.2));
    done.set(m, c);
    return c;
  };
  copy.traverse((o) => {
    if (o instanceof Mesh) o.material = recolour(o.material as Material);
  });
  return copy;
}

/** Prism: a tall curved mirror on the +x side, held by three ribs to a bare crystal core. */
export function buildPrism(flameTex: Texture): ShipModel {
  const mats = shipMaterials({
    ...hullTextures("abyss", 661),
    accent: 0x3a2a5a,
    glow: VIOLET,
    hot: 0xf4ecff,
    glass: 0x5a4a8a,
  });
  const k = new Kit();
  const arc = (r0: number, r1: number, half: number): P2[] => {
    const at = (r: number, i: number): P2 => {
      const a = -half + (i / 12) * 2 * half;
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const n = Array.from({ length: 13 }, (_, i) => i);
    return [...n.map((i) => at(r1, i)), ...n.reverse().map((i) => at(r0, i))];
  };
  k.slab(arc(38, 46, FOES.prism.arc), -10, 26, "metal", 0.8);
  k.slab(arc(46.5, 48, FOES.prism.arc - 0.06), -6, 18, "glass", 0);
  k.slab(arc(38, 48, FOES.prism.arc), 17, 1.2, "glow", 0);
  for (const a of [-0.8, 0, 0.8]) {
    const [x, y] = [Math.cos(a), Math.sin(a)];
    for (let i = 1; i < 5; i++) k.ball(x * i * 8, y * i * 8, 2, 2.6, "dark");
  }
  k.post(0, 0, -10, 26, 13, "accent", 6, 5);
  k.ball(-6, 0, 6, 10, "glow");
  return { root: k.build(mats, flameMaterial(flameTex, VIOLET), FOES.prism.length / 100) };
}

/** Everything that stands in the Mirror. Shown once the Watcher is down, near the camera only. */
export class MirrorPlace {
  readonly group = new Group();
  private readonly envers: Phare;
  private readonly pool: ShaderMaterial;
  private readonly heart = new Group();
  private readonly ghost = new Group();
  private readonly ghostMats: MeshBasicMaterial;
  private readonly lamps: Sprite[] = [];

  constructor(glow: Texture, flameTex: Texture) {
    this.envers = buildPhare(glow, flameTex, ENVERS, VIOLET);
    this.group.add(this.envers.group);

    // The pool: a still silver disc under the flight plane, with slow ripples and a sharp rim.
    this.pool = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: hdr(VIOLET, 0.8) } },
      vertexShader: `varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vP; void main(){ float r = length(vP); float ripple = pow(0.5 + 0.5*sin(r*46.0 - uTime*1.1), 8.0) * 0.16; float sheen = 0.10 * smoothstep(0.25, 0.0, abs(vP.x*0.6 + vP.y*0.4 - 0.25*sin(uTime*0.13))); float rim = smoothstep(0.985, 0.995, r) * 0.9; gl_FragColor = vec4(uColor, (0.10 + ripple + sheen) * smoothstep(1.0, 0.7, r) + rim); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    });
    const disc = new Mesh(new CircleGeometry(SENTINEL_RING - 60, 96), this.pool);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(MIROIR.x, -40, MIROIR.y);
    this.heart.add(disc);
    MIRROR_SENTINELS.forEach((p) => {
      const { root } = buildSentinel(flameTex);
      root.position.set(p.x, -6, p.y);
      this.heart.add(root);
      const lamp = new Sprite(
        new SpriteMaterial({
          map: glow,
          color: hdr(0xffd27a, 3),
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      lamp.position.set(p.x, 34, p.y);
      this.heart.add(lamp);
      this.lamps.push(lamp);
    });
    this.group.add(this.heart);

    // The Vigilant, whole: an image, which the ship flies through.
    this.ghostMats = new MeshBasicMaterial({
      color: hdr(VIOLET, 0.5),
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const hull = buildWholeCruiser(flameTex, 2.4);
    hull.traverse((o) => {
      if (o instanceof Mesh) o.material = this.ghostMats;
    });
    this.ghost.add(hull);
    this.ghost.position.set(GHOST.x, -30, GHOST.y);
    this.ghost.rotation.y = 0.5;
    this.group.add(this.ghost);
  }

  update(s: GameState, time: number, cx: number, cz: number): void {
    const near = (x: number, y: number, r: number): boolean => Math.hypot(x - cx, y - cz) < r;
    this.group.visible = mirrorOpen(s.progress);
    if (!this.group.visible) return;
    this.envers.group.visible = near(ENVERS.x, ENVERS.y, 3600);
    // Its beam turns the other way.
    this.envers.beam.rotation.y = -time * 0.7;
    this.envers.lamp.visible = Math.sin(time * 1.4) < 0.6;
    this.heart.visible = near(MIROIR.x, MIROIR.y, 3600);
    this.pool.uniforms.uTime.value = time;
    const lit = sentinelsLit(s.progress);
    this.lamps.forEach((l, i) => {
      l.visible = i < lit;
      l.scale.setScalar(110 + 14 * Math.sin(time * 2 + (i * TAU) / 3));
    });
    this.ghost.visible = near(GHOST.x, GHOST.y, 3000);
    this.ghostMats.opacity = 0.2 + 0.05 * Math.sin(time * 1.7) + 0.03 * Math.sin(time * 11);
  }
}
