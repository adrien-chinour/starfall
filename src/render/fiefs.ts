import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import type { FiefId } from "../data/quest.ts";
import { FIEF, FIEFS } from "../data/regions.ts";
import { fiefName, holds } from "../game/fiefs.ts";
import type { GameState } from "../game/state.ts";
import { flameMaterial, Kit, rotate, shipMaterials, sym, type P2 } from "./kit.ts";
import { bannerTexture, hullTextures } from "./textures.ts";

/**
 * The Rust's four posts: the same scrap bastion bristling with spikes, each around its own landmark. Lamps and banners
 * burn orange in the Rust's hands, cyan in the pilot's.
 */

const RUST = 0xff5a1e;
const OURS = 0x4fc3f7;
const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

const rect = (x0: number, x1: number, w: number): P2[] => [
  [x0, -w],
  [x1, -w],
  [x1, w],
  [x0, w],
];

/** A crooked spike of welded plates, its foot at the origin, pointing to +x. */
const spike = (l: number, w: number, bend: number): P2[] => [
  [-4, -w],
  [l * 0.45, -w * 0.8 + bend * 0.5],
  [l, bend],
  [l * 0.5, w * 0.55 + bend * 0.5],
  [-4, w],
];

function bastion(k: Kit, seed: number): void {
  const rng = mulberry32(seed);
  const n = 9;
  const wall = (r: number, wobble: number): P2[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU + 0.2;
      const d = r + (rng() - 0.5) * wobble;
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
  k.slab(wall(34, 9), -10, 8, "dark", 1);
  k.slab(wall(26, 6), -2, 6, "hull", 0.8);
  // Spikes all around, except to the south where ships dock.
  for (let i = 0; i < 13; i++) {
    const a = Math.PI / 2 + 0.62 + (i / 12) * (TAU - 1.24) + (rng() - 0.5) * 0.12;
    const l = 15 + rng() * 17;
    const s = new Kit().slab(spike(l, 2.6 + rng() * 1.6, (rng() - 0.5) * 8), 0, 3, i % 3 ? "metal" : "accent", 0.4);
    k.place(s, Math.cos(a) * 29, Math.sin(a) * 29, a, -8 + rng() * 5);
  }
  // Patched plates, tanks and crates on the deck.
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU;
    const d = 15 + rng() * 9;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (y > 14) continue;
    if (i % 3 === 0) k.post(x, y, 4, 4 + rng() * 5, 2.4 + rng() * 1.6, "hull", 10);
    else
      k.place(
        new Kit().box(-3, 3, 0, 3 + rng() * 3, 0, 2 + rng() * 4, i % 2 ? "accent" : "dark"),
        x,
        y,
        rng() * TAU,
        4,
      );
  }
  // South dock: two crooked jetties around the berth.
  for (const s of [-1, 1]) {
    k.place(new Kit().slab(rect(0, 40, 1.8), 0, 2.5, "metal", 0.3), s * 12, 22, Math.PI / 2 - s * 0.07, -9);
    for (let i = 0; i < 3; i++) k.box(s * 10 - 2, s * 10 + 2, 34 + i * 11, 1.2, -7, 1.4, "accent");
  }
}

const LANDMARK: Record<FiefId, (k: Kit) => void> = {
  /** Two claws of an old lock gate, closing over the deck. */
  ecluse: (k) => {
    for (const s of [-1, 1] as const) {
      const claw: P2[] = [
        [0, 6],
        [16, 11],
        [24, 25],
        [18, 40],
        [4, 47],
        [11, 36],
        [13, 26],
        [8, 17],
        [-2, 13],
      ];
      const pts = claw.map(([x, y]) => [s * (x + 8), 14 - y] as P2);
      k.slab(s > 0 ? pts : [...pts].reverse(), 5, 8, "hull", 1);
      k.slab(
        (s > 0 ? pts : [...pts].reverse()).map(([x, y]) => [x * 0.96, y * 0.96] as P2),
        13,
        2,
        "accent",
        0.5,
      );
      for (let i = 0; i < 3; i++) k.ball(s * (28 - i * 3), 0 - i * 12, 16, 1.2, "glow");
    }
    k.post(0, -4, 4, 16, 6, "dark", 8, 4);
    k.post(0, -4, 20, 3, 5, "glass", 8, 4);
  },
  /** One enormous nail driven through the rock. */
  grandclou: (k) => {
    k.post(0, -4, 2, 8, 12, "dark", 8, 10);
    k.post(0, -4, 10, 52, 6, "metal", 6, 4);
    k.post(0, -4, 60, 5, 13, "hull", 8, 11);
    k.post(0, -4, 65, 2, 9, "accent", 8, 7);
    for (const z of [22, 38, 52]) k.ring(0, -4, z, 6.4, 0.7, "glow", 20);
    for (let i = 0; i < 4; i++)
      k.place(new Kit().slab(rect(4, 24, 1.2), 0, 1.6, "metal", 0.3), 0, -4, (i / 4) * TAU + 0.4, 18 + i * 3);
  },
  /** A slag foundry: three chimneys, their mouths white hot, and a pool of molten waste. */
  scorie: (k) => {
    for (const [x, y, r, h] of [
      [-12, -12, 8, 30],
      [8, -16, 6.5, 40],
      [15, -1, 5.5, 24],
    ] as const) {
      k.post(x, y, 3, h, r, "hull", 12, r * 0.62);
      k.ring(x, y, h * 0.45, r * 0.95, 0.9, "accent", 20);
      k.post(x, y, h + 2, 2, r * 0.6, "hot", 12, r * 0.5);
    }
    k.ring(-6, 9, 4.4, 8, 1.2, "metal", 24);
    k.post(-6, 9, 4, 0.8, 7.4, "hot", 18);
    k.slab(rotate(rect(-3, 18, 1.6), -0.7), 5, 1, "hot", 0);
  },
  /** The ram of a cruiser stood across the post, and four long guns. */
  briselame: (k) => {
    const blade = sym([
      [74, 0],
      [40, 7],
      [4, 11],
      [-30, 9],
      [-36, 0],
    ]);
    const ram = new Kit().slab(blade, 0, 8, "hull", 1).slab(
      blade.map(([x, y]) => [x * 0.9, y * 0.5] as P2),
      8,
      5,
      "accent",
      0.7,
    );
    ram.box(-20, 50, 0, 1.4, 13.4, 0.8, "glow");
    k.place(ram, 0, -6, -0.35 - Math.PI / 2, 5);
    for (const [x, y, a] of [
      [-20, 0, Math.PI],
      [20, 2, 0],
      [-16, -20, -2.4],
      [22, -16, -0.6],
    ] as const) {
      const gun = new Kit().post(0, 0, 0, 5, 5, "dark", 8, 4).tube(3, 21, -1.6, 5, 1.1, "metal", 8);
      gun.tube(3, 21, 1.6, 5, 1.1, "metal", 8);
      k.place(gun, x, y, a, 4);
    }
  },
};

export interface FiefPost {
  group: Group;
  /** Tinted by who holds the post. */
  lamps: SpriteMaterial;
  cloth: MeshBasicMaterial;
  banners: Mesh[];
  /** The circle to stay in while taking the post. */
  ring: Mesh;
}

export function buildFiefPosts(glow: Texture, flameTex: Texture): FiefPost[] {
  const mats = shipMaterials({
    ...hullTextures("rust", 671),
    accent: 0x7a2416,
    glow: 0xff5a1e,
    hot: 0xffa040,
    glass: 0x7a1c08,
  });
  const flame = flameMaterial(flameTex, RUST);
  const banner = bannerTexture(673);
  const cloth = new PlaneGeometry(26, 44, 1, 6);
  cloth.translate(13, 0, 0);
  return FIEFS.map((f, i) => {
    const g = new Group();
    const k = new Kit();
    bastion(k, 680 + i * 7);
    LANDMARK[f.id](k);
    for (const [x, y] of [
      [-27, 14],
      [27, 14],
    ]) {
      k.post(x, y, -4, 34, 0.9, "metal", 6, 0.6);
    }
    g.add(k.build(mats, flame, 2.4));
    const lamps = new SpriteMaterial({
      map: glow,
      color: hdr(RUST, 3),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU + 0.2;
      const s = new Sprite(lamps);
      s.scale.setScalar(17);
      s.position.set(Math.cos(a) * 82, 4, Math.sin(a) * 82);
      g.add(s);
    }
    const material = new MeshBasicMaterial({
      map: banner,
      color: hdr(RUST, 0.9),
      side: DoubleSide,
      alphaTest: 0.5,
      toneMapped: false,
    });
    const banners = [-27, 27].map((x) => {
      const m = new Mesh(cloth, material);
      m.position.set(x * 2.4, 48, 14 * 2.4);
      m.rotation.x = -0.5;
      if (x < 0) m.scale.x = -1;
      g.add(m);
      return m;
    });
    const rg = new RingGeometry(FIEF.radius - 5, FIEF.radius, 96);
    rg.rotateX(-Math.PI / 2);
    const ring = new Mesh(
      rg,
      new MeshBasicMaterial({
        color: hdr(OURS, 1.6),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    );
    ring.position.y = 34;
    ring.visible = false;
    g.add(ring);
    g.name = fiefName(i);
    g.position.set(f.at.x, -34, f.at.y);
    return { group: g, lamps, cloth: material, banners, ring };
  });
}

export function updateFiefs(posts: readonly FiefPost[], s: GameState, time: number, cx: number, cz: number): void {
  posts.forEach((p, i) => {
    p.group.visible = Math.hypot(p.group.position.x - cx, p.group.position.z - cz) < 2800;
    if (!p.group.visible) return;
    const ours = holds(s.progress, i);
    const alarm = s.assault?.post === i;
    p.lamps.color.copy(hdr(ours ? OURS : RUST, 3));
    p.lamps.opacity = alarm ? (Math.sin(time * 9) > 0 ? 1 : 0.15) : 0.8 + 0.2 * Math.sin(time * 2);
    p.cloth.color.copy(hdr(ours ? OURS : RUST, 0.9));
    p.banners.forEach((b, j) => {
      b.rotation.y = 0.35 * Math.sin(time * 1.7 + j * 2 + i);
    });
    const taking = s.siege?.post === i && !s.siege.left.length;
    p.ring.visible = taking;
    if (taking) (p.ring.material as MeshBasicMaterial).opacity = 0.45 + 0.25 * Math.sin(time * 5);
  });
}
