import {
  AdditiveBlending,
  Color,
  Group,
  type Object3D,
  Sprite,
  SpriteMaterial,
  type Texture,
  TorusGeometry,
  Mesh,
} from "three";
import { TAU } from "../core/math.ts";
import { CITADEL, LINE } from "../data/quest.ts";
import { HOLD } from "../data/tuning.ts";
import { flameMaterial, Kit, rotate, shipMaterials, type P2, type ShipMaterials } from "./kit.ts";
import { hullTextures } from "./textures.ts";

/** The Frontier: the Citadel, fortress of the line, and the relays held during mission 4.5. */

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

const citadelMats = (seed: number): ShipMaterials =>
  shipMaterials({
    ...hullTextures(
      "citadel",
      seed,
      (c) => {
        c.fillStyle = "rgba(198,40,40,.7)";
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          c.fillRect(Math.cos(a) * 30 - 1.5, Math.sin(a) * 30 - 1.5, 3, 3);
        }
      },
      (c, rng) => {
        for (let i = 0; i < 900; i++) {
          c.fillStyle = rng() < 0.8 ? "rgba(255,200,130,.85)" : "rgba(255,120,90,.85)";
          c.fillRect((rng() - 0.5) * 128, (rng() - 0.5) * 128, 0.5, 0.35);
        }
      },
    ),
    accent: 0x8a2a1a,
    glow: 0xffb74d,
    hot: 0xffe0b0,
    glass: 0x6a3a1a,
  });

export interface Citadel {
  group: Group;
  ring: Object3D;
  lights: Sprite[];
}

/**
 * La Citadelle: a hexagonal keep on a star-shaped bastion plate, six gun towers, a slowly turning sensor ring and
 * a lit dock to the south. About 520 u across.
 */
export function buildCitadel(glow: Texture, flameTex: Texture): Citadel {
  const mats = citadelMats(501);
  const flame = flameMaterial(flameTex, 0xffb74d);
  const U = 4;
  const k = new Kit();
  // Star bastion plate: twelve points.
  const star: P2[] = Array.from({ length: 12 }, (_, i) => {
    const r = i % 2 ? 46 : 62;
    const a = (i / 12) * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  k.slab(star, -10, 4, "dark", 1);
  const hex: P2[] = Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 32, Math.sin((i / 6) * TAU) * 32]);
  k.slab(hex, -6, 8, "hull", 1);
  const keep: P2[] = Array.from({ length: 6 }, (_, i) => [
    Math.cos((i / 6) * TAU + TAU / 12) * 18,
    Math.sin((i / 6) * TAU + TAU / 12) * 18,
  ]);
  k.slab(keep, 2, 9, "accent", 0.8);
  k.post(0, 0, 11, 8, 6, "metal", 12, 4);
  k.ball(0, 0, 20, 3, "glow");
  // Gun towers on the six outer points.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const [x, y] = rotate([[58, 0]], a)[0];
    k.post(x, y, -6, 8, 6, "hull", 10, 5);
    k.box(x - 2, x + 2, y, 3, 2, 2.4, "metal");
    k.tube(x, x + 10, y, 3.4, 0.9, "metal", 6);
    k.ball(x, y, 3.2, 1.2, "hot");
  }
  // South dock: a long jetty.
  k.box(-3, 3, 0, 6, -9, 2, "dark");
  for (const s of [-1, 1]) k.box(62, 74, s * 4.5, 1.6, -8, 1.6, "hull");
  const body = k.build(mats, flame, U);
  body.rotation.y = Math.PI / 2;
  const g = new Group();
  g.add(body);
  const ring = new Group();
  const tube = new TorusGeometry(40 * U, 1.1 * U, 8, 96);
  tube.rotateX(Math.PI / 2);
  ring.add(new Mesh(tube, mats.metal));
  const lit = new TorusGeometry(40 * U, 0.25 * U, 4, 96);
  lit.rotateX(Math.PI / 2);
  lit.translate(0, 1.2 * U, 0);
  ring.add(new Mesh(lit, mats.glow));
  ring.position.y = 2 * U;
  g.add(ring);
  const lights: Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const l = light(glow, i % 2 ? 0xffb74d : 0xff5a3a, 46);
    l.position.set(Math.cos(a) * 58 * U, 6 * U, Math.sin(a) * 58 * U);
    g.add(l);
    lights.push(l);
  }
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      const l = light(glow, 0xffb74d, 20);
      l.position.set(s * 5 * U, -5 * U, (78 + i * 10) * U);
      g.add(l);
      lights.push(l);
    }
  const crown = light(glow, 0xffb74d, 140);
  crown.position.set(0, 24 * U, 0);
  g.add(crown);
  lights.push(crown);
  g.position.set(CITADEL.x, -40, CITADEL.y);
  return { group: g, ring, lights };
}

export interface LineRelay {
  group: Group;
  field: Mesh;
  lamp: Sprite;
  pylons: Object3D;
}

/** A relay of the line: four pylons around a hub, with a dashed field ring that lights up once held. */
export function buildLineRelays(glow: Texture, flameTex: Texture): LineRelay[] {
  const mats = citadelMats(511);
  const flame = flameMaterial(flameTex, 0xffb74d);
  return LINE.map((p) => {
    const k = new Kit();
    k.post(0, 0, -8, 10, 12, "dark", 8, 9);
    k.post(0, 0, 2, 26, 3, "metal", 8, 2);
    k.ball(0, 0, 29, 4, "accent");
    const pylons = new Kit();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + TAU / 8;
      const [x, y] = rotate([[70, 0]], a)[0];
      pylons.post(x, y, -6, 22, 4, "hull", 6, 2.4);
      pylons.ball(x, y, 17, 2.4, "hot");
    }
    const g = new Group();
    g.add(k.build(mats, flame, 1));
    const py = pylons.build(mats, flame, 1);
    g.add(py);
    const ring = new TorusGeometry(HOLD.radius, 3, 4, 128);
    ring.rotateX(Math.PI / 2);
    const field = new Mesh(ring, mats.glow);
    field.position.y = -4;
    g.add(field);
    const lamp = light(glow, 0xffb74d, 60, 2);
    lamp.position.y = 34;
    g.add(lamp);
    g.position.set(p.x, 0, p.y);
    return { group: g, field, lamp, pylons: py };
  });
}
