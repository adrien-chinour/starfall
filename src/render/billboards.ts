import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { type Ad, type AdId, ADS, type Billboard, BILLBOARDS, type PropKind } from "../data/billboards.ts";
import { shipClass } from "../data/ships.ts";
import { rockGeometry } from "./scenery.ts";
import { buildPlayer } from "./ships.ts";

/** Panel, u at size 1. */
const W = 150;
const H = 76;
/** Height of the panel's centre: its top edge stays under the ships that fly over. */
const CENTRE = -50;
/** How far the panel leans back, rad: it stands up like a roadside sign, yet reads from the camera above. */
const LEAN = 0.58;
/** Signs are built, and drawn, within this distance of the camera. */
const DRAW_RANGE = 1300;

const hdr = (hex: string | number, k: number) => new Color(hex).multiplyScalar(k);
const std = (color: number | string, metalness = 0.1, roughness = 0.5) =>
  new MeshStandardMaterial({ color, metalness, roughness });
/** Painted prop: lit by itself a little, so that it stays bright on the night side. */
const paint = (color: number | string, glow = 0.35, roughness = 0.45) =>
  new MeshStandardMaterial({
    color,
    metalness: 0.05,
    roughness,
    emissive: new Color(color),
    emissiveIntensity: glow * 0.5,
  });

const at = <G extends BufferGeometry>(g: G, x: number, y: number, z: number): G => {
  g.translate(x, y, z);
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => at(new BoxGeometry(w, h, d), x, y, z);

function merged(list: BufferGeometry[], mat: Material): Mesh {
  const g = mergeGeometries(
    list.map((x) => (x.index ? x.toNonIndexed() : x)),
    false,
  );
  if (!g) throw new Error("empty sign part");
  return new Mesh(g, mat);
}

/** The screen: title and slogan on the left two thirds, a halo on the right one, behind the prop. */
function screenTexture(ad: Ad): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, ad.bg[0]);
    bg.addColorStop(1, ad.bg[1]);
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 512);
    // Sunburst behind the prop.
    g.save();
    g.translate(830, 250);
    g.fillStyle = "rgba(255,255,255,.10)";
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 900, a, a + TAU / 28);
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,.16)";
    g.beginPath();
    g.arc(0, 0, 165, 0, TAU);
    g.fill();
    g.restore();
    const text = (s: string, y: number, size: number, max: number, color: string, weight: number) => {
      g.font = `${weight} ${size}px Rajdhani, sans-serif`;
      const w = g.measureText(s).width;
      if (w > max) g.font = `${weight} ${Math.floor((size * max) / w)}px Rajdhani, sans-serif`;
      g.fillStyle = color;
      g.fillText(s, 48, y);
    };
    g.textBaseline = "alphabetic";
    g.shadowColor = "rgba(0,0,0,.35)";
    g.shadowBlur = 10;
    text(ad.title.toUpperCase(), 190, 150, 640, ad.ink, 700);
    g.shadowBlur = 0;
    g.fillStyle = ad.sub;
    g.fillRect(50, 228, 150, 12);
    ad.lines.forEach((l, i) => text(l, 320 + i * 84, 76, 610, ad.sub, 700));
    tex.needsUpdate = true;
  };
  draw();
  // The game's fonts may still be loading: draw again once they are in.
  void document.fonts?.ready.then(draw);
  return tex;
}

/** The product, some 40 u across, standing on the shelf. */
function buildProp(kind: PropKind, flame: Texture): Group {
  const g = new Group();
  const add = (geo: BufferGeometry, mat: Material) => g.add(new Mesh(geo, mat));
  if (typeof kind === "object") {
    const model = buildPlayer(flame, kind.ship).root;
    model.traverse((c) => {
      if (c.name === "flame") c.visible = false;
    });
    const holder = new Group();
    holder.add(model);
    holder.scale.setScalar(50 / shipClass(kind.ship).length);
    holder.rotation.z = 0.35;
    g.add(holder);
    return g;
  }
  if (kind === "donut") {
    const ring = new Group();
    ring.add(new Mesh(new TorusGeometry(13, 6.6, 16, 40), paint(0xd9954a, 0.25)));
    const icing = new TorusGeometry(13, 6.9, 16, 40);
    icing.scale(1, 1, 0.8);
    ring.add(new Mesh(at(icing, 0, 0, 1.8), paint(0xff7ec0, 0.45, 0.25)));
    const rng = mulberry32(5);
    const colors = [0xffffff, 0xffe14a, 0x5ff2d6, 0x7a5cff];
    const bits: BufferGeometry[][] = colors.map(() => []);
    for (let i = 0; i < 44; i++) {
      const a = rng() * TAU;
      const b = 0.5 + rng() * 2.1;
      const r = 13 + Math.cos(b) * 6.8;
      const s = new CapsuleGeometry(0.55, 2.2, 2, 6);
      s.rotateZ(rng() * TAU);
      bits[i % 4].push(at(s, Math.cos(a) * r, Math.sin(a) * r, 1.8 + Math.sin(b) * 5.7));
    }
    bits.forEach((b, i) => ring.add(merged(b, paint(colors[i], 0.6))));
    ring.rotation.x = -0.45;
    g.add(ring);
  } else if (kind === "noodles") {
    add(at(new CylinderGeometry(17, 9, 15, 28), 0, -5, 0), paint(0xffffff, 0.2));
    add(at(new CylinderGeometry(17.3, 15.6, 4, 28), 0, -1, 0), paint(0xd8322a, 0.4));
    add(at(new CylinderGeometry(15.6, 15.6, 1, 28), 0, 2.6, 0), paint(0xb5651d, 0.3));
    const rolls: BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const t = new TorusGeometry(4 + (i % 3) * 1.6, 1.1, 6, 20);
      t.rotateX(Math.PI / 2 + (i % 2 ? 0.35 : -0.3));
      rolls.push(at(t, Math.cos(i * 2.4) * 6, 4.2 + (i % 3) * 0.8, Math.sin(i * 2.4) * 6));
    }
    g.add(merged(rolls, paint(0xffdf7a, 0.45)));
    add(at(new SphereGeometry(4, 14, 10), 8, 4.5, 6), paint(0xfff6e6, 0.4));
    const sticks: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const c = new CylinderGeometry(0.7, 0.9, 36, 6);
      c.rotateZ(-0.75);
      sticks.push(at(c, 9, 14, s * 2 - 4));
    }
    g.add(merged(sticks, paint(0x8a4b1f, 0.35)));
  } else if (kind === "mug") {
    add(at(new CylinderGeometry(12, 10.5, 24, 28), 0, -2, 0), paint(0xffb347, 0.35));
    add(at(new CylinderGeometry(10.6, 10.6, 1, 28), 0, 10.2, 0), paint(0x2a1206, 0.2));
    add(at(new TorusGeometry(7, 2, 10, 24), 13, -2, 0), paint(0xffb347, 0.35));
    const steam: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++)
      steam.push(
        at(new SphereGeometry(1 + (i % 3) * 0.8, 10, 8), Math.sin(i * 1.3) * 5, 13 + i * 1.6, Math.cos(i * 1.7) * 4),
      );
    g.add(merged(steam, paint(0xffffff, 0.6)));
  } else if (kind === "heart") {
    const m = paint(0xff3b7f, 0.55, 0.25);
    for (const s of [-1, 1]) {
      const lobe = new CapsuleGeometry(8.6, 16, 8, 20);
      lobe.rotateZ(s * 0.72);
      add(at(lobe, s * 6, 0, 0), m);
    }
    const orbit = new TorusGeometry(24, 0.9, 6, 48);
    orbit.rotateX(1.2);
    add(orbit, paint(0xffd1ec, 0.9));
    add(at(new SphereGeometry(2.6, 12, 8), 24, 0, 0), paint(0x5ff2d6, 0.9));
  } else if (kind === "umbrella") {
    const n = 8;
    for (let i = 0; i < n; i++)
      add(
        new SphereGeometry(21, 6, 10, (i / n) * TAU, TAU / n, 0, Math.PI * 0.4).translate(0, -4, 0),
        paint(i % 2 ? 0xffffff : 0x2f9fe8, 0.4),
      );
    g.children.forEach((c) => (((c as Mesh).material as MeshStandardMaterial).side = 2));
    add(at(new CylinderGeometry(0.9, 0.9, 32, 8), 0, 0, 0), paint(0xe9b65a, 0.4));
    const hook = new TorusGeometry(3.4, 0.9, 6, 14, Math.PI);
    hook.rotateZ(Math.PI);
    add(at(hook, 3.4, -16, 0), paint(0xe9b65a, 0.4));
  } else if (kind === "tank") {
    for (const s of [-1, 1]) {
      add(at(new CapsuleGeometry(7, 20, 8, 20), s * 8, -1, 0), paint(s > 0 ? 0x33e0c4 : 0xf4f7f8, 0.35, 0.25));
      add(at(new CylinderGeometry(2, 2, 5, 10), s * 8, 18, 0), std(0xb9c2cc, 0.9, 0.3));
    }
    g.add(merged([box(32, 2.4, 15, 0, 5, 0), box(32, 2.4, 15, 0, -8, 0)], paint(0xffc53d, 0.4)));
    const hose = new TorusGeometry(8, 1.1, 8, 20, Math.PI);
    add(at(hose, 0, 19.5, 0), paint(0x20262e, 0.2));
  } else if (kind === "moon") {
    const list: BufferGeometry[] = [];
    // A crescent: spheres along an arc, thick in the middle.
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const a = 0.7 + t * (TAU - 2.6);
      list.push(at(new SphereGeometry(1.2 + Math.sin(t * Math.PI) * 6, 12, 10), Math.cos(a) * 13, Math.sin(a) * 13, 0));
    }
    g.add(merged(list, paint(0xffe48a, 0.55)));
    const z: BufferGeometry[] = [];
    for (const [x, y, s] of [
      [5, 2, 1],
      [12, 11, 1.4],
    ]) {
      z.push(box(6 * s, 1.4 * s, 2, x, y + 3 * s, 0), box(6 * s, 1.4 * s, 2, x, y - 3 * s, 0));
      const d = new BoxGeometry(7.6 * s, 1.4 * s, 2);
      d.rotateZ(0.85);
      z.push(at(d, x, y, 0));
    }
    g.add(merged(z, paint(0xc9d4ff, 0.9)));
  } else if (kind === "pin") {
    const cone = new ConeGeometry(11.4, 24, 28);
    cone.rotateX(Math.PI);
    const m = paint(0xe5322a, 0.5, 0.25);
    add(at(cone, 0, -7, 0), m);
    add(at(new SphereGeometry(13, 24, 16), 0, 9, 0), m);
    add(at(new SphereGeometry(6.4, 18, 12), 0, 9, 8.6), paint(0xffffff, 0.6));
    add(at(new SphereGeometry(6.4, 18, 12), 0, 9, -8.6), paint(0xffffff, 0.6));
  } else {
    // Spray can.
    add(at(new CylinderGeometry(9, 9, 26, 26), 0, -5, 0), paint(0xe0671c, 0.35, 0.3));
    add(at(new CylinderGeometry(9.2, 9.2, 8, 26), 0, -5, 0), paint(0xfff0dc, 0.5));
    add(at(new CylinderGeometry(5, 9, 4, 26), 0, 10, 0), std(0xc4ccd4, 0.9, 0.3));
    add(at(new CylinderGeometry(3.4, 3.4, 6, 14), 0, 15, 0), paint(0xffffff, 0.4));
    const mist: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++)
      mist.push(
        at(
          new SphereGeometry(0.9 + i * 0.28, 8, 6),
          6 + i * 2,
          16 + Math.sin(i * 2.2) * i * 0.6,
          Math.cos(i * 2.7) * i * 0.6,
        ),
      );
    g.add(merged(mist, paint(0xffd58a, 0.8)));
  }
  return g;
}

export interface Sign {
  group: Group;
  prop: Group;
  screen: MeshBasicMaterial;
}

const steel = std(0x39424e, 0.8, 0.42);
const dark = std(0x171d26, 0.75, 0.5);
const hazard = paint(0xf2a51f, 0.2);
const solar = new MeshStandardMaterial({
  color: 0x0c2350,
  metalness: 0.15,
  roughness: 0.7,
  emissive: new Color(0x123a8a),
  emissiveIntensity: 0.4,
});
const lamp = new MeshBasicMaterial({ color: hdr(0xfff1cf, 1.4), toneMapped: false });
const stone = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.1, flatShading: true });

const screens = new Map<AdId, Texture>();

/** One sign, centred on its place in the flight plane, facing the camera (south, +z). */
export function buildBillboard(ad: AdId, base: Billboard["base"], flame: Texture, worn = false): Sign {
  const def: Ad = ADS[ad];
  const group = new Group();
  const map = screens.get(ad) ?? screenTexture(def);
  screens.set(ad, map);

  // The panel: a deep casing, the screen set in it, a lit tube around, lamps on arms along the top, a truss behind.
  const panel = new Group();
  panel.position.y = CENTRE;
  panel.rotation.x = -LEAN;
  if (worn) panel.rotation.z = 0.09;
  group.add(panel);
  const screen = new MeshBasicMaterial({ map, color: new Color(0.8, 0.8, 0.8), toneMapped: false });
  const face = new Mesh(new PlaneGeometry(W, H), screen);
  face.position.z = 0.4;
  panel.add(face);
  const e = 5;
  panel.add(
    merged(
      [
        box(W + e * 2, H + e * 2, 9, 0, 0, -4.8),
        box(W + e * 2, e, 7, 0, H / 2 + e / 2, 2),
        box(W + e * 2, e, 7, 0, -H / 2 - e / 2, 2),
        box(e, H, 7, -W / 2 - e / 2, 0, 2),
        box(e, H, 7, W / 2 + e / 2, 0, 2),
      ],
      dark,
    ),
  );
  const tube = new MeshBasicMaterial({ color: hdr(def.sub, 0.85), toneMapped: false });
  const y = H / 2 + e / 2;
  const x = W / 2 + e / 2;
  panel.add(
    merged(
      [
        box(W + e, 1.2, 1.2, 0, y, 6.2),
        box(W + e, 1.2, 1.2, 0, -y, 6.2),
        box(1.2, H + e, 1.2, -x, 0, 6.2),
        box(1.2, H + e, 1.2, x, 0, 6.2),
      ],
      tube,
    ),
  );
  const arms: BufferGeometry[] = [];
  const bulbs: BufferGeometry[] = [];
  for (const ax of [-54, -18, 18, 54]) {
    arms.push(box(1.6, 1.6, 20, ax, y + 4, 8), box(8, 3.4, 5, ax, y + 3.4, 18));
    bulbs.push(box(6.6, 0.9, 3.8, ax, y + 1.4, 18));
  }
  for (let i = 0; i < 6; i++) {
    const strut = new BoxGeometry(2.4, 40, 2.4);
    strut.rotateZ(i % 2 ? 0.72 : -0.72);
    arms.push(at(strut, -62 + i * 25, 0, -14));
  }
  arms.push(box(W, 3, 3, 0, 16, -14), box(W, 3, 3, 0, -16, -14));
  panel.add(merged(arms, steel), merged(bulbs, lamp));

  // The shelf, in front of the right third, and what it sells.
  const shelfY = CENTRE - 27;
  const shelf = new Group();
  shelf.position.set(47, shelfY, 24);
  shelf.add(merged([at(new CylinderGeometry(19, 16, 5, 28), 0, 0, 0), box(9, 5, 30, 0, -3, -14)], dark));
  const rim = new TorusGeometry(18.6, 0.8, 6, 40);
  rim.rotateX(Math.PI / 2);
  shelf.add(new Mesh(at(rim, 0, 2.7, 0), tube));
  group.add(shelf);
  // Flat products lean back like the panel, so that the camera above sees their face, not their edge.
  const flat = def.prop === "moon" || def.prop === "heart" || def.prop === "pin" || def.prop === "spray";
  const prop = buildProp(def.prop, flame);
  const stand = new Group();
  stand.position.set(47, shelfY + 24, 24);
  if (flat) stand.rotation.x = -0.75;
  stand.add(prop);
  group.add(stand);

  // What carries it all.
  const floor = base === "mast" ? -150 : -108;
  const legs: BufferGeometry[] = [];
  for (const lx of [-50, 0, 50]) {
    legs.push(box(5, CENTRE - floor, 5, lx, (CENTRE + floor) / 2, -12));
    const brace = new BoxGeometry(3, 58, 3);
    brace.rotateX(0.6);
    legs.push(at(brace, lx, floor + 24, -28));
  }
  legs.push(box(108, 4, 4, 0, floor + 16, -12));
  group.add(merged(legs, steel));
  if (base === "rock") {
    const rock = rockGeometry(ad.length * 13 + 7);
    rock.scale(88, 34, 56);
    group.add(new Mesh(at(rock, 0, floor - 14, -10), stone));
  } else {
    const deck = new CylinderGeometry(base === "mast" ? 60 : 72, base === "mast" ? 66 : 58, 9, 8);
    deck.scale(1, 1, 0.62);
    group.add(new Mesh(at(deck, 0, floor - 4, -8), dark));
    const edge: BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) edge.push(box(11, 1.2, 5, -56 + i * 16, floor + 1, 27));
    group.add(merged(edge, hazard));
  }
  if (base === "buoy") {
    for (const s of [-1, 1]) {
      const wing = [0, 1].map((i) => box(26, 1.6, 40, s * (98 + i * 29), floor, -8));
      group.add(merged(wing, solar));
      group.add(merged([box(80, 2.4, 3, s * 100, floor - 1.6, -8)], steel));
    }
    const jets: BufferGeometry[] = [];
    for (const [jx, jz] of [
      [-44, 14],
      [44, 14],
    ])
      jets.push(at(new SphereGeometry(3, 10, 8), jx, floor + 3, jz));
    group.add(merged(jets, tube));
  }
  return { group, prop, screen };
}

/** All the signs of the system: each is built the first time the camera comes near, then only drawn nearby. */
export class Billboards {
  readonly group = new Group();
  private signs: (Sign | null)[] = BILLBOARDS.map(() => null);
  private flame: Texture;

  constructor(flame: Texture) {
    this.flame = flame;
  }

  update(time: number, cx: number, cz: number): void {
    BILLBOARDS.forEach((b, i) => {
      const on = Math.abs(b.x - cx) < DRAW_RANGE && Math.abs(b.y - cz) < DRAW_RANGE;
      let s = this.signs[i];
      if (!s && on) {
        s = this.signs[i] = buildBillboard(b.ad, b.base, this.flame, b.worn);
        s.group.position.set(b.x, 0, b.y);
        s.group.rotation.y = b.turn;
        s.group.scale.setScalar(b.size);
        this.group.add(s.group);
      }
      if (!s) return;
      s.group.visible = on;
      if (!on) return;
      s.prop.rotation.y = Math.sin(time * 0.7 + i) * 0.7;
      if (b.base !== "mast") {
        s.group.position.y = Math.sin(time * 0.6 + i * 1.7) * 2.5 - 2.5;
        s.group.rotation.z = Math.sin(time * 0.4 + i) * 0.02;
      }
      if (b.worn) {
        // A tired screen: mostly on, with short dips.
        const n = Math.sin(time * 7.3 + i) + Math.sin(time * 17.9 + i * 3) + Math.sin(time * 2.1 + i);
        s.screen.color.setScalar(n > 1.9 ? 0.25 : n > 1.5 ? 0.5 : 0.76);
      }
    });
  }
}
