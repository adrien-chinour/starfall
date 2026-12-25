import {
  AdditiveBlending,
  Color,
  Group,
  Mesh,
  type Object3D,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { BEACONS, FORGE } from "../data/quest.ts";
import type { Cloud } from "../game/world.ts";
import { FORGE_RADIUS } from "../game/world.ts";
import { flameMaterial, Kit, rotate, shipMaterials, type ShipMaterials } from "./kit.ts";
import { hullTextures, smokeTexture } from "./textures.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/**
 * Ash clouds: each one a cluster of soft puffs, some below the ships and some above, so that flying through
 * one hides the field around. Only clouds near the camera are drawn.
 */
export class AshClouds {
  readonly group = new Group();
  private items: { cloud: Cloud; group: Group; puffs: Sprite[] }[] = [];

  constructor(clouds: readonly Cloud[]) {
    const textures = [smokeTexture(401), smokeTexture(409), smokeTexture(419)];
    for (const cloud of clouds) {
      const rng = mulberry32(cloud.seed);
      const group = new Group();
      const puffs: Sprite[] = [];
      const n = 7 + Math.floor(cloud.r / 110);
      for (let i = 0; i < n; i++) {
        const a = rng() * TAU;
        const d = Math.sqrt(rng()) * cloud.r * 0.75;
        const above = rng() < 0.35;
        const warm = rng();
        const s = new Sprite(
          new SpriteMaterial({
            map: textures[i % 3],
            color: new Color().setRGB(0.42 + warm * 0.12, 0.33 + warm * 0.06, 0.28),
            transparent: true,
            opacity: above ? 0.32 : 0.5,
            depthWrite: false,
          }),
        );
        s.material.rotation = rng() * TAU;
        const size = cloud.r * (0.7 + rng() * 0.6);
        s.scale.set(size, size, 1);
        s.position.set(Math.cos(a) * d, above ? 30 + rng() * 40 : -40 - rng() * 60, Math.sin(a) * d);
        s.renderOrder = above ? 5 : -1;
        s.userData.spin = (rng() - 0.5) * 0.04;
        group.add(s);
        puffs.push(s);
      }
      // A few embers glowing inside.
      for (let i = 0; i < 3; i++) {
        const a = rng() * TAU;
        const d = rng() * cloud.r * 0.6;
        const e = new Sprite(
          new SpriteMaterial({
            map: textures[0],
            color: hdr(0xff6a2a, 0.5),
            blending: AdditiveBlending,
            depthWrite: false,
            opacity: 0.5,
          }),
        );
        e.scale.setScalar(cloud.r * 0.35);
        e.position.set(Math.cos(a) * d, -20, Math.sin(a) * d);
        group.add(e);
      }
      group.position.set(cloud.x, 0, cloud.y);
      this.group.add(group);
      this.items.push({ cloud, group, puffs });
    }
  }

  update(dt: number, cx: number, cz: number): void {
    for (const it of this.items) {
      const near = Math.abs(it.cloud.x - cx) < 2400 + it.cloud.r && Math.abs(it.cloud.y - cz) < 2400 + it.cloud.r;
      it.group.visible = near;
      if (!near) continue;
      for (const p of it.puffs) p.material.rotation += (p.userData.spin as number) * dt;
    }
  }
}

const relicMats = (): ShipMaterials =>
  shipMaterials({
    ...hullTextures("lumen", 331),
    accent: 0x2f5a5a,
    glow: 0x5ff2d6,
    hot: 0xd8fff6,
    glass: 0x1a6a6a,
  });

export interface Beacon {
  group: Group;
  ring: Object3D;
  lamp: Sprite;
  beam: Sprite;
  dim: Sprite;
}

/** A beacon of the old Lumen network: tripod mast, a ring and a lamp, dark until lit by mission 3.4. */
export function buildBeacons(glow: Texture, flameTex: Texture): Beacon[] {
  const mats = relicMats();
  const flame = flameMaterial(flameTex, 0x5ff2d6);
  return BEACONS.map((b) => {
    const k = new Kit();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      k.slab(
        rotate(
          [
            [6, -3],
            [40, -2],
            [44, 0],
            [40, 2],
            [6, 3],
          ],
          a,
        ),
        -8,
        4,
        "dark",
        0.6,
      );
    }
    k.post(0, 0, -6, 6, 12, "hull", 12, 10);
    k.post(0, 0, 0, 40, 3.4, "metal", 8, 2.2);
    k.post(0, 0, 40, 4, 7, "accent", 12, 5);
    const g = new Group();
    g.add(k.build(mats, flame, 1));
    const r = new Kit();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      r.box(-3, 3, 0, 2, 0, 2, "hull");
      r.slab(
        rotate(
          [
            [20, -6],
            [24, -6],
            [24, 6],
            [20, 6],
          ],
          a,
        ),
        0,
        2,
        "dark",
        0.3,
      );
    }
    const ring = r.build(mats, flame, 1);
    ring.position.y = 30;
    g.add(ring);
    const lamp = new Sprite(
      new SpriteMaterial({
        map: glow,
        color: hdr(0x5ff2d6, 3),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    lamp.scale.setScalar(90);
    lamp.position.y = 48;
    const beam = new Sprite(
      new SpriteMaterial({
        map: glow,
        color: hdr(0x5ff2d6, 0.8),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    beam.scale.setScalar(620);
    beam.position.y = 20;
    const dim = new Sprite(
      new SpriteMaterial({
        map: glow,
        color: hdr(0xff3b2a, 2.4),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    dim.scale.setScalar(26);
    dim.position.y = 46;
    g.add(lamp, beam, dim);
    g.position.set(b.x, -10, b.y);
    return { group: g, ring, lamp, beam, dim };
  });
}

export interface Forge {
  group: Group;
  dome: Mesh;
  vents: Sprite[];
}

/** The Forge: an asteroid gutted into a foundry, smelter towers, molten seams, and a shield dome over it. */
export function buildForge(glow: Texture, flameTex: Texture): Forge {
  const mats = shipMaterials({
    ...hullTextures("cinder", 343, undefined, (c, rng) => {
      for (let i = 0; i < 40; i++) {
        c.lineWidth = 0.4 + rng() * 0.8;
        c.beginPath();
        let x = (rng() - 0.5) * 110;
        let y = (rng() - 0.5) * 110;
        c.moveTo(x, y);
        for (let j = 0; j < 5; j++) {
          x += (rng() - 0.5) * 18;
          y += (rng() - 0.5) * 18;
          c.lineTo(x, y);
        }
        c.stroke();
      }
    }),
    accent: 0x6a3a22,
    glow: 0xff8a2a,
    hot: 0xffc46a,
    glass: 0x5a1a08,
  });
  const S = FORGE_RADIUS / 50;
  const k = new Kit();
  const rng = mulberry32(51);
  k.ball(0, 0, -20, 50, "dark", 0.55);
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU;
    const d = 18 + rng() * 26;
    k.ball(Math.cos(a) * d, Math.sin(a) * d, -14, 12 + rng() * 10, rng() < 0.5 ? "hull" : "dark", 0.6);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const d = 22 + (i % 2) * 8;
    const h = 14 + rng() * 14;
    k.post(Math.cos(a) * d, Math.sin(a) * d, 2, h, 4, "accent", 10, 3);
    k.ball(Math.cos(a) * d, Math.sin(a) * d, 2 + h, 2.4, "hot");
  }
  k.post(0, 0, 4, 22, 9, "dark", 12, 6);
  k.post(0, 0, 26, 3, 11, "metal", 12, 11);
  k.ball(0, 0, 30, 5, "hot", 0.7);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU - 1.9;
    k.slab(
      rotate(
        [
          [40, -2],
          [62, -1.4],
          [62, 1.4],
          [40, 2],
        ],
        a,
      ),
      -4,
      2,
      "metal",
      0.3,
    );
  }
  const g = new Group();
  g.add(k.build(mats, flameMaterial(flameTex, 0xff8a2a), S));
  const vents: Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const d = (22 + (i % 2) * 8) * S;
    const v = new Sprite(
      new SpriteMaterial({
        map: glow,
        color: hdr(0xff7a2a, 2.2),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    v.scale.setScalar(60);
    v.position.set(Math.cos(a) * d, 40 * S, Math.sin(a) * d);
    g.add(v);
    vents.push(v);
  }
  const dome = new Mesh(
    new SphereGeometry(1, 40, 24, 0, TAU, 0, Math.PI / 2),
    new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: hdr(0xff8a2a, 1) } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0-abs(dot(vN,vV)), 3.0); float hex = 0.5 + 0.5*sin(vP.x*40.0 + uTime*1.5) * sin(vP.z*40.0 - uTime); float a = (0.025 + 0.1*hex) * f; gl_FragColor = vec4(uColor, a); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  dome.scale.set(520, 260, 520);
  g.add(dome);
  g.position.set(FORGE.x, -30, FORGE.y);
  return { group: g, dome, vents };
}
